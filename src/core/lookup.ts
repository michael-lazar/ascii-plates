/**
 * Character Lookup: finding a character by how it looks.
 *
 * Every catalog character is drawn once into a small template (see
 * render/glyphTemplates), and a lookup scores the templates against what
 * was asked for: a sketch, a shade or a color. Nothing here draws; it is
 * the arithmetic on bitmaps both sides share, so it runs in a worker, on
 * the main thread and in node alike.
 *
 * A shape is compared twice. In the cell, where it sits matters, so a bar
 * drawn low finds the lower blocks and not the upper ones -- the box
 * drawing and block characters this editor is mostly used for differ
 * from one another by little else. Cropped to its ink and fitted to a
 * square, it does not, so a small letter drawn anywhere still finds its
 * letter. The score is the mean of the two.
 *
 * Both comparisons are a symmetric chamfer distance: how far, on average,
 * each inked cell of one bitmap is from the nearest inked cell of the
 * other, both ways round. It does not care about stroke order or
 * direction, forgives a wobbly line, and needs no training data, which a
 * catalog of nine thousand characters drawn in the user's own fonts could
 * never have.
 */

/** How many render pixels make one cell of a comparison grid, each way. */
export const GRID_SCALE = 4;

/**
 * One cell of the in-cell frame, in grid cells. Half as wide as it is tall,
 * which is the default monospace font's cell at its default line height.
 */
export const CELL_COLUMNS = 15;
export const CELL_ROWS = 30;

/** The cropped frame's side, in grid cells. */
export const SHAPE_SIDE = 32;

/** One cell as drawn, in pixels. */
export const RENDER_WIDTH = CELL_COLUMNS * GRID_SCALE;
export const RENDER_HEIGHT = CELL_ROWS * GRID_SCALE;

/** Alpha above which a pixel counts as ink. */
export const INK = 128;

/** How close in OKLab a glyph's color has to be to the one asked for to count. */
export const COLOR_TOLERANCE = 0.1;

/** Where the median narrow glyph sits across the shade field. */
const MEDIAN_SHADE_AT = 0.4;

/**
 * One character, measured: what is kept between launches.
 *
 * The bitmaps are one byte per grid cell, 0 or 1. The distance maps the
 * scoring needs are derived from them when the index is loaded, which is
 * quicker than reading them back would be.
 */
export interface GlyphTemplate {
  char: string;
  /** Columns it takes in the grid. */
  width: 1 | 2;
  /** True when it has colors of its own rather than taking the brush's. */
  own: boolean;
  /** The share of its cells covered, 0 to 1. */
  dark: number;
  /** Where that coverage sits, 0 at the top of the cell to 1 at the bottom. */
  cy: number;
  /** In its cell or cells: `CELL_COLUMNS * width` by `CELL_ROWS`. */
  cell: Uint8Array;
  /** Cropped to its ink and fitted: `SHAPE_SIDE` square. */
  shape: Uint8Array;
  /** Colors of its own, as a histogram (see `histogram`); null when it takes the brush's. */
  hist: Float32Array | null;
}

/** A bitmap ready to be compared: where its ink is, and how far everything is from it. */
export interface Frame {
  ink: Uint16Array;
  /** Distance to the nearest ink, in thirds of a grid cell, clamped to a byte. */
  dist: Uint8Array;
}

/** A template with its frames worked out, as the scoring takes it. */
export interface LookupGlyph extends GlyphTemplate {
  cellFrame: Frame | null;
  shapeFrame: Frame | null;
}

/** The sketch, in the same two frames. */
export interface ShapeQuery {
  width: 1 | 2;
  cell: Frame | null;
  shape: Frame | null;
}

// --------------------------------------------------------------- bitmaps

/** The alpha channel of RGBA pixels. */
export function alphaOf(rgba: Uint8ClampedArray): Uint8Array {
  const alpha = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]!;
  return alpha;
}

/**
 * Average alpha over `GRID_SCALE`-square blocks, and keep the blocks that
 * are more than a fifth covered. Coarse on purpose: the comparison is of
 * where marks are, not of how they are antialiased.
 */
export function downsample(alpha: Uint8Array, width: number, height: number): Uint8Array {
  const columns = width / GRID_SCALE;
  const rows = height / GRID_SCALE;
  const out = new Uint8Array(columns * rows);
  const threshold = 48 * GRID_SCALE * GRID_SCALE;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < columns; gx++) {
      let sum = 0;
      for (let y = 0; y < GRID_SCALE; y++) {
        const row = (gy * GRID_SCALE + y) * width + gx * GRID_SCALE;
        for (let x = 0; x < GRID_SCALE; x++) sum += alpha[row + x]!;
      }
      out[gy * columns + gx] = sum > threshold ? 1 : 0;
    }
  }
  return out;
}

/** The box round the ink, in pixels, or null for none. */
export function inkBox(
  alpha: Uint8Array,
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x]! <= 48) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * Distance from every cell to the nearest inked one: the two-pass 3-4
 * chamfer transform, which is near enough to Euclidean for this and
 * needs nothing but additions.
 */
export function distanceMap(bits: Uint8Array, width: number, height: number): Uint8Array {
  const far = 60000;
  const d = new Uint16Array(width * height);
  for (let i = 0; i < d.length; i++) d[i] = bits[i] ? 0 : far;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let v = d[i]!;
      if (x > 0) v = Math.min(v, d[i - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[i - width]! + 3);
        if (x > 0) v = Math.min(v, d[i - width - 1]! + 4);
        if (x < width - 1) v = Math.min(v, d[i - width + 1]! + 4);
      }
      d[i] = v;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let v = d[i]!;
      if (x < width - 1) v = Math.min(v, d[i + 1]! + 3);
      if (y < height - 1) {
        v = Math.min(v, d[i + width]! + 3);
        if (x < width - 1) v = Math.min(v, d[i + width + 1]! + 4);
        if (x > 0) v = Math.min(v, d[i + width - 1]! + 4);
      }
      d[i] = v;
    }
  }
  return Uint8Array.from(d, (v) => Math.min(255, v));
}

/** A bitmap as a frame, or null when it has no ink to compare. */
export function frameOf(bits: Uint8Array | null, width: number, height: number): Frame | null {
  if (!bits) return null;
  const ink: number[] = [];
  for (let i = 0; i < bits.length; i++) if (bits[i]) ink.push(i);
  return ink.length === 0
    ? null
    : { ink: Uint16Array.from(ink), dist: distanceMap(bits, width, height) };
}

/** Symmetric mean chamfer distance between two frames, as a share of the frame's height. */
export function chamfer(a: Frame | null, b: Frame | null, height: number): number {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  let ab = 0;
  let ba = 0;
  for (const i of a.ink) ab += b.dist[i]!;
  for (const i of b.ink) ba += a.dist[i]!;
  return (ab / a.ink.length + ba / b.ink.length) / 6 / height;
}

/** A bitmap of 0s and 1s, eight to a byte, for keeping. */
export function packBits(bits: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i]) out[i >> 3]! |= 1 << (i & 7);
  return out;
}

/** `packBits` undone, for a bitmap of `length` cells. */
export function unpackBits(packed: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = (packed[i >> 3]! >> (i & 7)) & 1;
  return out;
}

/** A template with the frames the scoring needs. */
export function prepare(template: GlyphTemplate): LookupGlyph {
  return {
    ...template,
    cellFrame: frameOf(template.cell, CELL_COLUMNS * template.width, CELL_ROWS),
    shapeFrame: frameOf(template.shape, SHAPE_SIDE, SHAPE_SIDE),
  };
}

// ----------------------------------------------------------------- color

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** An sRGB color in OKLab, where distance follows what the eye sees. */
export function oklab(r: number, g: number, b: number): [number, number, number] {
  const lr = linear(r);
  const lg = linear(g);
  const lb = linear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883099484 * lr + 0.2817104115 * lg + 0.6299787081 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * A glyph's colors: every other inked pixel sorted into an 8x8x8 grid of
 * OKLab, each occupied bin kept as its mean color and its share of the
 * ink, four floats a bin.
 *
 * A histogram rather than an average, because a watermelon averages to
 * brown and nobody looks for one by brown.
 */
export function histogram(rgba: Uint8ClampedArray): Float32Array {
  const bins = new Map<number, [number, number, number, number]>();
  let total = 0;
  for (let i = 0; i < rgba.length; i += 8) {
    if (rgba[i + 3]! < INK) continue;
    const [L, A, B] = oklab(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
    const bin = (v: number) => Math.max(0, Math.min(7, Math.floor(v)));
    const key = bin(L * 8) * 64 + bin((A + 0.4) * 10) * 8 + bin((B + 0.4) * 10);
    const entry = bins.get(key) ?? [0, 0, 0, 0];
    entry[0] += L;
    entry[1] += A;
    entry[2] += B;
    entry[3]++;
    bins.set(key, entry);
    total++;
  }
  const out: number[] = [];
  for (const [L, A, B, n] of bins.values()) out.push(L / n, A / n, B / n, n / total);
  return Float32Array.from(out);
}

/**
 * How well a glyph's colors answer one asked for: lower is closer.
 *
 * The share of its ink within `COLOR_TOLERANCE` of the color, negated so
 * that more is better; a glyph with nothing that close comes after every
 * one that has some, ordered by its nearest color.
 */
export function colorScore(hist: Float32Array, color: readonly [number, number, number]): number {
  let share = 0;
  let nearest = Number.POSITIVE_INFINITY;
  for (let i = 0; i < hist.length; i += 4) {
    const d = Math.hypot(hist[i]! - color[0], hist[i + 1]! - color[1], hist[i + 2]! - color[2]);
    if (d <= COLOR_TOLERANCE) share += hist[i + 3]!;
    if (d < nearest) nearest = d;
  }
  return share > 0 ? -share : 1 + nearest;
}

/** An OKLCH color in linear-light sRGB, which may be out of gamut. */
function oklchToLinear(L: number, C: number, h: number): [number, number, number] {
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function encode(v: number): number {
  const c = Math.min(1, Math.max(0, v));
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
}

/** The share of the color field's height the strip of grays takes, at the bottom. */
export const GRAY_STRIP = 0.14;

/**
 * The color at a point on the color field, as sRGB.
 *
 * Hue runs across and lightness down, each point at the strongest
 * chroma its hue and lightness can show, so the field is all the colors
 * an emoji is likely to be. The strip along the bottom is grays, black to
 * white, for the emoji that have none.
 */
export function colorFieldAt(x: number, y: number): [number, number, number] {
  if (y > 1 - GRAY_STRIP) {
    const v = encode(Math.min(1, Math.max(0, x)) ** 2.2);
    return [v, v, v];
  }
  const L = 0.92 - (y / (1 - GRAY_STRIP)) * 0.6;
  const h = x * Math.PI * 2;
  let lo = 0;
  let hi = 0.37;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (oklchToLinear(L, mid, h).every((v) => v >= -0.0005 && v <= 1.0005)) lo = mid;
    else hi = mid;
  }
  const [r, g, b] = oklchToLinear(L, lo, h);
  return [encode(r), encode(g), encode(b)];
}

// ----------------------------------------------------------------- shade

/** Where a glyph lands on the shade field, both axes 0 to 1. */
export interface ShadeScale {
  x(dark: number): number;
  y(cy: number): number;
  /** How dark the field is drawn at a point across it, relative to the darkest glyph. */
  shadeAt(x: number): number;
}

function quantile(sorted: readonly number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.round(q * (sorted.length - 1)))] ?? 0;
}

/**
 * The shade field's two axes, fitted to the narrow glyphs that take the
 * brush color and used for the wide ones too, so the field means the same
 * at either width.
 *
 * Across is a power curve through the median. Most glyphs cover less than
 * half their cell: a straight scale left the right of the field all full
 * blocks, and ranking by percentile crammed the dark glyphs -- the ones
 * most often wanted, for shading -- into its last few pixels. Down is
 * straight, between the 2nd and 98th percentile, so the few glyphs at the
 * very top or bottom of their cell do not stretch it.
 */
export function shadeScale(glyphs: readonly GlyphTemplate[]): ShadeScale {
  const narrow = glyphs.filter((glyph) => !glyph.own && glyph.width === 1);
  const dark = narrow.map((glyph) => glyph.dark).sort((a, b) => a - b);
  const cy = narrow.map((glyph) => glyph.cy).sort((a, b) => a - b);
  const max = Math.max(0.01, quantile(dark, 1));
  const median = Math.min(max * 0.99, Math.max(0.001, quantile(dark, 0.5)));
  const gamma = Math.min(1.5, Math.max(0.3, Math.log(MEDIAN_SHADE_AT) / Math.log(median / max)));
  const top = quantile(cy, 0.02);
  const bottom = quantile(cy, 0.98);
  const span = bottom - top || 1;
  return {
    x: (d) => Math.min(1, Math.max(0, d / max) ** gamma),
    y: (c) => Math.min(1, Math.max(0, (c - top) / span)),
    shadeAt: (x) => Math.max(0, Math.min(1, x)) ** (1 / gamma),
  };
}

// ----------------------------------------------------------------- ranking

/** The closest first, at most `limit` of them. */
function best<T extends { glyph: LookupGlyph; score: number }>(
  scored: T[],
  limit: number,
): LookupGlyph[] {
  return scored
    .filter((entry) => Number.isFinite(entry.score))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((entry) => entry.glyph);
}

/** Glyphs of the sketch's width, of either kind, by how close they are in shape. */
export function rankByShape(
  glyphs: readonly LookupGlyph[],
  query: ShapeQuery,
  limit: number,
): LookupGlyph[] {
  const scored = [];
  for (const glyph of glyphs) {
    if (glyph.width !== query.width) continue;
    const inCell = chamfer(query.cell, glyph.cellFrame, CELL_ROWS);
    const cropped = chamfer(query.shape, glyph.shapeFrame, SHAPE_SIDE);
    scored.push({ glyph, score: (inCell + cropped) / 2 });
  }
  return best(scored, limit);
}

/** Glyphs that take the brush color, of one width, nearest a point on the shade field. */
export function rankByShade(
  glyphs: readonly LookupGlyph[],
  scale: ShadeScale,
  width: 1 | 2,
  at: readonly [number, number],
  limit: number,
): LookupGlyph[] {
  const scored = [];
  for (const glyph of glyphs) {
    if (glyph.own || glyph.width !== width) continue;
    const dx = scale.x(glyph.dark) - at[0];
    const dy = scale.y(glyph.cy) - at[1];
    scored.push({ glyph, score: dx * dx + dy * dy });
  }
  return best(scored, limit);
}

/**
 * Glyphs with colors of their own, by how much of them is the color.
 *
 * Every width at once: all of them are wide, Unicode having made every
 * emoji-presentation character so, and a narrow one is a text character
 * a platform happens to draw in color, two columns wide all the same.
 */
export function rankByColor(
  glyphs: readonly LookupGlyph[],
  color: readonly [number, number, number],
  limit: number,
): LookupGlyph[] {
  const scored = [];
  for (const glyph of glyphs) {
    if (!glyph.own || !glyph.hist) continue;
    scored.push({ glyph, score: colorScore(glyph.hist, color) });
  }
  return best(scored, limit);
}
