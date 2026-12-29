/**
 * Canvas renderer.
 *
 * Backgrounds are painted as runs of equal colour, then glyphs are drawn one
 * cell at a time so the grid stays exact. Everything the renderer needs is
 * passed in; it holds no state of its own, which makes the same code usable
 * for the on-screen canvas and for PNG export.
 */

import type { Rect } from "@/core/border";
import {
  COLOR_INHERIT,
  type ColorRef,
  checkerTone,
  cursorColor,
  type DefaultColors,
  defaultHex,
  grayOf,
  hexToRgb,
  resolveColor,
  type Theme,
} from "@/core/colors";
import {
  ATTR_BLINK,
  ATTR_BOLD,
  ATTR_ITALIC,
  ATTR_NONE,
  ATTR_REVERSE,
  ATTR_STRIKE,
  ATTR_UNDERLINE,
  attrsOf,
  type Cell,
  type CellAttrs,
  cellWidth,
  EMPTY,
  type Grid,
  getCell,
  WIDE_CONT,
} from "@/core/grid";
import type { Selection } from "@/core/selection";
import { blockRects, dotSize, type ShadeTile, shadeTile } from "@/render/blocks";
import { partLine } from "@/render/cellShapes";
import { cellShapes } from "@/render/drawn";
import type { CellMetrics, Viewport } from "@/render/metrics";

export interface RenderScene {
  /** The flattened plate. */
  grid: Grid;
  theme: Theme;
  /** The two slots Default resolves to. */
  defaultColors: DefaultColors;
  /**
   * Whether the Background's paper is painted under the art.
   *
   * False when the Background is hidden. The cells nothing has given a
   * background to are then left as they are: the checker on screen, or
   * nothing at all in an export, which is how a PNG comes out with a
   * transparent background.
   */
  paper: boolean;
  /**
   * Draw a checker where the paper would have been, so a transparent
   * cell can be told from a paper-coloured one. On screen only; an export
   * leaves those cells clear instead.
   */
  checker: boolean;
  metrics: CellMetrics;
  viewport: Viewport;
  selection: Selection | null;
  /**
   * Where the selection's top-left corner sits, when it is a stencil of
   * its own rather than one the size of the plate: a held block's outline,
   * which goes on past the plate's edges where the block hangs over them.
   * Left out, the selection is the plate's own.
   */
  selectionAt?: { x: number; y: number } | undefined;
  /**
   * Dash offset for the selection's marching ants, in pixels. The canvas
   * advances it over time; anything drawing a still frame can leave it out.
   */
  antPhase?: number;
  /** Text cursor position, or null when the canvas is not focused on a cell. */
  cursor: { x: number; y: number } | null;
  /** How the text cursor is drawn. Defaults to a steady underline. */
  cursorStyle?: CursorStyle;
  /** False during the dark half of the cursor's blink. Defaults to shown. */
  cursorVisible?: boolean;
  /**
   * False during the dark half of the shared blink clock, when blinking
   * cells show only their background. Defaults to lit, which is what any
   * still picture of the plate wants.
   */
  blinkLit?: boolean;
  /**
   * Dashed guides dividing `area` into `divisions` equal parts, across
   * and down: halves to fifths, thirds for the rule of thirds. Each line
   * runs the full width or height of `reach`, which holds the area: the
   * middle of the border's cells, so the lines meet its rule, or the
   * canvas edge when there is no frame. Left out, there are none.
   */
  guides?: { area: Rect; reach: Rect; divisions: number } | null;
  showGrid: boolean;
  /** The shadow marking where the plate ends, cast on the backdrop. Nothing without one. */
  showCanvasEdge: boolean;
  /**
   * Workspace colour behind the plate. With one set, only the plate's own
   * extent is painted in the theme background, so the sheet reads as a
   * sheet. Null fills everything, which is what PNG export wants. See
   * `backdropColor`.
   */
  backdrop: string | null;
  /**
   * The canvas as a crop would leave it, while one is being framed.
   *
   * It is drawn as the sheet in the plate's place: it casts the shadow,
   * and where it reaches past the plate it is paper, or checker, which
   * is what the room a crop adds will hold. Left out, the plate is the
   * sheet. On the backdrop only.
   */
  sheet?: Rect | null;
  /**
   * Device pixels per unit of the coordinate system being drawn in.
   *
   * Edges are snapped so that neighbouring fills share one whole device
   * pixel; what counts as whole depends on the scale the context is
   * already under. The on-screen canvas is transformed by the display's
   * ratio, so it passes that; an export draws at 1:1 and can leave this
   * out.
   */
  pixelRatio?: number;
  /**
   * The picture being traced from, drawn over the art and under the grid.
   *
   * On screen only: an export leaves it out, which is the whole of what
   * makes it a reference rather than part of the plate.
   */
  reference?: SceneReference | null;
  /**
   * The stencil of the layer being worked on, row-major and the plate's
   * size: the cells holding 0 are the ones it hides, and they take a red
   * wash. On screen only, and left out unless Show Mask is on.
   */
  maskWash?: Uint8Array | null;
  /**
   * Whether the art is drawn in greys, each as light as its colour, for
   * checking values. Only the art: the selection, the mask's wash, the
   * guides and the grid keep their colours, so every tool still reads.
   * Plaintext needs nothing here: it is a grid of its own (see `plainGrid`).
   */
  grayscale?: boolean;
  /**
   * Cells drawn in place of the grid's, keyed by `y * grid.width + x`:
   * what is on its way into the plate but not in it yet -- the brush
   * under the pointer, a line or shape in flight, a held block, a fill's
   * preview. Drawn as part of the art rather than over it, so the glyph a
   * cell would lose is not drawn at all; laid on top, the edges of a glyph
   * that runs to its cell's sides still showed past the one covering it.
   */
  overlay?: ReadonlyMap<number, Cell> | null;
}

/** The reference image as the scene draws it: decoded, placed in cells, and faded. */
export interface SceneReference {
  image: CanvasImageSource;
  rect: Rect;
  opacity: number;
}

/**
 * The text cursor's four looks: a steady underline, the same underline
 * blinking, the whole cell blinking, the way a terminal's block does, and
 * a steady dotted outline round the cell, like the tool cursor's.
 */
export type CursorStyle = "underline" | "blinking-underline" | "block" | "outline";

/**
 * What the backdrop behind the canvas is: dark in the dark appearance and
 * light in the light one, dark behind a dark canvas and light behind a
 * light one (`paper`), or always the one or the other.
 */
export type Backdrop = "appearance" | "paper" | "dark" | "light";

export const BACKDROPS: readonly Backdrop[] = ["appearance", "paper", "dark", "light"];

/**
 * The backdrop's colour, in the window's appearance.
 *
 * It follows the chrome, as Illustrator's canvas does under Match User
 * Interface Brightness, rather than the canvas, as it did until 28
 * December 2026: matching the paper put the light grey inside the dark
 * chrome whenever the canvas was light, where it was the brightest thing
 * in the window. That rule stays as Match canvas (`paper`), for art judged
against a surround that suits it. Two fixed greys, neither the middle grey the inverse
 * marks cannot be drawn against. Dark is a step above black, and the
 * canvas's edge line marks where a black canvas ends on it.
 */
export function backdropColor(
  appearance: "light" | "dark",
  backdrop: Backdrop,
  paper: string,
): string {
  const dark =
    backdrop === "appearance"
      ? appearance === "dark"
      : backdrop === "paper"
        ? darkPaper(paper)
        : backdrop === "dark";
  return dark ? CHROME.backdropDark : CHROME.backdropLight;
}

/**
 * Whether a paper takes the dark backdrop under Match canvas, the one rule
 * there was until the backdrop followed the appearance. The split is
 * checkerTone's: dark where white would stand out from the paper more
 * than black would.
 */
function darkPaper(paper: string): boolean {
  const [r, g, b] = hexToRgb(grayOf(paper));
  return r + g + b < 3 * 118;
}

export const CURSOR_STYLES: readonly CursorStyle[] = [
  "underline",
  "blinking-underline",
  "block",
  "outline",
];

/** Whether a cursor style has a dark half to blink through. */
export function cursorBlinks(style: CursorStyle): boolean {
  return style === "blinking-underline" || style === "block";
}

/*
 * A dotted line, a pixel on and a pixel off, as the character picker
 * marks the cell under the pointer. Each dot is placed by its own position
 * on a fixed checkerboard rather than by how far along a line it is, so a
 * pattern made of several lines runs on unbroken where they meet and turns
 * every corner the same way. The dots are collected first and filled as
 * one path, so a corner two lines share is filled once: drawn as an
 * inverse, a dot filled twice is no dot at all.
 *
 * Counted in device pixels, so a line sits on the same pixel edge the
 * cell's fills end on. A dot is still about a CSS pixel across, `size`
 * device pixels, on a checkerboard of that size counted from the
 * canvas's corner; a line whose edge falls partway through a square of
 * that board takes the part of the square inside it. Placed on whole CSS
 * pixels instead, a line on a Retina screen could sit a device pixel off
 * the cell it marks, each side on its own, and the outline looked shifted
 * against a glyph whose ink runs to the cell's edges.
 */

/** The side of an outline's dot in device pixels: about one CSS pixel. */
export function dotPitch(ratio: number): number {
  return Math.max(1, Math.round(ratio));
}

/** Add the dots of a dotted line along the band from row `y`, from `from` up to `to`. */
export function dotsAcross(dots: Set<string>, y: number, from: number, to: number, size = 1): void {
  const row = Math.floor(y / size);
  for (let k = Math.floor(from / size); k * size < to; k++) {
    if (((k + row) & 1) !== 0) continue;
    const x0 = Math.max(from, k * size);
    dots.add(`${x0},${y},${Math.min(to, (k + 1) * size) - x0},${size}`);
  }
}

/** Add the dots of a dotted line down the band from column `x`, from `from` up to `to`. */
export function dotsDown(dots: Set<string>, x: number, from: number, to: number, size = 1): void {
  const column = Math.floor(x / size);
  for (let k = Math.floor(from / size); k * size < to; k++) {
    if (((k + column) & 1) !== 0) continue;
    const y0 = Math.max(from, k * size);
    dots.add(`${x},${y0},${size},${Math.min(to, (k + 1) * size) - y0}`);
  }
}

/**
 * Add the dots along the inside of a box's sides, the box given in the
 * context's units and already snapped to device pixels.
 */
export function dotsInside(
  dots: Set<string>,
  box: { left: number; top: number; width: number; height: number },
  ratio: number,
  sides = { top: true, bottom: true, left: true, right: true },
): void {
  const size = dotPitch(ratio);
  const x0 = Math.round(box.left * ratio);
  const y0 = Math.round(box.top * ratio);
  const x1 = Math.round((box.left + box.width) * ratio);
  const y1 = Math.round((box.top + box.height) * ratio);
  if (sides.top) dotsAcross(dots, y0, x0, x1, size);
  if (sides.bottom) dotsAcross(dots, y1 - size, x0, x1, size);
  if (sides.left) dotsDown(dots, x0, y0, y1, size);
  if (sides.right) dotsDown(dots, x1 - size, y0, y1, size);
}

/**
 * Fill a set of dots as one path in the current fill. The dots are in
 * device pixels, and the context in units of `ratio` of them.
 */
export function fillDots(ctx: Canvas2D, dots: Set<string>, ratio = 1): void {
  ctx.beginPath();
  for (const key of dots) {
    const [x, y, w, h] = key.split(",").map((n) => Number(n) / ratio) as [
      number,
      number,
      number,
      number,
    ];
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  }
  ctx.fill();
}

/** The underline's weight, as a share of the cell's height: one pixel of a sixteen-pixel cell. */
const CURSOR_UNDERLINE = 1 / 16;

/** Colours for the editor's own chrome, kept apart from the plate palette. */
export const CHROME = {
  gridLine: "rgba(128, 128, 128, 0.25)",
  /**
   * The backdrop behind the canvas, chosen by `backdropColor`. Neither is
   * the middle grey, which the inverse marks cannot be drawn against.
   */
  backdropDark: "#2e2e2e",
  backdropLight: "#b8b8b8",
  /** The soft shadow the canvas casts on the backdrop, under its edge line. */
  canvasShadow: "rgba(0, 0, 0, 0.6)",
  /**
   * The line round the canvas, which is what marks its edge: lighter than
   * the dark backdrop and darker than the light one, so it shows whatever
   * the paper is.
   */
  canvasEdgeOnDark: "#6c6c6c",
  canvasEdgeOnLight: "#6e6e6e",
  /** The crop and reference frames, and their handles. */
  frame: "#0a7cff",
  selection: "#000000",
  /** The ants alternate with this, so the outline reads on dark art too. */
  selectionAlt: "#ffffff",
  /** Wash marking the cells a gesture is about to write. */
  previewFill: "rgba(10, 124, 255, 0.16)",
  /**
   * How much of the backdrop is laid over the part of the canvas a crop
   * would cut away.
   *
   * The backdrop's own colour rather than black, Photoshop's crop shield:
   * what goes fades into the surround, on a dark backdrop or a light one,
   * where black made a slab of a light canvas and showed nothing on a
   * black one. Heavy enough to read as "this goes" at a glance, but still
   * translucent: the whole point of framing a crop is judging it against
   * the art, and that includes the art about to go.
   */
  cropShade: 0.75,
  /**
   * Wash over the cells a layer's mask hides: rubylith, the red masking
   * film print shops cut, which is what every editor with masks borrows.
   * Light enough that the cells under it still read.
   */
  maskWash: "rgba(255, 0, 0, 0.4)",
  /**
   * Marks that must read over artwork of any colour -- the box showing
   * where a tool would land, and the outline of a drag in progress. Drawn as the difference against what is under them, which
   * for white is the inverse of it, so the mark cannot come out the same
   * colour as the thing it is drawn on.
   */
  inverse: "#ffffff",
  guide: "rgba(128, 128, 128, 0.7)",
  /**
   * The guides, in the two states they are seen in.
   *
   * Loud while the Spline tool is in hand, because then the guide is the
   * thing being worked on; quiet under every other tool, because then it
   * is a line to draw along and anything more insistent than that is in
   * the way of the drawing. The quiet one is the thirds' own grey:
   * the two marks mean the same sort of thing, and a second grey would be
   * a distinction without one.
   *
   * Magenta because the blue is the preview wash and the crop frame, the
   * black and white are the marching ants, and the grey is already
   * spoken for. A fourth mark has to be tellable from the other three at
   * a glance.
   */
  spline: "rgba(224, 0, 160, 0.9)",
  splineIdle: "rgba(128, 128, 128, 0.7)",
  /** What a guide is drawn over, so a hairline reads on dark art too. */
  splineAlt: "#ffffff",
  /**
   * The ruler marks: cyan, the colour image editors draw their guides in,
   * and not yet one of the four above. Faded while a drag is about to
   * delete one, and a wash over a span's cells while it is dragged.
   */
  rulerMark: "rgb(0, 190, 255)",
  rulerMarkFaded: "rgba(0, 190, 255, 0.35)",
  rulerSpanWash: "rgba(0, 190, 255, 0.13)",
  /** The tag giving a shape's size as it is dragged: light text on dark. */
  sizeTag: "rgba(0, 0, 0, 0.75)",
  sizeTagText: "#ffffff",
} as const;

export interface Canvas2D {
  canvas: { width: number; height: number };
  save(): void;
  restore(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  fill(fillRule?: CanvasFillRule): void;
  setLineDash(segments: number[]): void;
  drawImage(image: CanvasImageSource, dx: number, dy: number, dw: number, dh: number): void;
  lineDashOffset: number;
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  fillStyle: string;
  strokeStyle: string;
  /** Optional, so a recording context in a test can leave it out. */
  filter?: string;
  /** Optional, as `filter` is. */
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetY?: number;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
}

/**
 * Where the cells fall, and what counts as a whole pixel there.
 *
 * One object rather than a pair of sizes passed down by hand, because
 * every edge in the scene has to be snapped against the same grid or the
 * seams come back between one kind of fill and the next.
 */
export interface CellGeometry {
  offsetX: number;
  offsetY: number;
  /** Cell size in the context's own units, at the current zoom. */
  width: number;
  height: number;
  /** Device pixels per unit, which is what an edge is snapped to. */
  ratio: number;
  /**
   * The side of one dot of the shades, in device pixels, where the app
   * draws the block elements and the shades; 0 where the font does.
   *
   * With a dot, edges are snapped to whole device pixels counted from the
   * plate's corner, so panning leaves every cell the width it was.
   */
  dot: number;
}

export function cellGeometry(
  metrics: CellMetrics,
  viewport: Viewport,
  pixelRatio = 1,
): CellGeometry {
  const ratio = pixelRatio > 0 ? pixelRatio : 1;
  const width = metrics.cellWidth * viewport.zoom;
  return {
    offsetX: viewport.offsetX,
    offsetY: viewport.offsetY,
    width,
    height: metrics.cellHeight * viewport.zoom,
    ratio,
    dot: metrics.drawBlocks ? dotSize(width * ratio) : 0,
  };
}

/** The inclusive range of cells that intersects the visible canvas. */
export function visibleRange(
  scene: RenderScene,
  viewWidth: number,
  viewHeight: number,
  /** The cells to stay within: the plate's, unless told otherwise. */
  within: Rect = { x: 0, y: 0, width: scene.grid.width, height: scene.grid.height },
): { x0: number; y0: number; x1: number; y1: number } {
  const { metrics, viewport } = scene;
  const cw = metrics.cellWidth * viewport.zoom;
  const ch = metrics.cellHeight * viewport.zoom;
  return {
    x0: Math.max(within.x, Math.floor(-viewport.offsetX / cw)),
    y0: Math.max(within.y, Math.floor(-viewport.offsetY / ch)),
    x1: Math.min(within.x + within.width - 1, Math.ceil((viewWidth - viewport.offsetX) / cw)),
    y1: Math.min(within.y + within.height - 1, Math.ceil((viewHeight - viewport.offsetY) / ch)),
  };
}

export function renderScene(
  ctx: Canvas2D,
  scene: RenderScene,
  viewWidth: number,
  viewHeight: number,
): void {
  const { metrics, viewport } = scene;
  const geom = cellGeometry(metrics, viewport, scene.pixelRatio);
  const paper = paperColor(scene);

  ctx.save();
  if (scene.backdrop !== null) {
    ctx.fillStyle = scene.backdrop;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    if (scene.showCanvasEdge) drawCanvasEdge(ctx, scene, scene.backdrop, geom, paper);
    // The room a crop would add, as the crop will leave it: blank cells,
    // which show the paper or the checker. Under the plate, which is
    // drawn over whatever part of it the crop keeps.
    if (scene.sheet) drawSheet(ctx, scene, scene.sheet, geom, paper, viewWidth, viewHeight);
  }
  if (scene.paper) {
    ctx.fillStyle = paper;
    if (scene.backdrop === null) {
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    } else {
      const [plateX, plateW] = snapX(geom, 0, scene.grid.width);
      const [plateY, plateH] = snapY(geom, 0, scene.grid.height);
      ctx.fillRect(plateX, plateY, plateW, plateH);
    }
  }

  const range = visibleRange(scene, viewWidth, viewHeight);
  if (range.x1 >= range.x0 && range.y1 >= range.y0) {
    if (!scene.paper && scene.checker) drawChecker(ctx, range, geom, paper);
    drawBackgrounds(ctx, scene, range, geom, paper);
    drawGlyphs(ctx, scene, range, geom);
  }
  // Over the art, so it can be traced from wherever the art is; under
  // the grid, so the cells it is being traced into still show.
  if (scene.reference) drawReference(ctx, scene.reference, geom);
  if (range.x1 >= range.x0 && range.y1 >= range.y0 && scene.showGrid) {
    drawGridLines(ctx, scene, range, geom);
  }

  // Over the art and the grid, so a hidden cell is marked whatever is in
  // it; under the ants, so a selection still reads on top.
  if (range.x1 >= range.x0 && range.y1 >= range.y0 && scene.maskWash) {
    drawMaskWash(ctx, scene.maskWash, scene.grid.width, range, geom);
  }
  if (scene.guides) drawGuides(ctx, scene.guides, geom);
  if (scene.selection) drawSelection(ctx, scene, geom);
  if (scene.cursor && scene.cursorVisible !== false) drawCursor(ctx, scene, geom);
  ctx.restore();
}

/**
 * The reference image, at its place on the plate and its opacity.
 *
 * Not snapped to the device grid the way the cells are: a picture has no
 * seams to show between one fill and the next, and snapping its edges
 * would make it creep a pixel at a time as it was dragged.
 */
function drawReference(ctx: Canvas2D, ref: SceneReference, geom: CellGeometry): void {
  ctx.save();
  ctx.globalAlpha = ref.opacity;
  ctx.drawImage(
    ref.image,
    geom.offsetX + ref.rect.x * geom.width,
    geom.offsetY + ref.rect.y * geom.height,
    ref.rect.width * geom.width,
    ref.rect.height * geom.height,
  );
  ctx.restore();
}

/**
 * Pixel edges of a span of cells, snapped to whole device pixels.
 *
 * Cell sizes are fractional, so filling `x * cw` to `(x + 1) * cw` leaves
 * an antialiased sliver between neighbours -- visible as pale seams once
 * the canvas background is anything but the colour behind it. Rounding
 * both edges makes adjacent spans share one boundary, so they meet
 * exactly with nothing showing through.
 *
 * Rounded to the *device* grid rather than to whole units of the
 * coordinate system: on a display whose ratio is not an integer -- a
 * 150% Windows laptop, or anything the browser's own zoom has been
 * applied to -- a whole CSS pixel still lands halfway through a real one,
 * and halfway through a real one is exactly where the seam appears.
 *
 * `from` and `to` are in cells and may be fractional, since the block
 * elements fill a part of a cell as readily as the whole of it.
 *
 * Where the app draws the shades, the pixels are counted from the plate's
 * corner, which itself sits on a device pixel, so that panning leaves
 * every cell the width it was and the shades' dots move with the art.
 * The cells are not put on the dots' grid: a cell is not a whole number
 * of dots wide, and a grid of cells that were would come out a dot wider
 * in some columns than in others, which reads as uneven spacing in a
 * tiled pattern. A shade's dot is cut by the cell edge instead.
 */
function snapSpan(
  offset: number,
  from: number,
  to: number,
  size: number,
  ratio: number,
  dot: number,
): [number, number] {
  if (dot === 0) {
    const snap = (value: number) => Math.round(value * ratio) / ratio;
    const start = snap(offset + from * size);
    return [start, snap(offset + to * size) - start];
  }
  const start = pixelEdge(offset, from, size, ratio);
  return [start, pixelEdge(offset, to, size, ratio) - start];
}

/** The plate's corner along one axis, in device pixels. */
function pixelOrigin(offset: number, ratio: number): number {
  return Math.round(offset * ratio);
}

/** How many whole device pixels from the plate's corner a position in cells is. */
function pixelsTo(cells: number, size: number, ratio: number): number {
  return Math.round(cells * size * ratio);
}

function pixelEdge(offset: number, cells: number, size: number, ratio: number): number {
  return (pixelOrigin(offset, ratio) + pixelsTo(cells, size, ratio)) / ratio;
}

/** The snapped left edge and width of a span of columns. */
export function snapX(geom: CellGeometry, from: number, to: number): [number, number] {
  return snapSpan(geom.offsetX, from, to, geom.width, geom.ratio, geom.dot);
}

/** The snapped top edge and height of a span of rows. */
export function snapY(geom: CellGeometry, from: number, to: number): [number, number] {
  return snapSpan(geom.offsetY, from, to, geom.height, geom.ratio, geom.dot);
}

/**
 * Where a hairline along a cell edge goes: the middle of a pixel, at the
 * edge the fills are snapped to.
 */
export function hairlineX(geom: CellGeometry, x: number): number {
  return Math.round(geom.dot === 0 ? geom.offsetX + x * geom.width : snapX(geom, x, x)[0]) + 0.5;
}

export function hairlineY(geom: CellGeometry, y: number): number {
  return Math.round(geom.dot === 0 ? geom.offsetY + y * geom.height : snapY(geom, y, y)[0]) + 0.5;
}

/**
 * The edges of a part of a span of cells, the part given as fractions of
 * the span, a whole number of dots from the cell's edges.
 *
 * A part is measured from the edge of the cell it touches, so that it is
 * the same number of dots thick in every cell: an eighth rounded where it
 * falls would be two dots in one row and three in the next. The middle is
 * the exception. Two halves have to meet, so it is always counted from
 * the near edge, whichever half is asking. Any part is at least a dot.
 *
 * A part that touches neither edge, the middle row of a sextant, has its
 * edges counted from whichever cell edge each is nearer, as `partLine`
 * counts them, so it meets the parts above and below it on their dot.
 * Counted from two edges, a thin one could come out no width at all, as
 * the eighth just past the middle did at most zooms; so it is never
 * thinner than it would be measured on its own, and where that means it
 * overlaps a neighbour, it overlaps.
 */
function partSpan(
  offset: number,
  cell: number,
  cells: number,
  from: number,
  to: number,
  size: number,
  ratio: number,
  dot: number,
): [number, number] {
  const near = pixelsTo(cell, size, ratio);
  const far = pixelsTo(cell + cells, size, ratio);
  const across = (cells * size * ratio) / dot;
  const thick = (part: number) => Math.max(1, Math.round(part * across)) * dot;
  const line = (at: number, fromNear: boolean): number => {
    if (at <= 0) return near;
    if (at >= 1) return far;
    const pixels = fromNear || at === 0.5 ? near + thick(at) : far - thick(1 - at);
    return Math.min(far, Math.max(near, pixels));
  };
  const inside = from > 0 && to < 1;
  let start = line(from, inside && from < 0.5);
  let end = line(to, !inside || to <= 0.5);
  if (inside && end - start < thick(to - from)) {
    end = Math.min(far, start + thick(to - from));
    start = Math.max(near, end - thick(to - from));
  }
  const origin = pixelOrigin(offset, ratio);
  return [(origin + start) / ratio, (end - start) / ratio];
}

/**
 * Fill a character the app draws itself (see `drawn.ts`): a block element
 * as the rectangles it stands for, a shade as its dots, a rule or a wedge
 * as its shape. Or report that the character has to be drawn by the font:
 * it is none of those, or this document leaves them to the font.
 *
 * Shared with the previews, so a block put down under the pointer is the
 * same shape as the one that lands.
 */
export function fillDrawnGlyph(
  ctx: Canvas2D,
  char: string,
  x: number,
  y: number,
  geom: CellGeometry,
): boolean {
  if (geom.dot === 0) return false;
  // Where ambiguous characters are wide, a block covers both its columns.
  const span = cellWidth(char);
  const tile = shadeTile(char);
  if (tile) {
    if (!fillShadeSprite(ctx, char, tile, x, y, span, geom)) {
      fillShade(ctx, tile, x, y, span, geom);
    }
    return true;
  }
  const rects = blockRects(char);
  if (!rects) return fillCellShapes(ctx, char, x, y, span, geom);
  const { ratio, dot } = geom;
  for (const [rx, ry, rw, rh] of rects) {
    const [left, width] = partSpan(geom.offsetX, x, span, rx, rx + rw, geom.width, ratio, dot);
    const [top, height] = partSpan(geom.offsetY, y, 1, ry, ry + rh, geom.height, ratio, dot);
    ctx.fillRect(left, top, width, height);
  }
  return true;
}

/**
 * Fill a box-drawing rule, a wedge or a braille pattern, measured in dots
 * from the cell's snapped corner, or report that the character is none of
 * those.
 *
 * The cell's edges are on device pixels rather than on dots, so its far
 * edges are not a whole number of dots away; what the shapes put there
 * still lands on the far edge exactly. A rectangle's edges are rounded to
 * whole pixels, so a part placed at a fraction of a dot stays sharp.
 */
function fillCellShapes(
  ctx: Canvas2D,
  char: string,
  x: number,
  y: number,
  span: number,
  geom: CellGeometry,
): boolean {
  const { ratio, dot } = geom;
  const left = pixelsTo(x, geom.width, ratio);
  const top = pixelsTo(y, geom.height, ratio);
  const across = (pixelsTo(x + span, geom.width, ratio) - left) / dot;
  const down = (pixelsTo(y + 1, geom.height, ratio) - top) / dot;
  const width = (span * geom.width * ratio) / dot;
  const height = (geom.height * ratio) / dot;
  const shapes = cellShapes(char, {
    across,
    down,
    width,
    height,
    x: (at) => partLine(at, across, width),
    y: (at) => partLine(at, down, height),
  });
  if (!shapes) return false;
  const originX = pixelOrigin(geom.offsetX, ratio) + left;
  const originY = pixelOrigin(geom.offsetY, ratio) + top;
  const px = (dots: number) => (originX + dots * dot) / ratio;
  const py = (dots: number) => (originY + dots * dot) / ratio;
  const snap = (dots: number) => Math.round(dots * dot);
  for (const shape of shapes) {
    if ("rect" in shape) {
      const [rx, ry, rw, rh] = shape.rect;
      const x0 = snap(rx);
      const y0 = snap(ry);
      ctx.fillRect(
        (originX + x0) / ratio,
        (originY + y0) / ratio,
        (snap(rx + rw) - x0) / ratio,
        (snap(ry + rh) - y0) / ratio,
      );
      continue;
    }
    ctx.beginPath();
    for (const ring of shape.rings) {
      ring.forEach(([rx, ry], i) => {
        if (i === 0) ctx.moveTo(px(rx), py(ry));
        else ctx.lineTo(px(rx), py(ry));
      });
      ctx.closePath();
    }
    ctx.fill("evenodd");
  }
  return true;
}

/**
 * Fill the dots of a shade that fall in a cell, in the current fill.
 *
 * The dots are the document's, numbered from the plate's corner, and the
 * cell has the parts of them between its snapped edges, so the pattern
 * runs on unbroken into the next cell whatever shade that holds: a dot
 * the edge cuts is finished by the cell beside it. Lit dots that touch
 * along a row go down as one rectangle. The unlit ones are left as they
 * are, which is the cell's background showing through.
 */
function fillShade(
  ctx: Canvas2D,
  tile: ShadeTile,
  x: number,
  y: number,
  span: number,
  geom: CellGeometry,
): void {
  const { ratio, dot } = geom;
  const originX = pixelOrigin(geom.offsetX, ratio);
  const originY = pixelOrigin(geom.offsetY, ratio);
  const left = pixelsTo(x, geom.width, ratio);
  const right = pixelsTo(x + span, geom.width, ratio);
  const top = pixelsTo(y, geom.height, ratio);
  const bottom = pixelsTo(y + 1, geom.height, ratio);
  for (let row = Math.floor(top / dot); row * dot < bottom; row++) {
    const lit = tile[row % 2]!;
    const y0 = Math.max(top, row * dot);
    const y1 = Math.min(bottom, (row + 1) * dot);
    let column = Math.floor(left / dot);
    while (column * dot < right) {
      if (!lit[column % 4]) {
        column++;
        continue;
      }
      const start = column;
      while (column * dot < right && lit[column % 4]) column++;
      const x0 = Math.max(left, start * dot);
      const x1 = Math.min(right, column * dot);
      ctx.fillRect(
        (originX + x0) / ratio,
        (originY + y0) / ratio,
        (x1 - x0) / ratio,
        (y1 - y0) / ratio,
      );
    }
  }
}

/**
 * A shade's dots drawn once into a small picture, one per shade, colour
 * and dot size. A plate holds a handful of each; the cap is for a session
 * that has zoomed through many sizes.
 */
const shadeSprites = new Map<string, CanvasImageSource>();
const SHADE_SPRITES_KEPT = 512;

/**
 * Fill a shade's cell by copying its dots from a picture of the pattern,
 * or report that there is nowhere to make one: under a test's recording
 * context, which gets the dots one by one from `fillShade`. The two draw
 * the same pixels. This one is here because a screen of shades is a few
 * hundred thousand dots, and filled one at a time they take twenty times
 * as long as the same screen of text.
 *
 * The picture is in device pixels, a little larger than a cell, and the
 * part copied starts where the cell does in the pattern's repeat, so the
 * dots are the document's. Copied one pixel to one, it stays sharp.
 */
function fillShadeSprite(
  ctx: Canvas2D,
  char: string,
  tile: ShadeTile,
  x: number,
  y: number,
  span: number,
  geom: CellGeometry,
): boolean {
  const color = ctx.fillStyle;
  if (typeof color !== "string") return false;
  const { ratio, dot } = geom;
  const left = pixelsTo(x, geom.width, ratio);
  const top = pixelsTo(y, geom.height, ratio);
  const width = pixelsTo(x + span, geom.width, ratio) - left;
  const height = pixelsTo(y + 1, geom.height, ratio) - top;
  if (width <= 0 || height <= 0) return true;
  // Room for a cell that starts anywhere in the repeat, in whole repeats.
  const columns = Math.ceil(width / (4 * dot) + 1) * 4;
  const rows = Math.ceil(height / (2 * dot) + 1) * 2;

  const key = `${char}|${color}|${dot}|${columns}|${rows}`;
  let sprite = shadeSprites.get(key);
  if (!sprite) {
    const made = shadeSprite(tile, dot, columns, rows, color);
    if (!made) return false;
    if (shadeSprites.size >= SHADE_SPRITES_KEPT) shadeSprites.clear();
    shadeSprites.set(key, made);
    sprite = made;
  }
  // The nine-argument form, which the recording contexts have no use for.
  (ctx as unknown as CanvasDrawImage).drawImage(
    sprite,
    left % (4 * dot),
    top % (2 * dot),
    width,
    height,
    (pixelOrigin(geom.offsetX, ratio) + left) / ratio,
    (pixelOrigin(geom.offsetY, ratio) + top) / ratio,
    width / ratio,
    height / ratio,
  );
  return true;
}

/** A shade's pattern, that many dots across and down, drawn in a colour. */
function shadeSprite(
  tile: ShadeTile,
  dot: number,
  columns: number,
  rows: number,
  color: string,
): CanvasImageSource | null {
  const width = columns * dot;
  const height = rows * dot;
  const canvas =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(width, height)
      : typeof document !== "undefined"
        ? Object.assign(document.createElement("canvas"), { width, height })
        : null;
  const ctx = canvas?.getContext("2d") as CanvasRenderingContext2D | null | undefined;
  if (!canvas || !ctx) return null;
  ctx.fillStyle = color;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (tile[row % 2]![column % 4]) ctx.fillRect(column * dot, row * dot, dot, dot);
    }
  }
  return canvas;
}

/**
 * Every colour the art is drawn in comes through here or paperColor, which
 * is where the grayscale view turns it grey: the paper, the checker, the
 * backgrounds, the glyphs and their decorations, and nothing drawn after.
 */
function colorOf(color: ColorRef, scene: RenderScene, role: "fg" | "bg"): string {
  const hex = resolveColor(color, scene.theme, role, scene.defaultColors);
  return scene.grayscale ? grayOf(hex) : hex;
}

/** What the Background's paper is painted in, whether or not it is painted. */
export function paperColor(
  scene: Pick<RenderScene, "theme" | "defaultColors" | "grayscale">,
): string {
  const hex = defaultHex(scene.theme, "bg", scene.defaultColors);
  return scene.grayscale ? grayOf(hex) : hex;
}

/** A character a font may draw in colours of its own, which no fill colour reaches. */
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;

/**
 * Draw a glyph, grey where the grayscale view is on.
 *
 * A colour emoji is a picture, not a shape filled with fillStyle, so a
 * grey fill leaves it in colour. Those few are drawn through the canvas's
 * own grayscale filter. Only those: a filter costs something on every
 * draw it is set for, and a plate is thousands of glyphs.
 */
export function fillGlyph(
  ctx: Canvas2D,
  char: string,
  x: number,
  y: number,
  grayscale: boolean | undefined,
): void {
  if (!grayscale || !PICTOGRAPHIC.test(char)) {
    ctx.fillText(char, x, y);
    return;
  }
  ctx.filter = "grayscale(1)";
  ctx.fillText(char, x, y);
  ctx.filter = "none";
}

/**
 * Whether a cell is drawn with its colours exchanged.
 *
 * Only a grapheme, or the right half of one, can be: an attribute on an empty
 * cell means nothing.
 */
export function isReversed(cell: Cell): boolean {
  return (attrsOf(cell) & ATTR_REVERSE) !== 0 && cell.char !== EMPTY;
}

/**
 * What a cell's glyph is drawn in: its foreground, or under reverse its
 * background, which is the paper's colour when it has none of its own --
 * the glyph is cut out of the ink to show what would have been behind it.
 */
function glyphColor(cell: Cell, scene: RenderScene): string {
  return isReversed(cell) ? colorOf(cell.bg, scene, "bg") : colorOf(cell.fg, scene, "fg");
}

/**
 * The background a run is painted in, or null for a run that is left as
 * it is: a transparent cell, which has nothing to paint, or a cell the
 * colour of the paper when the paper is already down under it. A
 * reversed cell is painted in its foreground, which always has a colour.
 */
function runFill(cell: Cell, scene: RenderScene, paper: string): string | null {
  const reversed = isReversed(cell);
  if (!reversed && cell.bg === COLOR_INHERIT) return null;
  const color = reversed ? colorOf(cell.fg, scene, "fg") : colorOf(cell.bg, scene, "bg");
  if (scene.paper && color === paper) return null;
  return color;
}

/** Paint backgrounds as horizontal runs so large flat areas stay cheap. */
function drawBackgrounds(
  ctx: Canvas2D,
  scene: RenderScene,
  range: { x0: number; y0: number; x1: number; y1: number },
  geom: CellGeometry,
  paper: string,
): void {
  for (let y = range.y0; y <= range.y1; y++) {
    let runStart = range.x0;
    let runColor = runFill(sceneCell(scene, range.x0, y), scene, paper);

    const flush = (endExclusive: number) => {
      if (endExclusive <= runStart) return;
      if (runColor === null) return;
      const [left, width] = snapX(geom, runStart, endExclusive);
      const [top, height] = snapY(geom, y, y + 1);
      ctx.fillStyle = runColor;
      ctx.fillRect(left, top, width, height);
    };

    for (let x = range.x0 + 1; x <= range.x1; x++) {
      const color = runFill(sceneCell(scene, x, y), scene, paper);
      if (color === runColor) continue;
      flush(x);
      runStart = x;
      runColor = color;
    }
    flush(range.x1 + 1);
  }
}

/** A cell as the scene draws it: the overlay's where it has one, else the grid's. */
function sceneCell(scene: RenderScene, x: number, y: number): Cell {
  return scene.overlay?.get(y * scene.grid.width + x) ?? getCell(scene.grid, x, y);
}

/**
 * The checker that stands in for the paper when the Background is hidden.
 *
 * Two tones of the paper in squares measured in cells, so the pattern is a
 * fact about cells rather than a texture laid over them: it cannot crawl
 * under a zoom, and its edges land on the same boundaries the grid lines
 * do. Drawn under the backgrounds and the glyphs, so a glyph with no
 * background reads as ink on checker and a background with no glyph reads
 * as a flat cell -- one mark covers both kinds of transparency.
 */
function drawChecker(
  ctx: Canvas2D,
  range: { x0: number; y0: number; x1: number; y1: number },
  geom: CellGeometry,
  paper: string,
): void {
  const [left, width] = snapX(geom, range.x0, range.x1 + 1);
  const [top, height] = snapY(geom, range.y0, range.y1 + 1);
  ctx.fillStyle = paper;
  ctx.fillRect(left, top, width, height);

  ctx.fillStyle = checkerTone(paper);
  fillCheckerSquares(ctx, range.x0, range.y0, range.x1 + 1, range.y1 + 1, geom);
}

/**
 * The smallest a checker square may be on screen, in the context's units,
 * before it is drawn at the coarser of its two sizes. Any finer and the
 * squares are a pixel or two across, uneven from snapping, and shimmer.
 */
const CHECKER_MIN_SQUARE = 14;

/**
 * The size of one checker square, in cells.
 *
 * Square on screen rather than in cells: a row's height across, as many
 * columns as that takes -- two, for the usual tall cell. Half a row when
 * that is big enough to see, a whole row when it is not. Both are whole
 * halves of a cell, so every edge is a cell edge or a cell's middle.
 */
export function checkerSquare(geom: CellGeometry): { columns: number; rows: number } {
  const aspect = Math.max(1, Math.round(geom.height / geom.width));
  const rows = geom.height / 2 >= CHECKER_MIN_SQUARE ? 0.5 : 1;
  return { columns: rows * aspect, rows };
}

/**
 * The darker squares of the checker over a span of cells, cut to that
 * span. The squares are counted from the plate's corner rather than the
 * span's, so a span drawn on its own lines up with the rest. The fill
 * style is the caller's.
 */
function fillCheckerSquares(
  ctx: Canvas2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  geom: CellGeometry,
): void {
  const { columns, rows } = checkerSquare(geom);
  for (let b = Math.floor(y0 / rows); b * rows < y1; b++) {
    const [top, height] = snapY(geom, Math.max(y0, b * rows), Math.min(y1, (b + 1) * rows));
    for (let a = Math.floor(x0 / columns); a * columns < x1; a++) {
      if ((a + b) % 2 === 0) continue;
      const [left, width] = snapX(geom, Math.max(x0, a * columns), Math.min(x1, (a + 1) * columns));
      ctx.fillRect(left, top, width, height);
    }
  }
}

/**
 * One cell of checker, both tones, as the scene draws it where the paper
 * is hidden. For a preview repainting a cell whose background is going to
 * stay transparent: what the composite will leave there is the checker,
 * so that is what the preview has to show.
 */
export function fillCheckerCell(
  ctx: Canvas2D,
  x: number,
  y: number,
  geom: CellGeometry,
  paper: string,
): void {
  const [left, width] = snapX(geom, x, x + 1);
  const [top, height] = snapY(geom, y, y + 1);
  ctx.fillStyle = paper;
  ctx.fillRect(left, top, width, height);
  ctx.fillStyle = checkerTone(paper);
  fillCheckerSquares(ctx, x, y, x + 1, y + 1, geom);
}

/**
 * Draw one glyph per cell, centred in its footprint.
 * A double-width grapheme is centred across both of its columns.
 *
 * Except for the block elements and the shades where the document has the
 * app draw them, which are filled as shapes rather than set as text; see
 * `blocks.ts` for why.
 *
 * On the dark half of the blink a blinking cell draws nothing here: its
 * glyph goes, and its underline and strike with it, since they are part
 * of the glyph. Its background stays, the way a terminal's does.
 */
function drawGlyphs(
  ctx: Canvas2D,
  scene: RenderScene,
  range: { x0: number; y0: number; x1: number; y1: number },
  geom: CellGeometry,
): void {
  const { metrics, viewport } = scene;

  const font = scaledFont(metrics.fontString, viewport.zoom);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  let activeColor = "";
  // Assigning a font has it parsed again, so it is only done when the
  // weight or the slant actually changes, the way the colour is.
  let activeFace = ATTR_NONE;
  // Start one column left so a wide glyph anchored just off-screen still draws.
  const from = Math.max(0, range.x0 - 1);

  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = from; x <= range.x1; x++) {
      const cell = sceneCell(scene, x, y);
      if (cell.char === EMPTY || cell.char === WIDE_CONT) continue;
      const style = attrsOf(cell);
      if (scene.blinkLit === false && style & ATTR_BLINK) continue;

      const color = glyphColor(cell, scene);
      if (color !== activeColor) {
        ctx.fillStyle = color;
        activeColor = color;
      }

      // A block is a filled shape, not a letter: no other style changes it.
      if (fillDrawnGlyph(ctx, cell.char, x, y, geom)) continue;

      const face = style & FACE_BITS;
      if (face !== activeFace) {
        ctx.font = styledFont(font, face);
        activeFace = face;
      }

      const span = cellWidth(cell.char);
      const [gx, gy] = glyphOrigin(geom, metrics, viewport.zoom, x, y, span);
      fillGlyph(ctx, cell.char, gx, gy, scene.grayscale);
      fillDecorations(ctx, style, x, y, span, geom, metrics, viewport.zoom);
    }
  }
}

/** The styles that are a different face of the font, rather than a line drawn. */
const FACE_BITS = ATTR_BOLD | ATTR_ITALIC;

/**
 * A font string set bold, italic or both.
 *
 * Prefixed to a string already scaled for the zoom, never before: the
 * scaling finds the size at the head of the string. Where the family has
 * no bold or italic face of its own, the browser makes one up.
 */
export function styledFont(font: string, style: CellAttrs): string {
  const italic = style & ATTR_ITALIC ? "italic " : "";
  const bold = style & ATTR_BOLD ? "bold " : "";
  return `${italic}${bold}${font}`;
}

/** An underline's drop below the baseline, and a strike's rise above it, in ems. */
const UNDERLINE_DROP = 0.12;
const STRIKE_RISE = 0.28;

/** A line's weight in ems: a fourteenth, which is what text faces use. */
const DECORATION_WEIGHT = 1 / 14;

/**
 * Draw a cell's underline and strikethrough in the current fill.
 *
 * The canvas has no text decoration, so both are rules filled under or
 * through the glyph. Their ends are snapped the way the backgrounds are,
 * so a run of underlined cells joins into one line without seams, and a
 * wide glyph's line spans both of its columns. Each is at least one
 * device pixel, and kept inside its own cell: at a short line height an
 * underline would otherwise land on the row below.
 */
/**
 * Where a glyph is set: the middle of the columns it covers and its
 * baseline, both taken from the cell's edges as they are snapped.
 *
 * Where the app draws the shades, the edges are counted from the plate's
 * corner, which moves them by up to a pixel. When they went to the dot
 * grid, at a high zoom that was several pixels. Everything
 * that fills a cell moves with them, and so does the grid; a glyph set
 * from the cell's exact edges stayed put, and stood several pixels off the
 * cell drawn round it. Moved by the same amount as the cell's middle, the
 * glyph stays centred in it, and its baseline as far from the row's middle
 * as before.
 */
export function glyphOrigin(
  geom: CellGeometry,
  metrics: CellMetrics,
  zoom: number,
  x: number,
  y: number,
  span: number,
): [number, number] {
  const [left, width] = snapX(geom, x, x + span);
  const [top, height] = snapY(geom, y, y + 1);
  return [left + width / 2, top + (height - geom.height) / 2 + metrics.baseline * zoom];
}

export function fillDecorations(
  ctx: Canvas2D,
  style: CellAttrs,
  x: number,
  y: number,
  span: number,
  geom: CellGeometry,
  metrics: CellMetrics,
  zoom: number,
): void {
  if ((style & (ATTR_UNDERLINE | ATTR_STRIKE)) === 0) return;

  const snap = (value: number) => Math.round(value * geom.ratio) / geom.ratio;
  const em = metrics.fontSize * zoom;
  const weight = Math.max(1 / geom.ratio, snap(em * DECORATION_WEIGHT));
  const [top, height] = snapY(geom, y, y + 1);
  const [left, width] = snapX(geom, x, x + span);
  const [, baseline] = glyphOrigin(geom, metrics, zoom, x, y, span);

  const rule = (at: number) => {
    const clamped = Math.min(Math.max(at, top), top + height - weight);
    ctx.fillRect(left, snap(clamped), width, weight);
  };
  if (style & ATTR_UNDERLINE) rule(baseline + em * UNDERLINE_DROP);
  if (style & ATTR_STRIKE) rule(baseline - em * STRIKE_RISE - weight / 2);
}

/** Scale the px size inside a font string without reparsing the family. */
export function scaledFont(font: string, zoom: number): string {
  if (zoom === 1) return font;
  return font.replace(/^(\d+(?:\.\d+)?)px/, (_, size: string) => `${Number(size) * zoom}px`);
}

/** Wash the cells a mask hides, a run of them at a time. */
function drawMaskWash(
  ctx: Canvas2D,
  mask: Uint8Array,
  width: number,
  range: { x0: number; y0: number; x1: number; y1: number },
  geom: CellGeometry,
): void {
  ctx.fillStyle = CHROME.maskWash;
  for (let y = range.y0; y <= range.y1; y++) {
    const [top, height] = snapY(geom, y, y + 1);
    let x = range.x0;
    while (x <= range.x1) {
      if (mask[y * width + x] !== 0) {
        x++;
        continue;
      }
      const start = x;
      while (x <= range.x1 && mask[y * width + x] === 0) x++;
      const [left, runWidth] = snapX(geom, start, x);
      ctx.fillRect(left, top, runWidth, height);
    }
  }
}

function drawGridLines(
  ctx: Canvas2D,
  scene: RenderScene,
  range: { x0: number; y0: number; x1: number; y1: number },
  geom: CellGeometry,
): void {
  const { grid } = scene;
  ctx.strokeStyle = CHROME.gridLine;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.beginPath();

  const top = geom.offsetY;
  const bottom = geom.offsetY + grid.height * geom.height;
  for (let x = range.x0; x <= range.x1 + 1; x++) {
    const px = hairlineX(geom, x);
    ctx.moveTo(px, top);
    ctx.lineTo(px, bottom);
  }

  const left = geom.offsetX;
  const right = geom.offsetX + grid.width * geom.width;
  for (let y = range.y0; y <= range.y1 + 1; y++) {
    const py = hairlineY(geom, y);
    ctx.moveTo(left, py);
    ctx.lineTo(right, py);
  }
  ctx.stroke();
}

/**
 * The line round the canvas and the shadow it casts, under everything
 * else on it.
 *
 * The line marks the edge, Aseprite's sprite border: about a CSS pixel,
 * touching the plate, in a grey set off from the backdrop. The shadow
 * alone, Photoshop's default, was lost on the dark backdrop, where a
 * paper near its grey has no edge at all, and darkened the backdrop
 * beside the edge cells, so black ones ran into it. It stays, outside
 * the line, for the lift it gives on the light backdrop. The sheet
 * painted to cast it is covered again by the paper or the checker. The
 * blur is in device pixels, which the context's scale does not reach.
 *
 * Drawn round the crop area while one is being framed, since that is the
 * canvas there is about to be: round the plate, it ringed what was being
 * cut away and fell into the room being added.
 */
function drawCanvasEdge(
  ctx: Canvas2D,
  scene: RenderScene,
  backdrop: string,
  geom: CellGeometry,
  paper: string,
): void {
  const sheet = scene.sheet ?? { x: 0, y: 0, width: scene.grid.width, height: scene.grid.height };
  const [x, w] = snapX(geom, sheet.x, sheet.x + sheet.width);
  const [y, h] = snapY(geom, sheet.y, sheet.y + sheet.height);
  drawSheetEdge(ctx, { x, y, width: w, height: h }, backdrop, paper, geom.ratio, geom.ratio);
}

/**
 * The canvas's edge line and shadow round `sheet`, in the context's
 * units, filled with `paper` for the shadow to be cast by. `unit` is
 * device pixels to one of those units, and `ratio` the display's: the
 * canvas draws in CSS pixels, the preview window's picture in device
 * pixels, and the line and shadow come out the same size in both.
 */
export function drawSheetEdge(
  ctx: Canvas2D,
  sheet: Rect,
  backdrop: string,
  paper: string,
  ratio: number,
  unit: number,
): void {
  const { x, y, width: w, height: h } = sheet;
  ctx.save();
  ctx.shadowColor = CHROME.canvasShadow;
  ctx.shadowBlur = 10 * ratio;
  ctx.shadowOffsetY = 2 * ratio;
  ctx.fillStyle = paper;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  const line = dotPitch(ratio) / unit;
  ctx.fillStyle = canvasEdgeColor(backdrop);
  ctx.fillRect(x - line, y - line, w + 2 * line, line);
  ctx.fillRect(x - line, y + h, w + 2 * line, line);
  ctx.fillRect(x - line, y, line, h);
  ctx.fillRect(x + w, y, line, h);
}

/** The canvas's edge line on a backdrop: lighter on a dark one, darker on a light one. */
export function canvasEdgeColor(backdrop: string): string {
  const [r, g, b] = hexToRgb(grayOf(backdrop));
  return r + g + b < 3 * 118 ? CHROME.canvasEdgeOnDark : CHROME.canvasEdgeOnLight;
}

/**
 * The sheet a crop would leave, where it is not the plate: paper, or the
 * checker with the Background hidden, as the plate itself is drawn.
 */
function drawSheet(
  ctx: Canvas2D,
  scene: RenderScene,
  sheet: Rect,
  geom: CellGeometry,
  paper: string,
  viewWidth: number,
  viewHeight: number,
): void {
  if (scene.paper) {
    const [x, w] = snapX(geom, sheet.x, sheet.x + sheet.width);
    const [y, h] = snapY(geom, sheet.y, sheet.y + sheet.height);
    ctx.fillStyle = paper;
    ctx.fillRect(x, y, w, h);
    return;
  }
  if (!scene.checker) return;
  const range = visibleRange(scene, viewWidth, viewHeight, sheet);
  if (range.x1 >= range.x0 && range.y1 >= range.y0) drawChecker(ctx, range, geom, paper);
}

/**
 * Lines at each division of the area, across it and down it: one for
 * halves, two for thirds and so on. They fall where the division does,
 * not on the nearest cell edge: the point is to see where the third is,
 * and a cell either side of it can then be chosen by eye. On an odd
 * width the half falls through a cell's middle, which is the cell to
 * center on. They end on `reach`'s edges, which may be fractional.
 */
function drawGuides(
  ctx: Canvas2D,
  { area: rect, reach, divisions }: { area: Rect; reach: Rect; divisions: number },
  geom: CellGeometry,
): void {
  const left = Math.round(geom.offsetX + reach.x * geom.width) + 0.5;
  const top = Math.round(geom.offsetY + reach.y * geom.height) + 0.5;
  const right = Math.round(geom.offsetX + (reach.x + reach.width) * geom.width) + 0.5;
  const bottom = Math.round(geom.offsetY + (reach.y + reach.height) * geom.height) + 0.5;

  ctx.strokeStyle = CHROME.guide;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  for (let part = 1; part < divisions; part++) {
    const x =
      Math.round(geom.offsetX + (rect.x + (rect.width * part) / divisions) * geom.width) + 0.5;
    const y =
      Math.round(geom.offsetY + (rect.y + (rect.height * part) / divisions) * geom.height) + 0.5;
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * Outline the selection by stroking only the edges where a selected cell
 * meets an unselected one, so a lasso reads as its actual shape.
 */
/**
 * Outline the selection with marching ants.
 *
 * Only the boundary is drawn -- no tint over the cells -- so the artwork's
 * own colours read true inside a selection. The outline goes down twice,
 * white then black on an offset dash, which is what makes it legible over
 * light and dark art alike and what makes it appear to crawl as the phase
 * advances.
 */
const ANT_DASH = 4;

/**
 * The outline of each selection, worked out once. The ants redraw the
 * scene fifteen times a second, and tracing a whole-plate selection walks
 * every cell; a selection is never changed in place, so the trace holds.
 */
const outlines = new WeakMap<Selection, number[][]>();

/**
 * The selection's outline as closed loops of lattice points, numbered
 * row-major across a lattice one wider than the selection. Only the points
 * where a loop turns are kept, besides the one it starts from.
 */
function selectionOutline(selection: Selection): number[][] {
  const cached = outlines.get(selection);
  if (cached) return cached;
  const { bounds } = selection;

  const isSet = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= selection.width || y >= selection.height) return false;
    return selection.mask[y * selection.width + x] !== 0;
  };

  // Every exposed cell edge, directed so the selection is on its right:
  // clockwise round the outside of a region and anticlockwise round a hole.
  // Keyed by the lattice point it starts from, so the edges chain into
  // loops. A point where two selected cells touch only at a corner has two
  // edges leaving it; either serves, since every loop still closes.
  const stride = selection.width + 1;
  const outgoing = new Map<number, number[]>();
  const addEdge = (x0: number, y0: number, x1: number, y1: number): void => {
    const from = y0 * stride + x0;
    const list = outgoing.get(from);
    if (list) list.push(y1 * stride + x1);
    else outgoing.set(from, [y1 * stride + x1]);
  };
  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      if (!isSet(x, y)) continue;
      if (!isSet(x, y - 1)) addEdge(x, y, x + 1, y);
      if (!isSet(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      if (!isSet(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      if (!isSet(x - 1, y)) addEdge(x, y + 1, x, y);
    }
  }

  // Every point has as many edges in as out, so a walk from any edge can
  // only stop where it started.
  const loops: number[][] = [];
  for (const [start, ends] of outgoing) {
    while (ends.length > 0) {
      const loop = [start];
      let from = start;
      let to = ends.pop()!;
      while (to !== start) {
        const after = outgoing.get(to)!.pop()!;
        if (to - from !== after - to) loop.push(to);
        from = to;
        to = after;
      }
      loops.push(loop);
    }
  }
  outlines.set(selection, loops);
  return loops;
}

function drawSelection(ctx: Canvas2D, scene: RenderScene, geom: CellGeometry): void {
  const selection = scene.selection!;
  const stride = selection.width + 1;
  const at = scene.selectionAt ?? { x: 0, y: 0 };
  const px = (point: number): number => hairlineX(geom, at.x + (point % stride));
  const py = (point: number): number => hairlineY(geom, at.y + Math.floor(point / stride));

  // Each loop is one subpath, so the dashes run on unbroken round it. Drawn
  // edge by edge, the pattern started over at every cell, and the seams
  // flickered as the ants crawled.
  ctx.strokeStyle = CHROME.selection;
  ctx.beginPath();
  for (const loop of selectionOutline(selection)) {
    ctx.moveTo(px(loop[0]!), py(loop[0]!));
    for (let i = 1; i < loop.length; i++) ctx.lineTo(px(loop[i]!), py(loop[i]!));
    ctx.closePath();
  }

  ctx.lineWidth = 1;

  // The pale underlay fills the gaps the dashes leave.
  ctx.strokeStyle = CHROME.selectionAlt;
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.stroke();

  ctx.strokeStyle = CHROME.selection;
  ctx.setLineDash([ANT_DASH, ANT_DASH]);
  // Negative, so a rising phase walks the dashes forward.
  ctx.lineDashOffset = scene.antPhase ? -scene.antPhase : 0;
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

/**
 * The text cursor: an underline along the foot of the cell, a dotted
 * outline round it, or the whole cell lit with its glyph knocked out of it
 * (a block element's ink lit too, in its own contrasting colour).
 *
 * Drawn in a colour taken from the cell's background, so it reads on any
 * art: a fixed blue was lost on blue, and a plain inverse on middle grey.
 * Both looks cover a wide grapheme's two columns, since the cell is what
 * typing will replace.
 */
function drawCursor(ctx: Canvas2D, scene: RenderScene, geom: CellGeometry): void {
  const { x, y } = scene.cursor!;
  const cell = getCell(scene.grid, x, y);
  const drawn = cell.char !== EMPTY && cell.char !== WIDE_CONT;
  const span = drawn ? cellWidth(cell.char) : 1;
  // What fills the cell as it is drawn, which under reverse is its ink.
  const background = isReversed(cell)
    ? colorOf(cell.fg, scene, "fg")
    : cell.bg === COLOR_INHERIT
      ? paperColor(scene)
      : colorOf(cell.bg, scene, "bg");

  const [left, width] = snapX(geom, x, x + span);
  const [top, height] = snapY(geom, y, y + 1);
  ctx.fillStyle = cursorColor(background);

  // Along the pixels just inside the cell's edges, as the tool cursor is.
  if (scene.cursorStyle === "outline") {
    const dots = new Set<string>();
    dotsInside(dots, { left, top, width, height }, geom.ratio);
    fillDots(ctx, dots, geom.ratio);
    return;
  }

  if (scene.cursorStyle !== "block") {
    const weight = Math.max(1, Math.round(height * CURSOR_UNDERLINE * geom.ratio)) / geom.ratio;
    ctx.fillRect(left, top + height - weight, width, weight);
    return;
  }

  ctx.fillRect(left, top, width, height);
  if (!drawn) return;
  // A block or shade is part of the cell's area, so its ink is lit in
  // the cursor's colour for that ink, as the paper is for the paper.
  // Knocked out in the background's colour, the top of a `▀` would go
  // dark and the cursor read as a half-height block.
  ctx.fillStyle = cursorColor(glyphColor(cell, scene));
  if (fillDrawnGlyph(ctx, cell.char, x, y, geom)) return;
  // Any other glyph in the background's colour, which the cursor's is as
  // far from as it can be.
  ctx.fillStyle = background;
  const { metrics, viewport } = scene;
  const style = attrsOf(cell);
  ctx.font = styledFont(scaledFont(metrics.fontString, viewport.zoom), style & FACE_BITS);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(cell.char, ...glyphOrigin(geom, metrics, viewport.zoom, x, y, span));
  fillDecorations(ctx, style, x, y, span, geom, metrics, viewport.zoom);
}
