/**
 * Drawing characters, and sketches, into Character Lookup's templates.
 *
 * A character is drawn the way the canvas draws it in the default font --
 * centred across its one or two cells, on the same baseline -- so a mark
 * that sits low in the cell on the canvas sits low in its template. What
 * is measured from the drawing is in core/lookup; this is only the
 * drawing, on whatever canvas the caller has: an `OffscreenCanvas` in the
 * worker that builds the index, an ordinary one on the page for a sketch.
 */

import {
  alphaOf,
  CELL_ROWS,
  downsample,
  frameOf,
  type GlyphTemplate,
  GRID_SCALE,
  histogram,
  INK,
  inkBox,
  RENDER_HEIGHT,
  RENDER_WIDTH,
  SHAPE_SIDE,
  type ShapeQuery,
} from "@/core/lookup";
import { createGlyphProbe } from "@/render/glyphs";
import { cssFamily, DEFAULT_FAMILY } from "@/render/metrics";

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** A canvas and its context, from wherever the caller can get one. */
export interface Surface {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: Context2D;
}

export type MakeSurface = (width: number, height: number) => Surface | null;

/** Surfaces in a worker, or anywhere else `OffscreenCanvas` is. */
export const offscreenSurface: MakeSurface = (width, height) => {
  if (typeof OffscreenCanvas === "undefined") return null;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return ctx ? { canvas, ctx } : null;
};

/** Surfaces on the page. */
export const documentSurface: MakeSurface = (width, height) => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return ctx ? { canvas, ctx } : null;
};

/**
 * The font size the cell is drawn at. The default line height is 1.2, so
 * this makes the cell exactly `RENDER_HEIGHT` tall, and the baseline is
 * where `measureCell` puts it.
 */
const FONT_SIZE = RENDER_HEIGHT / 1.2;
export const GLYPH_BASELINE = RENDER_HEIGHT / 2 + FONT_SIZE * 0.35;
export const GLYPH_FONT = `${FONT_SIZE}px ${cssFamily(DEFAULT_FAMILY)}`;
const BASELINE = GLYPH_BASELINE;
const FONT = GLYPH_FONT;

/**
 * Wider than this many cells and a character is a sequence the fonts do
 * not join -- a family emoji drawn as its four people -- rather than one
 * glyph, and is left out.
 */
const UNJOINED = 3.2;

/**
 * Characters that can have colors of their own: emoji, and the pieces flags
 * and keycaps are made of. Anything else takes the brush's color.
 */
const PICTOGRAPHIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

/**
 * Turns a character into its template, or null when there is nothing to
 * keep: no font here draws it, it draws nothing, or it is a sequence the
 * fonts do not join.
 */
export type Templater = (char: string, width: 1 | 2) => GlyphTemplate | null;

/**
 * A templater drawing on surfaces from `make`, or null where the canvas
 * cannot be drawn on and read back -- the test suite's, for one.
 */
export function createTemplater(make: MakeSurface): Templater | null {
  const narrow = make(RENDER_WIDTH, RENDER_HEIGHT);
  const wide = make(RENDER_WIDTH * 2, RENDER_HEIGHT);
  // The blue drawing goes on canvases of its own, leaving the red one in
  // place for the crop to be taken from.
  const narrowCheck = make(RENDER_WIDTH, RENDER_HEIGHT);
  const wideCheck = make(RENDER_WIDTH * 2, RENDER_HEIGHT);
  const fit = make(SHAPE_SIDE * GRID_SCALE, SHAPE_SIDE * GRID_SCALE);
  if (!narrow || !wide || !narrowCheck || !wideCheck || !fit) return null;

  narrow.ctx.font = FONT;
  const em = narrow.ctx.measureText("M").width;

  // Which characters come out as the empty box, told the way the picker
  // tells them; where that cannot be told, every character is drawn.
  const probe = createGlyphProbe(DEFAULT_FAMILY, (side) => make(side, side)?.ctx ?? null);

  /** Draw in one color, scaled about the centre when it is wider than its cells. */
  const draw = (
    char: string,
    surface: Surface,
    scale: number,
    color: string,
  ): Uint8ClampedArray => {
    const { canvas, ctx } = surface;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = color;
    const cx = canvas.width / 2;
    const cy = RENDER_HEIGHT / 2;
    ctx.setTransform(scale, 0, 0, scale, cx * (1 - scale), cy * (1 - scale));
    ctx.fillText(char, cx, BASELINE);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  };

  // A canvas that draws nothing cannot be measured, and an index of empty
  // templates would match every sketch equally.
  if (!(em > 0) || !alphaOf(draw("M", narrow, 1, "#000")).some((a) => a >= INK)) return null;

  return (char, width) => {
    if (probe && !probe.draws(char)) return null;
    const surface = width === 2 ? wide : narrow;
    const columns = RENDER_WIDTH * width;
    surface.ctx.font = FONT;
    const advance = surface.ctx.measureText(char).width;
    if (advance > em * UNJOINED) return null;
    // An emoji listed as narrow is still drawn at emoji width. Fitted to
    // its cell rather than cut off at the edges of it.
    const scale = advance > columns ? columns / advance : 1;

    const red = draw(char, surface, scale, "rgb(255,0,0)");
    const alpha = alphaOf(red);
    let inked = 0;
    let notRed = 0;
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i]! < INK) continue;
      inked++;
      if (red[i * 4]! < 180 || red[i * 4 + 1]! > 60 || red[i * 4 + 2]! > 60) notRed++;
    }
    if (inked === 0) return null;

    // Drawn in red, a character that takes the brush color comes out all
    // red -- and so does a red emoji. An emoji that passes is drawn again
    // in blue, and only the brush's characters change.
    let own = notRed / inked > 0.03;
    if (!own && PICTOGRAPHIC.test(char)) {
      const blue = draw(char, width === 2 ? wideCheck : narrowCheck, scale, "rgb(0,0,255)");
      let stayedRed = 0;
      for (let i = 0; i < alpha.length; i++)
        if (alpha[i]! >= INK && blue[i * 4]! > 128) stayedRed++;
      own = stayedRed / inked > 0.5;
    }

    const shape = cropToFit(surface, fit, alpha, columns);
    if (!shape) return null;
    return {
      char,
      width,
      own,
      cell: downsample(alpha, columns, RENDER_HEIGHT),
      shape,
      hist: own ? histogram(red) : null,
    };
  };
}

/** The ink of a drawn cell, cropped and fitted, aspect kept, into the square frame. */
function cropToFit(
  surface: Surface,
  fit: Surface,
  alpha: Uint8Array,
  columns: number,
): Uint8Array | null {
  const box = inkBox(alpha, columns, RENDER_HEIGHT);
  if (!box) return null;
  const side = SHAPE_SIDE * GRID_SCALE;
  const room = side - GRID_SCALE * 2;
  const scale = Math.min(room / box.width, room / box.height);
  const w = box.width * scale;
  const h = box.height * scale;
  fit.ctx.clearRect(0, 0, side, side);
  fit.ctx.drawImage(
    surface.canvas,
    box.x,
    box.y,
    box.width,
    box.height,
    (side - w) / 2,
    (side - h) / 2,
    w,
    h,
  );
  return downsample(alphaOf(fit.ctx.getImageData(0, 0, side, side).data), side, side);
}

/** A stroke, as points across the drawn cell or cells: 0 to 1 each way. */
export type Stroke = ReadonlyArray<readonly [number, number]>;

/** The width of the pen, in render pixels: about the stem of a letter at this size. */
export const PEN_WIDTH = 7;

/** Paint strokes onto a context `width` by `height`, with a pen `pen` wide. */
export function paintStrokes(
  ctx: Context2D,
  strokes: readonly Stroke[],
  width: number,
  height: number,
  pen: number,
  color: string,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = pen;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of strokes) {
    const first = stroke[0];
    if (!first) continue;
    ctx.beginPath();
    if (stroke.length === 1) {
      ctx.arc(first[0] * width, first[1] * height, pen / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.moveTo(first[0] * width, first[1] * height);
    for (const [x, y] of stroke.slice(1)) ctx.lineTo(x * width, y * height);
    ctx.stroke();
  }
}

/** Turns a sketch into the query the shape search compares, or null where it cannot draw. */
export type Sketcher = (strokes: readonly Stroke[], width: 1 | 2) => ShapeQuery;

export function createSketcher(make: MakeSurface): Sketcher | null {
  const cells = [make(RENDER_WIDTH, RENDER_HEIGHT), make(RENDER_WIDTH * 2, RENDER_HEIGHT)];
  const fit = make(SHAPE_SIDE * GRID_SCALE, SHAPE_SIDE * GRID_SCALE);
  const [narrow, wide] = cells;
  if (!narrow || !wide || !fit) return null;
  return (strokes, width) => {
    const surface = width === 2 ? wide : narrow;
    const columns = RENDER_WIDTH * width;
    paintStrokes(surface.ctx, strokes, columns, RENDER_HEIGHT, PEN_WIDTH, "#000");
    const alpha = alphaOf(surface.ctx.getImageData(0, 0, columns, RENDER_HEIGHT).data);
    return {
      width,
      cell: frameOf(downsample(alpha, columns, RENDER_HEIGHT), columns / GRID_SCALE, CELL_ROWS),
      shape: frameOf(cropToFit(surface, fit, alpha, columns), SHAPE_SIDE, SHAPE_SIDE),
    };
  };
}
