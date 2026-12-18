/**
 * A plate: the document model.
 *
 * Layers hold the art. Under them sits the Background: the sheet itself,
 * with its paper and ink. On the paper sits the frame: the border, the
 * margin around it, and the title and caption lettered above and below
 * it. The frame's marks are computed on demand rather than painted into a
 * layer, so adjusting the margin or retyping a caption never disturbs the
 * art.
 */

import {
  borderGlyphAt,
  borderInterior,
  borderRect,
  DEFAULT_BORDER_STYLE_ID,
  getBorderStyle,
  hasRule,
  type Inset,
  type Rect,
} from "@/core/border";
import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  type DefaultColors,
  type Theme,
} from "@/core/colors";
import { MAX_WIDTH, maxHeightFor } from "@/core/formats";
import {
  ATTR_NONE,
  type Cell,
  cellIndex,
  cellWidth,
  createGrid,
  EMPTY,
  type Grid,
  isBlankGlyph,
  setCell,
  WIDE_CONT,
} from "@/core/grid";
import { cloneLayer, compositeCell, createLayer, type Layer, type LayerId } from "@/core/layer";
import type { ReferenceImage } from "@/core/reference";
import type { RulerMark } from "@/core/rulerMarks";
import { cloneSpline, type Spline } from "@/core/spline";
import { centerOffset, wrapText } from "@/core/text";
import { DEFAULT_THEME_ID, getTheme, themeName } from "@/core/themes";
import { graphemeWidth, toGraphemes } from "@/core/unicode";
import { DEFAULT_FONT, type FontSpec } from "@/render/metrics";

/** A horizontal sheet, roughly the proportions of a printed plate. */
export const DEFAULT_WIDTH = 50;
export const DEFAULT_HEIGHT = 16;

export const MIN_DIMENSION = 1;
/**
 * The largest canvas: in columns, in rows, and in cells, which keeps the
 * two sides from both being at their limits. Kept in formats.ts, where the
 * main process can read them too.
 */
export { MAX_CELLS, MAX_HEIGHT, MAX_WIDTH, maxHeightFor, maxWidthFor } from "@/core/formats";

/** A whole number of columns or rows, kept between one and `max`. */
export function clampDimension(value: number, max: number): number {
  if (!Number.isFinite(value)) return MIN_DIMENSION;
  return Math.min(max, Math.max(MIN_DIMENSION, Math.round(value)));
}

/**
 * A canvas size kept within the limits: each side between one and its
 * most, and the rows cut back until the whole is no more than
 * MAX_CELLS. The columns are kept, as the side a picture is read across.
 */
export function clampSize(width: number, height: number): { width: number; height: number } {
  const w = clampDimension(width, MAX_WIDTH);
  return { width: w, height: clampDimension(height, maxHeightFor(w)) };
}

/** A margin as a whole number of cells, never less than none. */
function wholeInset(inset: Inset): Inset {
  const whole = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);
  return { x: whole(inset.x), y: whole(inset.y) };
}

/**
 * The frame: the border, the margin around it, and the title and caption
 * lettered on the margin.
 */
export interface FrameSpec {
  /**
   * Whether the plate has a frame at all. Off, there is no border, no
   * margin and no lettering, and the rest of the frame's settings wait,
   * unchanged, for it to come back on.
   */
  enabled: boolean;
  /**
   * Whether the frame masks the art. On, nothing a layer draws shows on
   * the frame -- the margin, and the border line when one is drawn -- so
   * the frame reads as over the art; off, it is under it and art drawn
   * there covers it. The art is hidden, never erased.
   */
  masked: boolean;
  /** A style from the border list, or BORDER_NONE_ID for no rule. */
  border: string;
  /** Distance from each canvas edge to the border line. */
  inset: Inset;
}

/** A title or caption: text only, centred on the border, in the default ink. */
export interface TextBlock {
  text: string;
}

export interface Plate {
  width: number;
  height: number;
  layers: Layer[];
  activeLayerId: LayerId;
  /**
   * The two colours Default is, and the Background is drawn in: colours
   * of their own, never slots (see isDefaultColor).
   * The bg is the paper; the fg is the ink the border and lettering are
   * drawn in, and what a cell painted Default resolves to.
   */
  defaultColors: DefaultColors;
  /**
   * The Background's eye. Hiding it takes the paper away and leaves the
   * art standing on nothing, which is how you see what the art has and
   * has not painted, and what a PNG without its paper will show. The
   * frame's marks stay: they are the frame's, and it has its own switch.
   */
  backgroundVisible: boolean;
  frame: FrameSpec;
  title: TextBlock;
  caption: TextBlock;
  /**
   * The theme the palette was loaded from, by id.
   *
   * A name rather than a link: the colours are the palette below, and
   * this says which set they started as, so the panel can tell whether
   * they still match it.
   */
  themeId: string;
  /**
   * The sixteen colours the slots resolve to, as "#rrggbb".
   *
   * Part of the document, so a plate looks the same wherever it is
   * opened and a slot can be changed without a theme having to exist for
   * the result. Replaced rather than written into, so anything holding
   * the old array still has the old colours.
   */
  palette: readonly string[];
  /**
   * Colours from outside the palette kept to hand, in the order they
   * joined.
   *
   * A colour joins when it is picked from outside the palette and stays
   * until it is edited or deleted; nothing is pushed out to make room.
   * Joining is not an edit, like moving the reference image: it is a
   * convenience for getting back to a colour, not part of the picture.
   * Editing or deleting one is, and is a step to undo.
   */
  swatches: readonly ColorRef[];
  /**
   * The face the plate is drawn in, with its size, spacing and line
   * height.
   *
   * Part of the document, because a plate's proportions are the font's:
   * the same grid at a different cell width is a different picture, and
   * a plate opened under another font than it was drawn in is wrong with
   * nothing recording what it should have been. The preference is the
   * font a new plate starts with, and no more.
   */
  font: FontSpec;
  /**
   * The construction lines the plate is composed on.
   *
   * Part of the document rather than a preference, because a guide is a
   * fact about one composition -- the arc this plate's figures stand on --
   * and not a setting the application is in. They are never composited and
   * never exported: the renderer does not know about them at all, and the
   * editor draws them with the rest of its chrome.
   */
  splines: Spline[];
  /**
   * The marks and spans set on the rulers, in the order they were made.
   *
   * Part of the document for the reason the splines are: a margin, a
   * column or where the title goes is a fact about this composition.
   * Never exported, and kept on the canvas: see `rulerMarks.ts`.
   */
  rulerMarks: readonly RulerMark[];
  /**
   * The picture being traced from, or null for none.
   *
   * Saved with the plate and never exported, like the guides. One at a
   * time: a second one dropped on replaces the first.
   */
  reference: ReferenceImage | null;
}

/**
 * What a new plate starts with: the sheet, before anything is drawn on it.
 *
 * The fields of a plate that describe the sheet rather than what is on
 * it, and so the ones worth a default. Settings keeps these; a plate
 * already open keeps its own, and changing them never touches it.
 */
export interface NewDocumentDefaults {
  width: number;
  height: number;
  /** A generic family here means whatever face the machine draws it in. */
  font: FontSpec;
  /** A theme by id, built in or saved. One that has gone falls back to the default. */
  themeId: string;
  frame: FrameSpec;
}

/** The defaults the app comes with, and what Restore defaults puts back. */
export const BUILT_IN_DEFAULTS: NewDocumentDefaults = {
  width: DEFAULT_WIDTH,
  height: DEFAULT_HEIGHT,
  font: DEFAULT_FONT,
  themeId: DEFAULT_THEME_ID,
  frame: {
    enabled: false,
    masked: false,
    border: DEFAULT_BORDER_STYLE_ID,
    // Wider than it is tall, so the margin reads as even on a grid
    // whose cells are about half as wide as they are high.
    inset: { x: 4, y: 2 },
  },
};

export function cloneDefaults(defaults: NewDocumentDefaults): NewDocumentDefaults {
  return {
    ...defaults,
    font: { ...defaults.font },
    frame: { ...defaults.frame, inset: { ...defaults.frame.inset } },
  };
}

/**
 * A new plate from the defaults, in the theme they name.
 *
 * The theme is passed in, already looked up, because a saved theme lives
 * in the preferences rather than here. A size, when given, wins over the
 * default one: text imported as a plate is as big as the text.
 */
export function plateFromDefaults(
  defaults: NewDocumentDefaults,
  theme: Theme,
  size: { width: number; height: number } = defaults,
): Plate {
  const plate = createPlate(size.width, size.height, defaults.font);
  plate.frame = { ...defaults.frame, inset: wholeInset(defaults.frame.inset) };
  return withTheme(plate, theme);
}

export function createTextBlock(): TextBlock {
  return { text: "" };
}

export function createPlate(
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  font: FontSpec = DEFAULT_FONT,
): Plate {
  // A size from anywhere but the core's own operations -- a setting, a
  // field, a file -- is made whole and brought within the limits here. A
  // fractional side gives a grid whose length is not width times height,
  // and the first row read past its end takes the whole window down.
  const { width: w, height: h } = clampSize(width, height);
  const layer = createLayer(w, h, "Layer 1");
  return {
    width: w,
    height: h,
    layers: [layer],
    activeLayerId: layer.id,
    defaultColors: { ...getTheme(DEFAULT_THEME_ID).defaultColors },
    backgroundVisible: true,
    font: { ...font },
    frame: { ...BUILT_IN_DEFAULTS.frame, inset: { ...BUILT_IN_DEFAULTS.frame.inset } },
    title: createTextBlock(),
    caption: createTextBlock(),
    themeId: DEFAULT_THEME_ID,
    palette: [...getTheme(DEFAULT_THEME_ID).palette],
    swatches: [],
    splines: [],
    rulerMarks: [],
    reference: null,
  };
}

export function clonePlate(plate: Plate): Plate {
  return {
    ...plate,
    layers: plate.layers.map(cloneLayer),
    defaultColors: { ...plate.defaultColors },
    frame: { ...plate.frame, inset: { ...plate.frame.inset } },
    title: { ...plate.title },
    caption: { ...plate.caption },
    font: { ...plate.font },
    splines: plate.splines.map(cloneSpline),
    // Each mark is never changed once made, so the list is all there is to copy.
    rulerMarks: plate.rulerMarks.slice(),
    reference: plate.reference ? { ...plate.reference } : null,
  };
}

/** How many swatches a plate keeps: four rows of the panel. */
export const MAX_SWATCHES = 32;

const THEME_CACHE = new WeakMap<readonly string[], Theme>();

/**
 * The plate's own colours in the shape the renderer takes a theme in.
 *
 * Cached against the palette, so a plate that has not changed colour
 * hands back the same object and anything keyed on it stays valid.
 */
export function plateTheme(plate: Plate): Theme {
  const { fg, bg } = plate.defaultColors;
  const cached = THEME_CACHE.get(plate.palette);
  if (
    cached?.id === plate.themeId &&
    cached.defaultColors.fg === fg &&
    cached.defaultColors.bg === bg
  ) {
    return cached;
  }
  const theme: Theme = {
    id: plate.themeId,
    name: themeName(plate.themeId),
    palette: plate.palette,
    defaultColors: { fg, bg },
  };
  THEME_CACHE.set(plate.palette, theme);
  return theme;
}

/** Load a theme into a plate: its sixteen colours and its default colours. */
export function withTheme(plate: Plate, theme: Theme): Plate {
  return {
    ...plate,
    themeId: theme.id,
    palette: [...theme.palette],
    defaultColors: {
      ...plate.defaultColors,
      fg: theme.defaultColors.fg,
      bg: theme.defaultColors.bg,
    },
  };
}

export function findLayer(plate: Plate, id: LayerId): Layer | undefined {
  return plate.layers.find((l) => l.id === id);
}

export function activeLayer(plate: Plate): Layer {
  return findLayer(plate, plate.activeLayerId) ?? plate.layers[0]!;
}

export function layerIndex(plate: Plate, id: LayerId): number {
  return plate.layers.findIndex((l) => l.id === id);
}

/**
 * The rectangle the border sits on, whether or not a rule is drawn there,
 * and whether or not the frame is on.
 */
export function plateBorderRect(plate: Plate): Rect | null {
  return borderRect(plate.width, plate.height, plate.frame.inset);
}

/** True when the plate draws a rule: the frame is on and its border is not none. */
export function hasBorder(plate: Plate): boolean {
  return plate.frame.enabled && hasRule(plate.frame.border);
}

/**
 * True where a cell is part of the frame: the margin, and the border line
 * when one is drawn.
 *
 * This is the shape the frame masks. With no rule the line's cells are
 * the art's, like the rest of the inside, so a plate can be drawn right
 * out to where a border would be -- and choosing a border later hides
 * what was drawn there again.
 *
 * Geometry only: it says nothing about whether the frame is on or masks.
 */
export function inFrame(plate: Plate, x: number, y: number): boolean {
  return frameTest(plate)(x, y);
}

/** True when the frame is on and hides the art drawn on it. */
export function masksArt(plate: Plate): boolean {
  return plate.frame.enabled && plate.frame.masked;
}

/**
 * The smallest rectangle round everything drawn, or null on a blank plate.
 *
 * What Crop to Content cuts to. A cell is drawn when it has a grapheme
 * other than a plain space, or a background of its own; a space with
 * neither shows nothing, so it is left out like a cell never touched.
 * Every layer counts, hidden ones too: the crop cuts all of them, and
 * measuring only what shows would cut away art that is merely switched
 * off. Art a masking frame hides does not: that art has been put out of
 * the picture on purpose, and the frame is laid round what is left. The
 * frame, title and caption do not count either: they are laid out from
 * the plate's edges, so they follow the crop rather than hold it open.
 */
export function contentBounds(plate: Plate): Rect | null {
  let left = plate.width;
  let top = plate.height;
  let right = -1;
  let bottom = -1;
  const onFrame = masksArt(plate) ? frameTest(plate) : null;
  for (const { grid } of plate.layers) {
    // A wide glyph that reaches the frame with either half is hidden whole.
    const hidden = (x: number, y: number, i: number): boolean => {
      if (!onFrame) return false;
      if (onFrame(x, y)) return true;
      if (grid.chars[i] === WIDE_CONT) return onFrame(x - 1, y);
      return x + 1 < grid.width && grid.chars[i + 1] === WIDE_CONT && onFrame(x + 1, y);
    };
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const i = cellIndex(grid, x, y);
        const char = grid.chars[i];
        const drawn = grid.bg[i] !== COLOR_INHERIT || !isBlankGlyph(char!, grid.attrs[i]!);
        if (!drawn || hidden(x, y, i)) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return null;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/**
 * Columns a title or caption wraps to: the border, else the whole canvas.
 * Finer control comes from typing the line breaks you want.
 */
export function textBlockWidth(plate: Plate): number {
  const rect = plateBorderRect(plate);
  return rect ? rect.width : plate.width;
}

/** The span a text block is centred within: the border, else the whole canvas. */
function textField(plate: Plate): { x: number; width: number } {
  const rect = plateBorderRect(plate);
  return rect ? { x: rect.x, width: rect.width } : { x: 0, width: plate.width };
}

/**
 * The colours the frame's marks are drawn in.
 *
 * Default for the ink and Transparent for the background: the border and
 * the lettering take the default foreground and sit straight on the
 * paper, or on nothing when the paper is hidden. There is no separate
 * colour for a rule or a caption to be.
 */
const FRAME_INK = { fg: COLOR_DEFAULT, bg: COLOR_INHERIT } as const;

/**
 * Draw the frame, a row at a time.
 *
 * Where ambiguous characters are two columns wide, so is every box-drawing
 * glyph, and the frame is laid the way a terminal would lay it: each glyph
 * covers two columns and the next starts after it. A glyph on the right
 * edge starts one column in, so it still ends on the edge -- and on a
 * frame of odd width that leaves one column of the top and bottom rules
 * open, as it would in the terminal.
 */
function drawBorder(plate: Plate, overlay: Grid, rect: Rect): void {
  const style = getBorderStyle(plate.frame.border);
  const right = rect.x + rect.width - 1;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    let covered = -1;
    for (let x = rect.x; x <= right; x++) {
      const glyph = borderGlyphAt(rect, style, x, y);
      if (glyph === null) continue;
      const width = graphemeWidth(glyph);
      if (width === 2 && x === right - 1) continue; // the edge's glyph takes this column
      if (x <= covered && !(width === 2 && x === right)) continue;
      const at = width === 2 && x === right ? Math.max(rect.x, right - 1) : x;
      if (setCell(overlay, at, y, { char: glyph, ...FRAME_INK })) covered = at + width - 1;
    }
  }
}

function drawTextBlock(
  plate: Plate,
  overlay: Grid,
  block: TextBlock,
  side: "above" | "below",
): void {
  if (block.text === "") return;

  const lines = wrapText(block.text, textBlockWidth(plate));
  if (lines.length === 0) return;

  const rect = plateBorderRect(plate);
  const field = textField(plate);

  // Stack upward from just above the border, or downward from just below it.
  const firstRow =
    side === "above"
      ? (rect ? rect.y : plate.height) - lines.length
      : rect
        ? rect.y + rect.height
        : 0;

  for (let i = 0; i < lines.length; i++) {
    const row = firstRow + i;
    if (row < 0 || row >= plate.height) continue;
    drawCenteredLine(overlay, lines[i]!, row, field);
  }
}

function drawCenteredLine(
  overlay: Grid,
  line: string,
  row: number,
  field: { x: number; width: number },
): void {
  if (line === "") return;
  const graphemes = toGraphemes(line);

  let lineWidth = 0;
  for (const g of graphemes) lineWidth += graphemeWidth(g);

  let cursor = field.x + centerOffset(lineWidth, field.width);
  for (const g of graphemes) {
    if (!setCell(overlay, cursor, row, { char: g, ...FRAME_INK })) break;
    cursor += graphemeWidth(g);
  }
}

/**
 * Paint the border and the title/caption into a fresh transparent grid.
 *
 * Cells the overlay does not draw stay transparent, so the result
 * composites cleanly with the layer stack. Empty when the frame is off.
 */
export function buildOverlay(plate: Plate): Grid {
  const overlay = createGrid(plate.width, plate.height);
  if (!plate.frame.enabled) return overlay;
  const rect = plateBorderRect(plate);
  if (hasBorder(plate) && rect) drawBorder(plate, overlay, rect);
  drawTextBlock(plate, overlay, plate.title, "above");
  drawTextBlock(plate, overlay, plate.caption, "below");
  return overlay;
}

/** The id the Background goes by wherever a layer id is wanted. */
export const BACKGROUND_LAYER_ID = "background";

/**
 * The frame's marks, dressed as a layer.
 *
 * It goes in underneath the real ones. The overlay used to be painted
 * last, over the top of everything, which was unarguable while art was
 * fenced out of the margin -- nothing could be under it. Now that a
 * stroke may cross the frame, being painted last would mean the frame
 * always won, and drawing over the border would do nothing you could
 * see. At the bottom of the stack it behaves the way the bottom layer
 * does: it shows wherever nothing has been drawn on top of it. A frame
 * that masks the art reads as over it all the same, because the art is
 * taken away from its cells rather than the frame being moved up.
 *
 * Locked, because nothing edits it: it is rebuilt from the plate's own
 * frame and text on every composite.
 */
function frameLayer(grid: Grid): Layer {
  return {
    id: "frame",
    name: "Frame",
    visible: true,
    locked: true,
    grid,
    mask: null,
    maskEnabled: false,
  };
}

/** `inFrame` with the rectangle worked out once, for testing every cell. */
function frameTest(plate: Plate): (x: number, y: number) => boolean {
  const rect = plateBorderRect(plate);
  if (!rect) return () => false;
  const inside = hasRule(plate.frame.border) ? borderInterior(rect) : rect;
  const right = inside.x + inside.width;
  const bottom = inside.y + inside.height;
  return (x, y) => x < inside.x || y < inside.y || x >= right || y >= bottom;
}

/**
 * Flatten layers and frame onto the paper, as a single grid.
 *
 * Every cell comes back with a concrete grapheme. Colours come back as
 * palette slots or as Default, which the renderer and the exports resolve
 * against the default colours -- Default is kept rather than resolved here so that
 * ANSI export can still say "the terminal's own colour" for it.
 *
 * With the Background hidden, a background nothing painted stays Transparent.
 * That is the one case a flattened plate carries transparency, and it is
 * the point: it is what the checker is drawn on, and what a PNG exported
 * without its paper leaves clear.
 *
 * A frame that masks the art takes every layer away from its cells,
 * glyph and background both, so what shows there is the frame's own
 * marks on the paper -- or on nothing, with the paper hidden. A wide
 * glyph that reaches the frame with either column goes entirely, rather
 * than leaving half of itself inside: the plate is always text that could
 * be printed, and half a glyph cannot be.
 */
export function compositePlate(plate: Plate): Grid {
  const out = createGrid(plate.width, plate.height);
  const compositor = plateCompositor(plate);
  for (let y = 0; y < plate.height; y++) compositor.row(out, y);
  return out;
}

/**
 * What the flattened plate would show at a cell once one layer's cell
 * there is cleared, as writing over the other half of a wide glyph clears
 * it: whatever the layers above and below it make of that cell.
 *
 * For the preview of such a write, which has to show the half it takes
 * away as well as the cell it writes. Only ever asked about a cell or two,
 * so the frame is drawn the first time it is asked rather than up front.
 * A wide glyph showing through comes back as a blank: its other half is
 * a cell this does not know the fate of, and half of one cannot be shown.
 */
export function plateCellCleared(plate: Plate, layerId: LayerId): (x: number, y: number) => Cell {
  let flattening: PlateStack | null = null;
  let others: Layer[] = [];
  return (x, y) => {
    if (!flattening) {
      flattening = plateStack(plate);
      others = flattening.stack.filter((layer) => layer.id !== layerId);
    }
    const { defaults, frame, masked, onFrame, hidesGlyph } = flattening;
    const cell =
      masked && onFrame(x, y)
        ? compositeCell([frame], x, y, defaults)
        : compositeCell(others, x, y, defaults, masked ? hidesGlyph : undefined);
    if (cell.char === WIDE_CONT || cellWidth(cell.char) === 2) {
      return { char: EMPTY, fg: cell.fg, bg: cell.bg };
    }
    return cell;
  };
}

/**
 * Flattens a plate a row at a time, with everything that is the same for
 * every row -- the frame's marks above all, which take a whole grid to
 * draw -- worked out once.
 *
 * A row of the flattened plate depends on that row of each layer and on
 * nothing else: a wide glyph and the frame's half-glyph rule reach a
 * column either side, never another row. So a row can be done again on
 * its own after a stroke writes to it, and comes out exactly as a whole
 * new composite would have it. That holds only while the plate is the
 * same one -- the same layers, frame, text and switches -- which is for
 * the caller to know.
 */
export interface PlateCompositor {
  /** Flatten row `y` into `out`, a grid the size of the plate, over whatever it held. */
  row(out: Grid, y: number): void;
}

/** What flattening a plate takes that is the same for every cell of it. */
interface PlateStack {
  defaults: { fg: ColorRef; bg: ColorRef };
  frame: Layer;
  /** The frame's marks, then the plate's layers, bottom first. */
  stack: Layer[];
  masked: boolean;
  onFrame: (x: number, y: number) => boolean;
  hidesGlyph: (layer: Layer, x: number, y: number) => boolean;
}

function plateStack(plate: Plate): PlateStack {
  const defaults = {
    fg: COLOR_DEFAULT,
    bg: plate.backgroundVisible ? COLOR_DEFAULT : COLOR_INHERIT,
  };
  const frame = frameLayer(buildOverlay(plate));
  const onFrame = frameTest(plate);
  const hidesGlyph = (layer: Layer, x: number, y: number): boolean => {
    if (layer === frame) return false;
    const { grid } = layer;
    if (x > 0 && grid.chars[cellIndex(grid, x, y)] === WIDE_CONT && onFrame(x - 1, y)) return true;
    return (
      x + 1 < grid.width && grid.chars[cellIndex(grid, x + 1, y)] === WIDE_CONT && onFrame(x + 1, y)
    );
  };
  return {
    defaults,
    frame,
    stack: [frame, ...plate.layers],
    masked: masksArt(plate),
    onFrame,
    hidesGlyph,
  };
}

export function plateCompositor(plate: Plate): PlateCompositor {
  const { defaults, frame, stack, masked, onFrame, hidesGlyph } = plateStack(plate);

  return {
    row(out, y) {
      const start = y * out.width;
      const end = start + out.width;
      // As a fresh grid has it, so the row comes out as it would in one.
      out.chars.fill(EMPTY, start, end);
      out.fg.fill(COLOR_INHERIT, start, end);
      out.bg.fill(COLOR_INHERIT, start, end);
      out.attrs.fill(ATTR_NONE, start, end);

      // setCell keeps double-width footprints intact.
      for (let x = 0; x < plate.width; x++) {
        const cell =
          masked && onFrame(x, y)
            ? compositeCell([frame], x, y, defaults)
            : compositeCell(stack, x, y, defaults, masked ? hidesGlyph : undefined);
        if (cell.char === WIDE_CONT) continue; // written by its anchor
        setCell(out, x, y, cell);
      }

      // Everything composited above is concrete already; this catches the
      // cells a wide glyph clipped by the right edge left untouched.
      for (let i = start; i < end; i++) {
        if (out.fg[i] === COLOR_INHERIT) out.fg[i] = defaults.fg;
        if (out.bg[i] === COLOR_INHERIT) out.bg[i] = defaults.bg;
      }
    },
  };
}
