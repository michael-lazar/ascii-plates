/**
 * Where the preview window sits, how big it is, and what part of the
 * picture it shows.
 *
 * It floats as the panels and Character Lookup do: anywhere in the app's
 * window, kept by its top left, and held there only as far as keeping it
 * reachable -- all of it across, and down as far as its title bar. Until
 * it has been moved it opens in the canvas's bottom right.
 *
 * It is sized by its width and height, any shape. A height of null is
 * the plate's shape at that width, which is what a window sized before it
 * could be any shape is given.
 */

import type { Viewport } from "@/render/metrics";
import { RESIZE_HANDLES, type ResizeHandle } from "@/state/panels";

/**
 * How far in from the canvas's bottom right corner the window first
 * opens: the canvas's own sunken edge, its border and the inner line
 * drawn over the canvas, and nothing more, so it sits in the corner
 * rather than hovering near it.
 */
export const PREVIEW_MARGIN = 2;

/**
 * The bevel, the frame inside it and the picture's well, on each side of
 * the picture: the title bar takes the top's bevel, then three pixels of
 * frame, a dialog's, and the well's two. The well is what tells the
 * picture from the frame, whatever the plate's paper; before it, the
 * frame was six pixels so a white plate's edge did not vanish into it.
 */
export const PREVIEW_FRAME = 6;

/** The title bar's height. */
export const PREVIEW_TITLE = 19;

/**
 * The narrowest the window can be sized to. Small enough for a glance
 * at the shape of a plate; any smaller and the title has no room.
 */
export const MIN_PREVIEW_WIDTH = 96;

/** The shortest: the title, the frame, and a strip of picture worth looking at. */
export const MIN_PREVIEW_HEIGHT = PREVIEW_TITLE + PREVIEW_FRAME * 2 + 40;

/**
 * The widest or tallest it can be asked to be. A bigger window than this
 * is a second canvas.
 */
export const MAX_PREVIEW_SIDE = 1200;

export const DEFAULT_PREVIEW_WIDTH = 240;

/**
 * How far the picture zooms in, against the plate at its own size. As far
 * as the canvas goes, which is far enough to count a glyph's pixels.
 */
export const MAX_PREVIEW_ZOOM = 12;

/**
 * How far it zooms out, against the zoom that fits it: a quarter of the
 * fitted size, which leaves the plate small in the window without losing it.
 */
export const MIN_PREVIEW_ZOOM_OF_FIT = 0.25;

export function clampPreviewWidth(width: number): number {
  return Math.round(Math.max(MIN_PREVIEW_WIDTH, Math.min(MAX_PREVIEW_SIDE, width)));
}

export function clampPreviewHeight(height: number): number {
  return Math.round(Math.max(MIN_PREVIEW_HEIGHT, Math.min(MAX_PREVIEW_SIDE, height)));
}

export interface Size {
  width: number;
  height: number;
}

/**
 * The app's window, as room for the preview. `top` is the height of a title
 * bar the page draws, which the preview stays below.
 */
export interface Room extends Size {
  top?: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

/** The window's outer height at a width, for a plate of this shape. */
export function previewHeight(width: number, aspect: number): number {
  const picture = Math.max(0, width - PREVIEW_FRAME * 2);
  return Math.round(picture * aspect + PREVIEW_FRAME * 2 + PREVIEW_TITLE);
}

/** The picture's size inside a window of this size. */
export function pictureSize(size: Size): Size {
  return {
    width: Math.max(1, size.width - PREVIEW_FRAME * 2),
    height: Math.max(1, size.height - PREVIEW_FRAME * 2 - PREVIEW_TITLE),
  };
}

/**
 * The window's size, given the size asked for and the room there is.
 *
 * The room is the app's window. The size asked for is a preference and
 * outlives the window it was set in: shrinking the window gives way here,
 * and growing it back returns the preview to the size it was given,
 * rather than leaving it at whatever it was squeezed to.
 *
 * A height of null is the plate's shape at the width; `aspect` is the
 * plate's height over its width, in pixels.
 */
export function fitPreview(
  wanted: { width: number; height: number | null },
  aspect: number,
  room: Room,
): Size {
  const height = wanted.height ?? previewHeight(wanted.width, aspect);
  return {
    width: Math.max(1, Math.floor(Math.min(wanted.width, room.width))),
    height: Math.max(1, Math.floor(Math.min(height, room.height - (room.top ?? 0)))),
  };
}

/**
 * Where a window of this size sits in the app's window, given where it
 * was put. Held as a floating panel is: all of it across, and down as
 * far as keeping its title bar on screen, so it can always be taken hold
 * of again.
 *
 * On whole pixels. The pointer reports fractions of one, and a window
 * carried between pixels had its title bar's buttons shaking as they
 * snapped to one side and then the other.
 */
export function placePreview(at: { x: number; y: number }, size: Size, room: Room): Rect {
  return {
    x: Math.round(Math.max(0, Math.min(room.width - size.width, at.x))),
    y: Math.round(Math.max(room.top ?? 0, Math.min(room.height - PREVIEW_TITLE, at.y))),
    width: size.width,
    height: size.height,
  };
}

/**
 * Where the window first opens, before it has been put anywhere: in the
 * canvas's bottom right, `PREVIEW_MARGIN` in from both edges. `canvas` is
 * the canvas's box in the app's window.
 */
export function firstPreviewPlace(size: Size, canvas: Rect): { x: number; y: number } {
  return {
    x: Math.round(canvas.x + canvas.width - size.width - PREVIEW_MARGIN),
    y: Math.round(canvas.y + canvas.height - size.height - PREVIEW_MARGIN),
  };
}

/** An edge or a corner the window is resized by, as a floating panel's are. */
export const PREVIEW_HANDLES = RESIZE_HANDLES;
export type PreviewHandle = ResizeHandle;

/**
 * The window a resize has reached, from where it began and how far the
 * pointer has moved since. The edges not held stay where they were.
 *
 * With `aspect` the picture keeps the plate's shape, as Shift asks: an
 * edge drags the other side along with it, and at a corner whichever
 * edge has gone further leads. It is held to the limits, and an edge is
 * not dragged past the app window's. A window already hanging off the
 * bottom is not made shorter for it.
 */
export function resizePreview(
  start: Rect,
  handle: PreviewHandle,
  dx: number,
  dy: number,
  room: Room,
  aspect: number | null,
): Rect {
  const east = handle.includes("e");
  const west = handle.includes("w");
  const north = handle.includes("n");
  const south = handle.includes("s");
  // As far as each held edge can go before it reaches the window's edge.
  const maxWidth = Math.min(MAX_PREVIEW_SIDE, west ? start.x + start.width : room.width - start.x);
  const maxHeight = Math.min(
    MAX_PREVIEW_SIDE,
    north
      ? start.y + start.height - (room.top ?? 0)
      : Math.max(start.height, room.height - start.y),
  );
  const limit = (value: number, min: number, max: number) =>
    Math.round(Math.max(Math.min(min, max), Math.min(max, value)));

  let width = start.width + (east ? dx : west ? -dx : 0);
  let height = start.height + (south ? dy : north ? -dy : 0);
  if (aspect !== null && aspect > 0) {
    const frame = PREVIEW_FRAME * 2;
    const byWidth = previewHeight(width, aspect);
    const byHeight = (height - frame - PREVIEW_TITLE) / aspect + frame;
    const across = east || west;
    const down = north || south;
    if (across && (!down || width >= byHeight)) height = byWidth;
    else width = byHeight;
    // Held to the limits as a pair, so the shape survives reaching one.
    const shrink = Math.min(1, maxWidth / width, maxHeight / height);
    if (shrink < 1) {
      width = Math.max(frame, width * shrink);
      height = previewHeight(width, aspect);
    }
  }
  width = limit(width, MIN_PREVIEW_WIDTH, maxWidth);
  height = limit(height, MIN_PREVIEW_HEIGHT, maxHeight);
  return {
    x: west ? start.x + start.width - width : start.x,
    y: north ? start.y + start.height - height : start.y,
    width,
    height,
  };
}

/**
 * The view that fits the whole plate in the picture, centred. `plate` is
 * the plate's size in CSS pixels at its own size.
 */
export function fitPreviewView(plate: Size, picture: Size): Viewport {
  const zoom = Math.min(
    picture.width / Math.max(1, plate.width),
    picture.height / Math.max(1, plate.height),
  );
  return {
    zoom,
    offsetX: (picture.width - plate.width * zoom) / 2,
    offsetY: (picture.height - plate.height * zoom) / 2,
  };
}

/**
 * The view zoomed to `nextZoom`, keeping the point under the pointer
 * where it is. Held between a quarter of the fitted zoom and
 * MAX_PREVIEW_ZOOM, or the fitted zoom if that is bigger, for a plate
 * smaller than the window at its own size.
 */
export function zoomPreviewAt(
  view: Viewport,
  nextZoom: number,
  px: number,
  py: number,
  fitted: number,
): Viewport {
  const zoom = Math.max(
    fitted * MIN_PREVIEW_ZOOM_OF_FIT,
    Math.min(Math.max(MAX_PREVIEW_ZOOM, fitted), nextZoom),
  );
  const ratio = zoom / view.zoom;
  return {
    zoom,
    offsetX: px - (px - view.offsetX) * ratio,
    offsetY: py - (py - view.offsetY) * ratio,
  };
}
