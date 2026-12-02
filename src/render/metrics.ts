/**
 * Cell geometry.
 *
 * Glyphs are positioned per cell rather than laid out as runs of text, so
 * the grid stays exact no matter what the font does with kerning, and
 * letter spacing becomes a plain adjustment to the cell width.
 */

export interface FontSpec {
  family: string;
  /** Glyph size in CSS pixels. */
  size: number;
  /** Extra width added to every cell, in pixels. May be negative. */
  letterSpacing: number;
  /** Cell height as a multiple of the font size. */
  lineHeight: number;
  /**
   * Columns an East Asian Ambiguous character takes: 1 as in a Western
   * terminal, 2 as in an East Asian one. Box drawing, the shades and most
   * geometric shapes are ambiguous, so this decides how a frame is laid.
   */
  ambiguousWidth: 1 | 2;
  /**
   * Who draws the block elements and the shades: the app, as shapes that
   * fill the cell on any line height, or the font, as its own glyphs.
   */
  blocks: BlockDrawing;
}

export type BlockDrawing = "app" | "font";

export interface CellMetrics {
  cellWidth: number;
  cellHeight: number;
  /** Baseline offset from the top of the cell. */
  baseline: number;
  /** The em size, which an underline's offset and weight are taken from. */
  fontSize: number;
  /** A ready-to-assign canvas font string. */
  fontString: string;
  /** Whether the app draws the block elements and the shades itself. */
  drawBlocks: boolean;
}

/**
 * The font a plate starts in before the machine has named one.
 *
 * The generic keyword is a stand-in, and the only one a plate ever holds:
 * on the desktop it is replaced at launch by the real name of the face
 * `monospace` draws in (see `resolveMonospace`), so that from then on a
 * font is always a family name. A plain browser cannot be asked, and
 * keeps the keyword.
 */
export const DEFAULT_FAMILY = "monospace";

export const DEFAULT_FONT: FontSpec = {
  family: DEFAULT_FAMILY,
  size: 16,
  letterSpacing: 0,
  lineHeight: 1.2,
  ambiguousWidth: 1,
  blocks: "app",
};

export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 96;
export const MIN_LETTER_SPACING = -4;
export const MAX_LETTER_SPACING = 16;
export const MIN_LINE_HEIGHT = 0.6;
export const MAX_LINE_HEIGHT = 3;

/** CSS generic families, which are keywords rather than names. */
const GENERIC_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "math",
  "emoji",
  "fangsong",
]);

/**
 * A family as the chrome names it. A generic keyword is a stand-in rather
 * than a name, so it is capitalised the way Settings names it, "Monospace":
 * the browser cannot resolve the keyword to the face behind it, and printed
 * bare it reads as a leak from the stylesheet.
 */
export function familyLabel(family: string): string {
  const name = family.trim();
  if (!isGenericFamily(name)) return name;
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

/**
 * A family name written the way CSS will accept it.
 *
 * An unquoted name is a run of identifiers, and an identifier cannot begin
 * with a digit -- so `16px IBM 3270` is not merely untidy, it is invalid,
 * and assigning it to a canvas leaves the previous font in place. Every
 * real name is therefore quoted. A generic keyword must not be.
 */
export function cssFamily(family: string): string {
  const name = family.trim();
  if (name === "") return DEFAULT_FAMILY;
  if (isGenericFamily(name)) return name;
  return `"${name.replace(/["\\]/g, "\\$&")}"`;
}

export function isGenericFamily(family: string): boolean {
  return GENERIC_FAMILIES.has(family.trim().toLowerCase());
}

/**
 * Whether the page is drawn by WebKit: Safari, and every browser on iOS.
 * Chromium's user agent names WebKit and Safari too, for old sites' sake,
 * but also itself; jsdom's names WebKit and not Safari.
 */
export function isWebKit(
  userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  return (
    /AppleWebKit\//.test(userAgent) &&
    /Safari\//.test(userAgent) &&
    !/(Chrome|Chromium)\//.test(userAgent)
  );
}

/**
 * The default face as it is drawn.
 *
 * Safari's `monospace` is Courier, a thin typewriter face, where Chrome
 * and Firefox on a Mac give Menlo; its `ui-monospace` is SF Mono, which
 * is much nearer. Only in WebKit: Chromium -- the desktop app's included
 * -- and Firefox do not know the keyword today, and if they come to, the
 * face they draw by default should not change under the plate unasked.
 * Never written alone, since a browser without the keyword falls back
 * from it to a proportional face.
 */
const DEFAULT_STACK = isWebKit() ? `ui-monospace, ${DEFAULT_FAMILY}` : DEFAULT_FAMILY;

/**
 * A plate's font as it is drawn: the family, then the default.
 *
 * The default stands behind it so that a plate opened on a machine
 * without its font is drawn in the default monospace face rather than
 * the browser's proportional one. Measuring a family is a different
 * question and uses `cssFamily` alone.
 */
export function drawingFamily(family: string): string {
  const name = family.trim().toLowerCase();
  if (name === "" || name === DEFAULT_FAMILY) return DEFAULT_STACK;
  const css = cssFamily(family);
  return isGenericFamily(family) ? css : `${css}, ${DEFAULT_STACK}`;
}

export function fontString(font: FontSpec): string {
  return `${font.size}px ${drawingFamily(font.family)}`;
}

/**
 * Glyphs of very different widths, for telling a fixed-pitch face from the
 * rest. The local font API reports what is installed but not which of it is
 * monospaced, and for a grid editor the rest is noise.
 */
const PITCH_PROBES = ["i", "W", "M", "."];

/** Size the probes are measured at. Any size would do; they are compared. */
const PITCH_PROBE_SIZE = 16;

/** Advances this far apart still count as the same, in pixels. */
const PITCH_TOLERANCE = 0.01;

/**
 * Whether a family draws every glyph on the same advance.
 *
 * Measured rather than asked, because nothing in the font list says it. A
 * family that is not installed falls back to the default face, which is
 * proportional, so an unknown name answers false of its own accord.
 */
export function isMonospaced(family: string, measurer: TextMeasurer): boolean {
  measurer.font = `${PITCH_PROBE_SIZE}px ${cssFamily(family)}`;
  const first = measurer.measureText(PITCH_PROBES[0]!).width;
  if (!(first > 0)) return false;
  return PITCH_PROBES.every(
    (probe) => Math.abs(measurer.measureText(probe).width - first) < PITCH_TOLERANCE,
  );
}

/**
 * A canvas kept for measuring glyphs, or null where there is none.
 *
 * One context for the whole module: creating a canvas per measurement is
 * the expensive part, and nothing here keeps state between calls beyond
 * the font, which every caller sets.
 */
let inkContext: CanvasRenderingContext2D | null | undefined;

function measuringContext(): CanvasRenderingContext2D | null {
  if (inkContext === undefined) {
    inkContext =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  }
  return inkContext;
}

/** The size a glyph is measured at, large enough that its box is its picture's. */
const MEASURE_SIZE = 120;

/** Where one glyph's ink falls, and where its face puts the baseline. */
export interface GlyphBox {
  /** The glyph's own ink, above and below the baseline. */
  ascent: number;
  descent: number;
  /** The ink's width, which an emoji drawn past its advance can exceed. */
  width: number;
  /** The face's ascent and descent, which are what fix the baseline. */
  faceAscent: number;
  faceDescent: number;
}

/**
 * Measure one glyph, or null where the measurement cannot be trusted.
 *
 * The inked bounding box rather than the em square or the advance, which
 * is the only way to find out that a box-drawing rule is drawn taller
 * than the line it sits on -- they are meant to tile, so they run from
 * one cell's edge into the next. Null where there is no canvas, or where
 * the engine does not report the bounding box; callers then leave the
 * glyph alone rather than move it on a guess.
 */
export function measureGlyph(
  char: string,
  fontSize: number,
  fontFamily: string,
  face = "",
): GlyphBox | null {
  if (char === "") return null;
  const ctx = measuringContext();
  if (!ctx) return null;

  // `face` is whatever goes ahead of the size -- "italic bold " -- since a
  // slanted or heavier cut is not always the same height as the upright.
  // Measured large and scaled down: at a chrome size the colour emoji
  // report a box of 1.4em around a picture of 1em, and a glyph seated by
  // that box comes out a fifth smaller than its cell.
  ctx.font = `${face}${MEASURE_SIZE}px ${fontFamily}`;
  const m = ctx.measureText(char);
  const k = fontSize / MEASURE_SIZE;
  const box = {
    ascent: m.actualBoundingBoxAscent * k,
    descent: m.actualBoundingBoxDescent * k,
    width: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * k,
    faceAscent: m.fontBoundingBoxAscent * k,
    faceDescent: m.fontBoundingBoxDescent * k,
  };
  const usable = Object.values(box).every((v) => typeof v === "number" && Number.isFinite(v));
  if (!usable) return null;
  return box.ascent + box.descent > 0 ? box : null;
}

/** How to seat a glyph: scale it by this, then shift it down by that. */
export interface GlyphSeat {
  scale: number;
  /** Pixels, positive downward, applied after the scale. */
  shift: number;
}

export const GLYPH_SEAT_AS_IS: GlyphSeat = { scale: 1, shift: 0 };

/** The furthest `seatGlyph` shrinks a glyph to fit a width. */
const MIN_WIDE_SCALE = 0.5;

/**
 * Seat a glyph in a box of its own with a clear margin around it.
 *
 * Two separate things go wrong in a readout only a few pixels tall. The
 * box-drawing rules and the block elements are drawn to tile, so their
 * ink is taller than the line box and runs past both edges -- those are
 * scaled down, and only as far as they have to be, so an ordinary letter
 * keeps its size. And a glyph that sits off the baseline -- a descender,
 * or a one-eighth block hugging the floor of its cell -- can clear the
 * margin at one end and not the other, so it is nudged, again only as
 * far as it has to be.
 *
 * Nudged rather than centred on its ink: in this editor the height a
 * mark sits at is part of what it is, and centring would make the upper
 * and lower eighth blocks the same picture.
 *
 * `line` is the height of the line box the glyph is laid out in, which
 * is the font size wherever the line height is 1.
 *
 * Given a `width`, ink wider than it is scaled down to it too, with no
 * margin: an emoji is drawn wider than the two columns it takes, while a
 * letter's ink stays inside its advance and is left as it is. Only by
 * half, though: ﷽ is drawn eleven columns wide in its one, and fitted
 * whole it came out a smudge a pixel tall. Past half, the box is to clip
 * what is left over.
 */
export function seatGlyph(
  glyph: GlyphBox,
  line: number,
  height: number,
  margin: number,
  width = Number.POSITIVE_INFINITY,
): GlyphSeat {
  const ink = glyph.ascent + glyph.descent;
  const room = Math.max(0, height - margin * 2);
  const tall = ink > room && ink > 0 ? room / ink : 1;
  const wide = glyph.width > width ? Math.max(MIN_WIDE_SCALE, width / glyph.width) : 1;
  const scale = Math.min(tall, wide);

  // The line box is centred in the height, and the scale is taken about
  // its centre, so the ink's own centre moves with it.
  const baseline = (line - (glyph.faceAscent + glyph.faceDescent)) / 2 + glyph.faceAscent;
  const inkCentre = baseline - glyph.ascent + ink / 2;
  const centre = height / 2 + (inkCentre - line / 2) * scale;

  const top = centre - (ink * scale) / 2;
  const bottom = height - (centre + (ink * scale) / 2);
  if (top < margin) return { scale, shift: margin - top };
  if (bottom < margin) return { scale, shift: bottom - margin };
  return { scale, shift: 0 };
}

/** The glyph measured to derive the cell width; any ASCII one will do. */
const REFERENCE_GLYPH = "0";

export interface TextMeasurer {
  font: string;
  measureText(text: string): { width: number };
}

/**
 * Derive cell geometry by measuring one reference glyph.
 *
 * Falls back to a ratio of the font size when measurement is unavailable,
 * so metrics are always usable even before a canvas exists.
 */
export function measureCell(font: FontSpec, measurer?: TextMeasurer | null): CellMetrics {
  let advance = font.size * 0.6;
  if (measurer) {
    measurer.font = fontString(font);
    const measured = measurer.measureText(REFERENCE_GLYPH).width;
    if (Number.isFinite(measured) && measured > 0) advance = measured;
  }

  const cellHeight = Math.max(1, font.size * font.lineHeight);
  return {
    cellWidth: Math.max(1, advance + font.letterSpacing),
    cellHeight,
    // Sit the glyph on a baseline that leaves even room above and below.
    baseline: cellHeight / 2 + font.size * 0.35,
    fontSize: font.size,
    fontString: fontString(font),
    drawBlocks: font.blocks === "app",
  };
}

export function clampFont(font: FontSpec): FontSpec {
  return {
    family: font.family,
    size: clamp(font.size, MIN_FONT_SIZE, MAX_FONT_SIZE),
    letterSpacing: clamp(font.letterSpacing, MIN_LETTER_SPACING, MAX_LETTER_SPACING),
    lineHeight: clamp(font.lineHeight, MIN_LINE_HEIGHT, MAX_LINE_HEIGHT),
    ambiguousWidth: font.ambiguousWidth === 2 ? 2 : 1,
    blocks: font.blocks === "font" ? "font" : "app",
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Where the viewport is looking: a scale and a top-left offset in pixels. */
export interface Viewport {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 12;

export function clampZoom(zoom: number): number {
  return clamp(zoom, MIN_ZOOM, MAX_ZOOM);
}

export const IDENTITY_VIEWPORT: Viewport = { zoom: 1, offsetX: 0, offsetY: 0 };

/**
 * Where the grid sits on screen, and how big one cell is on it.
 *
 * The two numbers the viewport and the cell metrics come to between them,
 * written out so the modules that measure against the grid -- the crop
 * frame, the splines -- need neither. `gridView` takes both in their usual
 * shapes and does the multiplying.
 */
export interface GridView {
  cellWidth: number;
  cellHeight: number;
  offsetX: number;
  offsetY: number;
}

export function gridView(
  metrics: { cellWidth: number; cellHeight: number },
  viewport: Viewport,
): GridView {
  return {
    cellWidth: metrics.cellWidth * viewport.zoom,
    cellHeight: metrics.cellHeight * viewport.zoom,
    offsetX: viewport.offsetX,
    offsetY: viewport.offsetY,
  };
}

/**
 * A cell's width over its height, which is the space any curve or
 * constrained shape has to be reasoned about in: a cell is about half as
 * wide as it is tall, so a unit across and a unit down are not the same
 * distance.
 */
export function gridAspect(view: GridView): number {
  return view.cellHeight > 0 ? view.cellWidth / view.cellHeight : 1;
}

/** Pixel position of a cell's top-left corner. */
export function cellToPixel(
  x: number,
  y: number,
  metrics: CellMetrics,
  viewport: Viewport,
): { x: number; y: number } {
  return {
    x: viewport.offsetX + x * metrics.cellWidth * viewport.zoom,
    y: viewport.offsetY + y * metrics.cellHeight * viewport.zoom,
  };
}

/**
 * The cell under a pixel position. Coordinates may fall outside the grid;
 * callers decide whether to clamp or ignore.
 */
export function pixelToCell(
  px: number,
  py: number,
  metrics: CellMetrics,
  viewport: Viewport,
): { x: number; y: number } {
  return {
    x: Math.floor((px - viewport.offsetX) / (metrics.cellWidth * viewport.zoom)),
    y: Math.floor((py - viewport.offsetY) / (metrics.cellHeight * viewport.zoom)),
  };
}

/** Total pixel size of a grid at the current zoom. */
export function gridPixelSize(
  width: number,
  height: number,
  metrics: CellMetrics,
  viewport: Viewport,
): { width: number; height: number } {
  return {
    width: width * metrics.cellWidth * viewport.zoom,
    height: height * metrics.cellHeight * viewport.zoom,
  };
}

/**
 * Zoom about a fixed pixel, keeping whatever is under it in place.
 * This is what a touchpad pinch or a ctrl-wheel should feel like.
 */
export function zoomAt(viewport: Viewport, nextZoom: number, px: number, py: number): Viewport {
  const zoom = clampZoom(nextZoom);
  const ratio = zoom / viewport.zoom;
  return {
    zoom,
    offsetX: px - (px - viewport.offsetX) * ratio,
    offsetY: py - (py - viewport.offsetY) * ratio,
  };
}

/**
 * The viewport moved as little as it takes to show a block of cells.
 *
 * Each axis is taken on its own. A block that fits is brought fully into
 * view, a cell or two clear of the edge, so the text cursor never sits
 * flush against it. One too large to fit is left where it is if any of it
 * shows, and centred if none does: scrolling a fill half the size of the
 * plate end to end to show all of it is not something that can be done.
 * Already in view, the viewport comes back as it was, the same object.
 */
export function revealViewport(
  viewport: Viewport,
  metrics: CellMetrics,
  rect: { x: number; y: number; width: number; height: number },
  viewWidth: number,
  viewHeight: number,
): Viewport {
  const cw = metrics.cellWidth * viewport.zoom;
  const ch = metrics.cellHeight * viewport.zoom;
  const offsetX = revealAxis(viewport.offsetX, rect.x * cw, rect.width * cw, viewWidth, cw * 2);
  const offsetY = revealAxis(viewport.offsetY, rect.y * ch, rect.height * ch, viewHeight, ch);
  if (offsetX === viewport.offsetX && offsetY === viewport.offsetY) return viewport;
  return { ...viewport, offsetX, offsetY };
}

function revealAxis(offset: number, start: number, size: number, view: number, margin: number) {
  const from = offset + start;
  const to = from + size;
  if (size > view) {
    if (to > 0 && from < view) return offset;
    return Math.round(offset + view / 2 - (from + to) / 2);
  }
  // The margin shrinks rather than push a block that only just fits off
  // the other side.
  const gap = Math.min(margin, (view - size) / 2);
  if (from < gap) return Math.round(offset + gap - from);
  if (to > view - gap) return Math.round(offset + view - gap - to);
  return offset;
}

/**
 * The viewport held to where some of the grid is still in view.
 *
 * Each axis is taken on its own. The grid may be pushed past the edge of
 * the view, so its own edges can be worked on out from under a panel, but
 * no further than leaves half the view or the whole grid on screen,
 * whichever is less. A small plate stays whole wherever it is put; a large
 * one can go until its edge reaches the middle. Already in bounds, the
 * viewport comes back as it was, the same object.
 */
export function clampViewport(
  viewport: Viewport,
  gridWidth: number,
  gridHeight: number,
  metrics: CellMetrics,
  viewWidth: number,
  viewHeight: number,
): Viewport {
  const size = gridPixelSize(gridWidth, gridHeight, metrics, viewport);
  const offsetX = clampAxis(viewport.offsetX, size.width, viewWidth);
  const offsetY = clampAxis(viewport.offsetY, size.height, viewHeight);
  if (offsetX === viewport.offsetX && offsetY === viewport.offsetY) return viewport;
  return { ...viewport, offsetX, offsetY };
}

function clampAxis(offset: number, size: number, view: number) {
  const keep = Math.min(size, view / 2);
  return Math.round(clamp(offset, keep - size, view - keep));
}

/** Centre a grid of the given cell size inside a viewport of pixel size. */
export function centerViewport(
  gridWidth: number,
  gridHeight: number,
  metrics: CellMetrics,
  zoom: number,
  viewWidth: number,
  viewHeight: number,
): Viewport {
  const size = gridPixelSize(gridWidth, gridHeight, metrics, { zoom, offsetX: 0, offsetY: 0 });
  return {
    zoom,
    offsetX: Math.round((viewWidth - size.width) / 2),
    offsetY: Math.round((viewHeight - size.height) / 2),
  };
}

/**
 * Breathing room between the plate and the edge of the view, in pixels.
 * The sheet is meant to read as a sheet on a desk, not as a full bleed.
 */
export const VIEW_MARGIN = 56;

/** The largest zoom at which a grid fits inside the viewport, with margin. */
export function fitZoom(
  gridWidth: number,
  gridHeight: number,
  metrics: CellMetrics,
  viewWidth: number,
  viewHeight: number,
  margin = VIEW_MARGIN,
): number {
  const usableWidth = Math.max(1, viewWidth - margin * 2);
  const usableHeight = Math.max(1, viewHeight - margin * 2);
  return clampZoom(
    Math.min(
      usableWidth / (gridWidth * metrics.cellWidth),
      usableHeight / (gridHeight * metrics.cellHeight),
    ),
  );
}
