/**
 * The preview window's picture.
 *
 * The plate as PNG export draws it -- no grid, no guides, no splines, no
 * reference image, no selection -- then scaled down to the window. It is
 * drawn at its real size first and shrunk afterwards, rather than drawn
 * small, so that what the window shows is the exported picture made
 * smaller: a glyph drawn at four pixels is the font's idea of a tiny
 * glyph, which is not what a thumbnail of the file would look like.
 *
 * The one difference from an export is the checker. With the Background
 * hidden a PNG is transparent there, and the window shows that the way
 * the canvas does.
 *
 * The preview window zooms and pans on its own, so the picture can be
 * drawn as part of the plate, larger than its own size, with a backdrop
 * round it, and the plate's edge line and shadow on that, as the canvas
 * has them. Without a view it fills the target, as the Theme Editor's
 * sample does.
 */

import type { Cell, Grid } from "@/core/grid";
import type { Plate } from "@/core/plate";
import { plateTheme } from "@/core/plate";
import type { CellMetrics, Viewport } from "@/render/metrics";
import { type Canvas2D, drawSheetEdge, paperColor, renderScene } from "@/render/renderer";

/**
 * The longest side the full-size picture is drawn at, in device pixels.
 * Past this a large plate is drawn smaller to begin with, which is still
 * many times the size of any window it is going into.
 */
const MAX_SOURCE_SIDE = 4096;

export interface ThumbnailInput {
  plate: Plate;
  /** The flattened plate, as the scene draws it. */
  grid: Grid;
  metrics: CellMetrics;
  /** The picture's size in the window, in CSS pixels. */
  width: number;
  height: number;
  /** Device pixels per CSS pixel. */
  pixelRatio: number;
  /** Smooth scaling, or nearest pixel. */
  smooth: boolean;
  /** The picture in greys, each as light as its colour. */
  grayscale?: boolean;
  /**
   * The picture mirrored, left to right and top to bottom, to see the
   * composition fresh. As an image: the glyphs read backwards or upside
   * down, which is what a painter's mirror does.
   */
  flipH?: boolean;
  flipV?: boolean;
  /** False on the dark half of the shared blink clock. Defaults to lit. */
  blinkLit?: boolean;
  /**
   * Anything that belongs in the picture but is not in the layers yet --
   * a block held by a move, the glyphs of a line still being dragged --
   * drawn in place of the grid's cells (see the scene's `overlay`).
   */
  overlay?: ReadonlyMap<number, Cell> | null;
  /**
   * The part of the plate shown, in CSS pixels, its zoom against the
   * plate at its own size. Left out, the whole plate fills the picture.
   */
  view?: Viewport | null;
  /** What shows round the plate where the view does not cover the picture. */
  backdrop?: string | null;
  /**
   * Draw from the full-size picture as it was last drawn, rather than
   * drawing it again: only the view has changed, or the plate is too big
   * to follow a stroke.
   */
  reuseSource?: boolean;
}

/**
 * The zoom the full-size picture is drawn at.
 *
 * Actual size on this display, unless the window is showing the plate
 * larger than that -- then that size, so it is never scaled up -- and
 * never so large that the picture runs past MAX_SOURCE_SIDE. Larger is
 * taken a doubling at a time, so a zoom in on the window draws the
 * picture again only once in a while rather than on every step.
 */
export function sourceZoom(
  plateWidth: number,
  plateHeight: number,
  width: number,
  pixelRatio: number,
): number {
  const across = Math.max(1, plateWidth);
  const scale = width / across;
  const zoom = pixelRatio * (scale > 1 ? 2 ** Math.ceil(Math.log2(scale)) : 1);
  return Math.min(zoom, MAX_SOURCE_SIDE / Math.max(across, plateHeight, 1));
}

/**
 * Draw the plate into a context sized for the window.
 *
 * `source` is a scratch canvas kept by the caller, so a redraw on every
 * stroke does not allocate a new full-size canvas each time.
 */
export function renderThumbnail(
  target: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  input: ThumbnailInput,
): void {
  const { plate, grid, metrics, pixelRatio } = input;
  const plateWidth = grid.width * metrics.cellWidth;
  const plateHeight = grid.height * metrics.cellHeight;
  const view = input.view ?? {
    zoom: input.width / Math.max(1, plateWidth),
    offsetX: 0,
    offsetY: 0,
  };

  if (!input.reuseSource || source.width <= 1) {
    const zoom = sourceZoom(plateWidth, plateHeight, plateWidth * view.zoom, pixelRatio);
    const sourceWidth = Math.max(1, Math.ceil(plateWidth * zoom));
    const sourceHeight = Math.max(1, Math.ceil(plateHeight * zoom));
    if (source.width !== sourceWidth) source.width = sourceWidth;
    if (source.height !== sourceHeight) source.height = sourceHeight;
    const ctx = source.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, sourceWidth, sourceHeight);

    renderScene(
      ctx as unknown as Canvas2D,
      {
        grid,
        theme: plateTheme(plate),
        defaultColors: plate.defaultColors,
        paper: plate.backgroundVisible,
        checker: true,
        metrics,
        viewport: { zoom, offsetX: 0, offsetY: 0 },
        selection: null,
        cursor: null,
        blinkLit: input.blinkLit ?? true,
        showGrid: false,
        showCanvasEdge: false,
        backdrop: null,
        grayscale: input.grayscale ?? false,
        overlay: input.overlay ?? null,
      },
      sourceWidth,
      sourceHeight,
    );
  }

  const width = target.canvas.width;
  const height = target.canvas.height;
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.clearRect(0, 0, width, height);
  if (input.backdrop) {
    target.fillStyle = input.backdrop;
    target.fillRect(0, 0, width, height);
  }
  target.imageSmoothingEnabled = input.smooth;
  if (input.smooth) target.imageSmoothingQuality = "high";
  const flipH = input.flipH ?? false;
  const flipV = input.flipV ?? false;
  if (flipH || flipV)
    target.setTransform(
      flipH ? -1 : 1,
      0,
      0,
      flipV ? -1 : 1,
      flipH ? width : 0,
      flipV ? height : 0,
    );
  if (input.view && input.backdrop) {
    // Whole device pixels, as the canvas snaps its edge; the plate is
    // drawn over the paper inside it.
    const x = Math.round(view.offsetX * pixelRatio);
    const y = Math.round(view.offsetY * pixelRatio);
    const theme = plateTheme(plate);
    drawSheetEdge(
      target as unknown as Canvas2D,
      {
        x,
        y,
        width: Math.round((view.offsetX + plateWidth * view.zoom) * pixelRatio) - x,
        height: Math.round((view.offsetY + plateHeight * view.zoom) * pixelRatio) - y,
      },
      input.backdrop,
      paperColor({
        theme,
        defaultColors: plate.defaultColors,
        grayscale: input.grayscale ?? false,
      }),
      pixelRatio,
      1,
    );
  }
  if (input.view)
    target.drawImage(
      source,
      view.offsetX * pixelRatio,
      view.offsetY * pixelRatio,
      plateWidth * view.zoom * pixelRatio,
      plateHeight * view.zoom * pixelRatio,
    );
  else target.drawImage(source, 0, 0, width, height);
  target.setTransform(1, 0, 0, 1, 0, 0);
}
