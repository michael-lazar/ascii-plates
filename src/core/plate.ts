/**
 * A plate: the document model.
 *
 * Layers hold the art. Under them sits the Background: the sheet itself,
 * with its paper and ink, the border, and the title and caption lettered
 * above and below it. The Background's drawn parts are computed on demand rather
 * than painted into a layer, so adjusting the margin or retyping a caption
 * never disturbs the art.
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
import { createGrid, type Grid, setCell, WIDE_CONT } from "@/core/grid";
import { cloneLayer, compositeCell, createLayer, type Layer, type LayerId } from "@/core/layer";
import type { ReferenceImage } from "@/core/reference";
import { cloneSpline, type Spline } from "@/core/spline";
import { centerOffset, wrapText } from "@/core/text";
import { DEFAULT_THEME_ID, getTheme, themeName } from "@/core/themes";
import { graphemeWidth, toGraphemes } from "@/core/unicode";
import { DEFAULT_FONT, type FontSpec } from "@/render/metrics";

/** A horizontal sheet, roughly the proportions of a printed plate. */
export const DEFAULT_WIDTH = 50;
export const DEFAULT_HEIGHT = 16;

export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 1000;

export interface BorderSpec {
  /** A style from the border list, or BORDER_NONE_ID for no rule. */
  styleId: string;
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
   * The two palette slots Default is, and the Background is drawn in.
   * The bg is the paper; the fg is the ink the border and lettering are
   * drawn in, and what a cell painted Default resolves to.
   */
  defaultColors: DefaultColors;
  /**
   * The Background's eye. Hiding it takes the whole sheet away -- paper,
   * border and lettering -- and leaves the art standing on nothing, which
   * is how you see what the art has and has not painted.
   */
  backgroundVisible: boolean;
  border: BorderSpec;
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
   * The picture being traced from, or null for none.
   *
   * Saved with the plate and never exported, like the guides. One at a
   * time: a second one dropped on replaces the first.
   */
  reference: ReferenceImage | null;
}

export function createTextBlock(): TextBlock {
  return { text: "" };
}

export function createPlate(
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  font: FontSpec = DEFAULT_FONT,
): Plate {
  const layer = createLayer(width, height, "Layer 1");
  return {
    width,
    height,
    layers: [layer],
    activeLayerId: layer.id,
    defaultColors: { ...getTheme(DEFAULT_THEME_ID).defaultColors },
    backgroundVisible: true,
    font: { ...font },
    border: {
      styleId: DEFAULT_BORDER_STYLE_ID,
      // Wider than it is tall, so the margin reads as even on a grid
      // whose cells are about half as wide as they are high.
      inset: { x: 4, y: 2 },
    },
    title: createTextBlock(),
    caption: createTextBlock(),
    themeId: DEFAULT_THEME_ID,
    palette: [...getTheme(DEFAULT_THEME_ID).palette],
    swatches: [],
    splines: [],
    reference: null,
  };
}

export function clonePlate(plate: Plate): Plate {
  return {
    ...plate,
    layers: plate.layers.map(cloneLayer),
    defaultColors: { ...plate.defaultColors },
    border: { ...plate.border, inset: { ...plate.border.inset } },
    title: { ...plate.title },
    caption: { ...plate.caption },
    font: { ...plate.font },
    splines: plate.splines.map(cloneSpline),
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

/** The rectangle the border sits on, whether or not a rule is drawn there. */
export function plateBorderRect(plate: Plate): Rect | null {
  return borderRect(plate.width, plate.height, plate.border.inset);
}

/** True when the plate draws a rule, as opposed to a border style of none. */
export function hasBorder(plate: Plate): boolean {
  return hasRule(plate.border.styleId);
}

/**
 * True where a cell is on the border line or outside it.
 *
 * Art is no longer fenced out of the margin -- a plate whose drawing
 * breaks its own frame is a plate, and the fence also made that
 * impossible -- so this is not a rule about where a stroke may go. It is
 * what `clearMargin` erases when something has strayed out there.
 */
export function inMargin(plate: Plate, x: number, y: number): boolean {
  const rect = plateBorderRect(plate);
  if (!rect) return false;
  const inner = borderInterior(rect);
  if (inner.width <= 0 || inner.height <= 0) return false;
  return x < inner.x || y < inner.y || x >= inner.x + inner.width || y >= inner.y + inner.height;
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
 * The colours everything on the Background is drawn in.
 *
 * Default for the ink and Transparent for the background: the border and
 * the lettering are the Background's own marks, so they take the default
 * foreground and sit straight on its paper. There is no separate colour
 * for a rule or a caption to be.
 */
const BACKGROUND_INK = { fg: COLOR_DEFAULT, bg: COLOR_INHERIT } as const;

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
  const style = getBorderStyle(plate.border.styleId);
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
      if (setCell(overlay, at, y, { char: glyph, ...BACKGROUND_INK })) covered = at + width - 1;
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
    if (!setCell(overlay, cursor, row, { char: g, ...BACKGROUND_INK })) break;
    cursor += graphemeWidth(g);
  }
}

/**
 * Paint the border and the title/caption into a fresh transparent grid.
 *
 * Cells the overlay does not draw stay transparent, so the result
 * composites cleanly on top of the layer stack.
 */
export function buildOverlay(plate: Plate): Grid {
  const overlay = createGrid(plate.width, plate.height);
  const rect = plateBorderRect(plate);
  if (hasBorder(plate) && rect) drawBorder(plate, overlay, rect);
  drawTextBlock(plate, overlay, plate.title, "above");
  drawTextBlock(plate, overlay, plate.caption, "below");
  return overlay;
}

/** The id the Background goes by wherever a layer id is wanted. */
export const BACKGROUND_LAYER_ID = "background";

/**
 * The border and the lettering, dressed as a layer.
 *
 * It goes in underneath the real ones. The overlay used to be painted
 * last, over the top of everything, which was unarguable while art was
 * fenced out of the margin -- nothing could be under it. Now that a
 * stroke may cross the frame, being painted last would mean the frame
 * always won, and drawing over the border would do nothing you could
 * see. At the bottom of the stack it behaves the way the bottom layer
 * does: it shows wherever nothing has been drawn on top of it.
 *
 * Locked, because nothing edits it: it is rebuilt from the plate's own
 * border and text on every composite.
 */
function backgroundLayer(grid: Grid): Layer {
  return {
    id: BACKGROUND_LAYER_ID,
    name: "Background",
    visible: true,
    locked: true,
    grid,
    mask: null,
    maskEnabled: false,
  };
}

/**
 * Flatten layers and Background into a single grid.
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
 */
export function compositePlate(plate: Plate): Grid {
  const out = createGrid(plate.width, plate.height);
  const defaults = {
    fg: COLOR_DEFAULT,
    bg: plate.backgroundVisible ? COLOR_DEFAULT : COLOR_INHERIT,
  };
  const stack = plate.backgroundVisible
    ? [backgroundLayer(buildOverlay(plate)), ...plate.layers]
    : plate.layers;

  // setCell keeps double-width footprints intact.
  for (let y = 0; y < plate.height; y++) {
    for (let x = 0; x < plate.width; x++) {
      const cell = compositeCell(stack, x, y, defaults);
      if (cell.char === WIDE_CONT) continue; // written by its anchor
      setCell(out, x, y, cell);
    }
  }

  // Everything composited above is concrete already; this catches the
  // cells a wide glyph clipped by the right edge left untouched.
  for (let i = 0; i < out.chars.length; i++) {
    if (out.fg[i] === COLOR_INHERIT) out.fg[i] = defaults.fg;
    if (out.bg[i] === COLOR_INHERIT) out.bg[i] = defaults.bg;
  }
  return out;
}
