/**
 * Character Lookup: finding a character by how it looks.
 *
 * Every catalog character is drawn once into a small template (see
 * render/glyphTemplates), and a lookup scores the templates against what
 * was asked for: a sketch or a color. Nothing here draws; it is
 * the arithmetic on bitmaps both sides share, so it runs in a worker, on
 * the main thread and in node alike.
 *
 * A shape is compared twice. In the cell, where it sits matters, so a bar
 * drawn low finds the lower blocks and not the upper ones -- the box
 * drawing and block characters this editor is mostly used for differ
 * from one another by little else. Cropped to its ink and fitted to a
 * square, it does not, so a small letter drawn anywhere still finds its
 * letter. The cropped comparison counts for more of the score, since
 * nobody draws a character exactly where its font puts it.
 *
 * Both comparisons are a symmetric chamfer distance: how far, on average,
 * each inked cell of one bitmap is from the nearest inked cell of the
 * other, both ways round. It does not care about stroke order, forgives a
 * wobbly line, and needs no training data, which a catalog of nine
 * thousand characters drawn in the user's own fonts could never have.
 *
 * It does care which way a stroke runs. Plain chamfer distance found the
 * daggers for a drawn up arrow, because a crossbar sits about where an
 * arrowhead's two diagonals do; a mark only counts as near one running
 * the same way, or pays for the turn. The inside of a fill runs no way at
 * all, and is compared plainly, so a scribbled block still finds blocks.
 *
 * The settings were tuned against a benchmark of forty hand-drawn
 * sketches, each redrawn four ways, and a hundred and fifty glyphs traced
 * and redrawn: the right character first went from 63% to 78% of the
 * sketches, and into the first eight from 93% to 98%.
 *
 * What a glyph keeps is only what the search reads, small enough to keep
 * whole between launches: the cells its ink is in, with the way each one
 * runs, and how far every cell is from ink running each way -- at half
 * the grid's resolution, in whole cells, to no further than fifteen. All
 * of that is as rough as the same benchmark allows: against the exact
 * maps it found the right character first as often, at a fifth the size.
 * A sketch is measured the same way, so the two sides always agree.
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

/** A grid cell's coverage is kept as one of sixteen levels, 0 to this. */
export const LEVELS = 15;

/** The level from which a grid cell counts as ink: about a fifth covered. */
const INK_LEVEL = 3;

/** How many directions a stroke is sorted into. */
const DIRECTIONS = 4;

/** The steps a stroke's direction is kept in, round half a turn. */
const HEADINGS = 32;

/** The heading of a cell inside a fill, which runs no way. */
const NO_HEADING = 63;

/** An ink entry is the map cell it falls in, shifted past its heading. */
const HEADING_BITS = 6;

/** Distances are kept in whole grid cells, to this far: anything further is as far. */
const FAR = 15;

/** What turning a stroke a right angle costs, as a share of the frame's height. */
const TURN_COST = 0.1;

/** Below this much edge, a cell is the inside of a fill and runs no way. */
const EDGE = 0.5;

/** How much of a shape's score is where it sits in the cell; the rest is its shape cropped. */
const IN_CELL_WEIGHT = 0.3;

/** How close in OKLab a glyph's color has to be to the one asked for to count. */
export const COLOR_TOLERANCE = 0.1;

/**
 * One character as drawn: what the index is measured from, while it is
 * being built. Not kept.
 *
 * The bitmaps are one byte per grid cell, its coverage from 0 to
 * `LEVELS`: gray rather than black and white, because which way a stroke
 * runs is read from its edges.
 */
export interface GlyphTemplate {
  char: string;
  /** Columns it takes in the grid. */
  width: 1 | 2;
  /** True when it has colors of its own rather than taking the brush's. */
  own: boolean;
  /** In its cell or cells: `CELL_COLUMNS * width` by `CELL_ROWS`. */
  cell: Uint8Array;
  /** Cropped to its ink and fitted: `SHAPE_SIDE` square. */
  shape: Uint8Array;
  /** Colors of its own, as a histogram (see `histogram`); null when it takes the brush's. */
  hist: Float32Array | null;
}

/**
 * A bitmap ready to be compared, as the index keeps it.
 *
 * The map is at half the grid's resolution: each of its cells holds four
 * distances, a nibble each, from that block of the grid to the nearest
 * ink running each of `DIRECTIONS` ways, fill counting as every way. The
 * ink is one entry per inked grid cell: the map cell it falls in, and the
 * way it runs, which is all comparing against another frame needs.
 */
export interface Frame {
  ink: Uint16Array;
  map: Uint16Array;
  /** The frame's height, in grid cells. */
  height: number;
}

/** One character, as the search reads it. */
export interface LookupGlyph {
  char: string;
  /** Columns it takes in the grid. */
  width: 1 | 2;
  /** True when it has colors of its own rather than taking the brush's. */
  own: boolean;
  /** In its cell or cells; null with no ink there to compare. */
  cell: Frame | null;
  /** Cropped to its ink and fitted. */
  shape: Frame | null;
  /** Colors of its own, as a histogram (see `histogram`); null when it takes the brush's. */
  hist: Float32Array | null;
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
 * Average alpha over `GRID_SCALE`-square blocks, as one of sixteen levels.
 * Coarse on purpose: the comparison is of where marks are and which way
 * they run, not of how they are antialiased.
 */
export function downsample(alpha: Uint8Array, width: number, height: number): Uint8Array {
  const columns = width / GRID_SCALE;
  const rows = height / GRID_SCALE;
  const out = new Uint8Array(columns * rows);
  const full = 255 * GRID_SCALE * GRID_SCALE;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < columns; gx++) {
      let sum = 0;
      for (let y = 0; y < GRID_SCALE; y++) {
        const row = (gy * GRID_SCALE + y) * width + gx * GRID_SCALE;
        for (let x = 0; x < GRID_SCALE; x++) sum += alpha[row + x]!;
      }
      out[gy * columns + gx] = Math.round((sum / full) * LEVELS);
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
      if (x > 0 && d[i - 1]! + 3 < v) v = d[i - 1]! + 3;
      if (y > 0) {
        if (d[i - width]! + 3 < v) v = d[i - width]! + 3;
        if (x > 0 && d[i - width - 1]! + 4 < v) v = d[i - width - 1]! + 4;
        if (x < width - 1 && d[i - width + 1]! + 4 < v) v = d[i - width + 1]! + 4;
      }
      d[i] = v;
    }
  }
  const out = new Uint8Array(d.length);
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let v = d[i]!;
      if (x < width - 1 && d[i + 1]! + 3 < v) v = d[i + 1]! + 3;
      if (y < height - 1) {
        if (d[i + width]! + 3 < v) v = d[i + width]! + 3;
        if (x < width - 1 && d[i + width + 1]! + 4 < v) v = d[i + width + 1]! + 4;
        if (x > 0 && d[i + width - 1]! + 4 < v) v = d[i + width - 1]! + 4;
      }
      d[i] = v;
      out[i] = Math.min(v, 255);
    }
  }
  return out;
}

/**
 * Which way the stroke runs at each of `cells`, 0 to pi, read from the
 * structure tensor of its edges over the cell and its neighbours; NaN
 * where there is too little edge to say, which is the inside of a fill.
 */
function directions(
  levels: Uint8Array,
  width: number,
  height: number,
  cells: readonly number[],
): Float32Array {
  // The levels with a blank border, so the neighbours of an edge cell need no checks.
  const stride = width + 2;
  const padded = new Float32Array(stride * (height + 2));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++)
      padded[(y + 1) * stride + x + 1] = levels[y * width + x]! / LEVELS;
  }
  const gx = new Float32Array(width * height);
  const gy = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y + 1) * stride + x + 1;
      const above = p - stride;
      const below = p + stride;
      gx[y * width + x] =
        padded[above + 1]! +
        2 * padded[p + 1]! +
        padded[below + 1]! -
        padded[above - 1]! -
        2 * padded[p - 1]! -
        padded[below - 1]!;
      gy[y * width + x] =
        padded[below - 1]! +
        2 * padded[below]! +
        padded[below + 1]! -
        padded[above - 1]! -
        2 * padded[above]! -
        padded[above + 1]!;
    }
  }
  return Float32Array.from(cells, (i) => {
    const x = i % width;
    const y = (i - x) / width;
    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= width || Y >= height) continue;
        const a = gx[Y * width + X]!;
        const b = gy[Y * width + X]!;
        xx += a * a;
        yy += b * b;
        xy += a * b;
      }
    }
    if (xx + yy < EDGE) return Number.NaN;
    // The edges face across the stroke; the stroke runs at right angles to them.
    const across = 0.5 * Math.atan2(2 * xy, xx - yy);
    return (((across + Math.PI / 2) % Math.PI) + Math.PI) % Math.PI;
  });
}

/** How far apart two directions are, 0 to 1 for none to a right angle. */
function turnBetween(a: number, b: number): number {
  const d = Math.abs(a - b) % Math.PI;
  return Math.min(d, Math.PI - d) / (Math.PI / 2);
}

function headingOf(angle: number): number {
  return Number.isNaN(angle) ? NO_HEADING : Math.round((angle / Math.PI) * HEADINGS) % HEADINGS;
}

/** What turning from each heading to each of the `DIRECTIONS` costs, 0 to 1. */
const TURNS = Float32Array.from({ length: HEADINGS * DIRECTIONS }, (_, i) =>
  turnBetween(
    (Math.floor(i / DIRECTIONS) * Math.PI) / HEADINGS,
    ((i % DIRECTIONS) * Math.PI) / DIRECTIONS,
  ),
);

/** A bitmap of levels as a frame, or null when it has no ink to compare. */
export function frameOf(levels: Uint8Array | null, width: number, height: number): Frame | null {
  if (!levels) return null;
  const cells: number[] = [];
  for (let i = 0; i < levels.length; i++) if (levels[i]! >= INK_LEVEL) cells.push(i);
  if (cells.length === 0) return null;
  const angles = directions(levels, width, height, cells);

  // Each way's distances at the grid's resolution, then the nearest of each
  // two-by-two block, in whole cells: the most a block of ink can be off by
  // is half a cell, and the benchmark could not tell.
  const mapWidth = Math.ceil(width / 2);
  const map = new Uint16Array(mapWidth * Math.ceil(height / 2));
  const block = new Uint16Array(levels.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) block[y * width + x] = (y >> 1) * mapWidth + (x >> 1);
  }
  const runs = new Uint8Array(levels.length);
  const nearest = new Uint8Array(map.length);
  for (let k = 0; k < DIRECTIONS; k++) {
    const way = (k * Math.PI) / DIRECTIONS;
    runs.fill(0);
    for (let j = 0; j < cells.length; j++) {
      const t = angles[j]!;
      if (Number.isNaN(t) || turnBetween(t, way) <= 1 / DIRECTIONS + 1e-6) runs[cells[j]!] = 1;
    }
    const thirds = distanceMap(runs, width, height);
    nearest.fill(255);
    for (let i = 0; i < thirds.length; i++) {
      if (thirds[i]! < nearest[block[i]!]!) nearest[block[i]!] = thirds[i]!;
    }
    for (let j = 0; j < map.length; j++) {
      map[j]! |= Math.min(FAR, Math.round(nearest[j]! / 3)) << (4 * k);
    }
  }
  const ink = Uint16Array.from(
    cells,
    (i, j) => (block[i]! << HEADING_BITS) | headingOf(angles[j]!),
  );
  return { ink, map, height };
}

/** How far, on average, `a`'s ink is from `b`'s running the same way, in grid cells. */
function directed(a: Frame, b: Frame): number {
  const cost = TURN_COST * a.height;
  const map = b.map;
  let sum = 0;
  for (const entry of a.ink) {
    const near = map[entry >> HEADING_BITS]!;
    const d0 = near & 15;
    const d1 = (near >> 4) & 15;
    const d2 = (near >> 8) & 15;
    const d3 = near >> 12;
    const heading = entry & NO_HEADING;
    if (heading === NO_HEADING) {
      sum += Math.min(d0, d1, d2, d3);
      continue;
    }
    const turn = heading * DIRECTIONS;
    sum += Math.min(
      d0 + cost * TURNS[turn]!,
      d1 + cost * TURNS[turn + 1]!,
      d2 + cost * TURNS[turn + 2]!,
      d3 + cost * TURNS[turn + 3]!,
    );
  }
  return sum / a.ink.length;
}

/** Symmetric mean chamfer distance between two frames, by direction, as a share of the frame's height. */
export function chamfer(a: Frame | null, b: Frame | null): number {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return (directed(a, b) + directed(b, a)) / 2 / a.height;
}

/** A drawn character, measured: its frames, and nothing it was measured from. */
export function measure(template: GlyphTemplate): LookupGlyph {
  return {
    char: template.char,
    width: template.width,
    own: template.own,
    cell: frameOf(template.cell, CELL_COLUMNS * template.width, CELL_ROWS),
    shape: frameOf(template.shape, SHAPE_SIDE, SHAPE_SIDE),
    hist: template.hist,
  };
}

// ----------------------------------------------------------------- index

/**
 * A run of glyphs, packed for sending and keeping: every glyph's arrays
 * end to end in a few flat ones, with where each starts. The index is a
 * list of these, built and sent a chunk at a time, and kept as it was
 * sent; reading one back makes no copies.
 */
export interface IndexChunk {
  chars: string[];
  widths: Uint8Array;
  own: Uint8Array;
  /** Where each glyph's in-cell then cropped ink starts in `ink`, with the end after the last. */
  inkAt: Uint32Array;
  ink: Uint16Array;
  /** The same, for the maps. */
  mapAt: Uint32Array;
  maps: Uint16Array;
  /** Where each glyph's histogram starts in `hists`; empty for one with none. */
  histAt: Uint32Array;
  hists: Float32Array;
}

/** Glyphs packed into one chunk. */
export function packChunk(glyphs: readonly LookupGlyph[]): IndexChunk {
  const frames = glyphs.flatMap((glyph) => [glyph.cell, glyph.shape]);
  const inkAt = new Uint32Array(frames.length + 1);
  const mapAt = new Uint32Array(frames.length + 1);
  frames.forEach((frame, i) => {
    inkAt[i + 1] = inkAt[i]! + (frame?.ink.length ?? 0);
    mapAt[i + 1] = mapAt[i]! + (frame?.map.length ?? 0);
  });
  const ink = new Uint16Array(inkAt[frames.length]!);
  const maps = new Uint16Array(mapAt[frames.length]!);
  frames.forEach((frame, i) => {
    if (!frame) return;
    ink.set(frame.ink, inkAt[i]);
    maps.set(frame.map, mapAt[i]);
  });
  const histAt = new Uint32Array(glyphs.length + 1);
  glyphs.forEach((glyph, i) => {
    histAt[i + 1] = histAt[i]! + (glyph.hist?.length ?? 0);
  });
  const hists = new Float32Array(histAt[glyphs.length]!);
  glyphs.forEach((glyph, i) => {
    if (glyph.hist) hists.set(glyph.hist, histAt[i]);
  });
  return {
    chars: glyphs.map((glyph) => glyph.char),
    widths: Uint8Array.from(glyphs, (glyph) => glyph.width),
    own: Uint8Array.from(glyphs, (glyph) => (glyph.own ? 1 : 0)),
    inkAt,
    ink,
    mapAt,
    maps,
    histAt,
    hists,
  };
}

/** A chunk's glyphs, as views into its arrays. */
export function unpackChunk(chunk: IndexChunk): LookupGlyph[] {
  const frame = (i: number, height: number): Frame | null => {
    const ink = chunk.ink.subarray(chunk.inkAt[i], chunk.inkAt[i + 1]);
    if (ink.length === 0) return null;
    return { ink, map: chunk.maps.subarray(chunk.mapAt[i], chunk.mapAt[i + 1]), height };
  };
  return chunk.chars.map((char, i) => {
    const hist = chunk.hists.subarray(chunk.histAt[i], chunk.histAt[i + 1]);
    return {
      char,
      width: chunk.widths[i] === 2 ? 2 : 1,
      own: chunk.own[i] === 1,
      cell: frame(i * 2, CELL_ROWS),
      shape: frame(i * 2 + 1, SHAPE_SIDE),
      hist: hist.length > 0 ? hist : null,
    };
  });
}

/** The buffers a chunk is made of, to hand over rather than copy. */
export function chunkBuffers(chunk: IndexChunk): ArrayBuffer[] {
  return [
    chunk.widths,
    chunk.own,
    chunk.inkAt,
    chunk.ink,
    chunk.mapAt,
    chunk.maps,
    chunk.histAt,
    chunk.hists,
  ].map((array) => array.buffer as ArrayBuffer);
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

/**
 * Glyphs of the sketch's width, of either kind, by how close they are in
 * shape.
 *
 * Once `limit` are found, a glyph whose cropped comparison alone already
 * scores worse than the last of them is passed over without the in-cell
 * one: the same answer, with most of the catalog compared once.
 */
export function rankByShape(
  glyphs: readonly LookupGlyph[],
  query: ShapeQuery,
  limit: number,
): LookupGlyph[] {
  const kept: Array<{ glyph: LookupGlyph; score: number }> = [];
  let worst = Number.POSITIVE_INFINITY;
  for (const glyph of glyphs) {
    if (glyph.width !== query.width) continue;
    const cropped = (1 - IN_CELL_WEIGHT) * chamfer(query.shape, glyph.shape);
    if (!(cropped < worst)) continue;
    const score = cropped + IN_CELL_WEIGHT * chamfer(query.cell, glyph.cell);
    if (!(score < worst)) continue;
    // After any it ties with, so the earlier of two equal glyphs comes first.
    let at = kept.length;
    while (at > 0 && kept[at - 1]!.score > score) at--;
    kept.splice(at, 0, { glyph, score });
    if (kept.length > limit) kept.pop();
    if (kept.length === limit) worst = kept[limit - 1]!.score;
  }
  return kept.map((entry) => entry.glyph);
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
