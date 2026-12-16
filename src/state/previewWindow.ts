/**
 * Where the preview window sits, how big it is, and what part of the
 * picture it shows.
 *
 * The window is placed against the corner of the canvas it is nearest
 * to, at a distance from each of that corner's edges, rather than at a
 * point. A point would need a rule for what happens to it when the window
 * shrinks or the sidebar widens, and the only rule that keeps it where it
 * was put is "the same distance from the nearest corner". Dragging it
 * moves it freely; letting go works out the corner and the distances
 * again. A window flush in a corner is the case where both are the
 * margin, which is all the window could once do.
 *
 * It is sized by its width and height, any shape. A height of null is
 * the plate's shape at that width, which is what a window sized before it
 * could be any shape is given.
 */

import type { Viewport } from "@/render/metrics";
import type { PreviewCorner } from "@/state/types";

/**
 * The gap between the window and the canvas edges when it sits in a
 * corner: the canvas's own sunken edge, its border and the inner line
 * drawn over the canvas, and nothing more, so the window sits in its
 * corner rather than hovering near it. A wider gap left a strip of plate
 * round two sides of it that could be drawn in but hardly seen.
 */
export const PREVIEW_MARGIN = 2;

/** The bevel and the padding inside it, on each side of the picture. */
export const PREVIEW_FRAME = 4;

/** The title bar's height. */
export const PREVIEW_TITLE = 19;

/**
 * The backdrop kept round a fitted picture, on each side. Fitted edge to
 * edge, a white plate ran into the window's light frame, and the frame
 * read as a thin grey bar between it and the canvas behind.
 */
export const PREVIEW_FIT_MARGIN = 6;

/**
 * The narrowest the window can be sized to. Small enough for a glance
 * at the shape of a plate; any smaller and the title has no room.
 */
export const MIN_PREVIEW_WIDTH = 96;

/** The shortest: the title, the frame, and a strip of picture worth looking at. */
export const MIN_PREVIEW_HEIGHT = PREVIEW_TITLE + PREVIEW_FRAME * 2 + 40;

/**
 * The widest or tallest it can be asked to be. A bigger window than this
 * is a second canvas, and the canvas it is sitting on will hold it back
 * long before on most screens.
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

export interface Rect extends Size {
  x: number;
  y: number;
}

/** Where the window is put: the corner it is held to, and how far from it. */
export interface PreviewPlace {
  corner: PreviewCorner;
  /** From the corner's left or right edge, to the window's nearer side. */
  offsetX: number;
  /** From the corner's top or bottom edge. */
  offsetY: number;
}

/** All that is round the plate across a fitted window: the frame and the margin. */
const AROUND = PREVIEW_FRAME * 2 + PREVIEW_FIT_MARGIN * 2;

/**
 * The window's outer height at a width, for a plate of this shape: the
 * height that fits it with the same margin all round.
 */
export function previewHeight(width: number, aspect: number): number {
  const plate = Math.max(0, width - AROUND);
  return Math.round(plate * aspect + AROUND + PREVIEW_TITLE);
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
 * The size asked for is a preference and outlives the canvas it was set
 * on: shrinking the window gives way here, and growing it back returns
 * the preview to the size it was given, rather than leaving it at
 * whatever it was squeezed to.
 *
 * A height of null is the plate's shape at the width; `aspect` is the
 * plate's height over its width, in pixels.
 */
export function fitPreview(
  wanted: { width: number; height: number | null },
  aspect: number,
  room: Size,
): Size {
  const across = room.width - PREVIEW_MARGIN * 2;
  const down = room.height - PREVIEW_MARGIN * 2;
  const height = wanted.height ?? previewHeight(wanted.width, aspect);
  return {
    width: Math.max(1, Math.floor(Math.min(wanted.width, across))),
    height: Math.max(1, Math.floor(Math.min(height, down))),
  };
}

/**
 * Where a window of this size sits, from the canvas's top left. Held to
 * its corner, and kept inside the canvas when the canvas is too small
 * for the distance it was put at.
 */
export function placePreview(place: PreviewPlace, size: Size, room: Size): Rect {
  const left = place.corner.endsWith("left");
  const top = place.corner.startsWith("top");
  const x = left ? place.offsetX : room.width - size.width - place.offsetX;
  const y = top ? place.offsetY : room.height - size.height - place.offsetY;
  return {
    x: Math.max(0, Math.min(room.width - size.width, x)),
    y: Math.max(0, Math.min(room.height - size.height, y)),
    ...size,
  };
}

/** The corner a window with its top left here is nearest, by its middle. */
export function nearestCorner(x: number, y: number, size: Size, room: Size): PreviewCorner {
  const top = y + size.height / 2 < room.height / 2;
  const left = x + size.width / 2 < room.width / 2;
  return `${top ? "top" : "bottom"}-${left ? "left" : "right"}`;
}

/** Where a window let go here is put: its nearest corner, and how far from it. */
export function settlePreview(rect: Rect, room: Size): PreviewPlace {
  const corner = nearestCorner(rect.x, rect.y, rect, room);
  const left = corner.endsWith("left");
  const top = corner.startsWith("top");
  return {
    corner,
    offsetX: Math.max(0, Math.round(left ? rect.x : room.width - rect.x - rect.width)),
    offsetY: Math.max(0, Math.round(top ? rect.y : room.height - rect.y - rect.height)),
  };
}

/** An edge or a corner the window is resized by, as compass points. */
export const PREVIEW_HANDLES = ["n", "s", "e", "w", "nw", "ne", "sw", "se"] as const;
export type PreviewHandle = (typeof PREVIEW_HANDLES)[number];

/**
 * The window a resize has reached, from where it began and how far the
 * pointer has moved since. The edges not held stay where they were.
 *
 * With `aspect` the picture keeps the plate's shape, as Shift asks: an
 * edge drags the other side along with it, and at a corner whichever
 * edge has gone further leads. It is held to the limits and to the room,
 * and never pushed past the canvas's edge.
 */
export function resizePreview(
  start: Rect,
  handle: PreviewHandle,
  dx: number,
  dy: number,
  room: Size,
  aspect: number | null,
): Rect {
  const east = handle.includes("e");
  const west = handle.includes("w");
  const north = handle.includes("n");
  const south = handle.includes("s");
  // As far as each held edge can go before it reaches the canvas's edge.
  const maxWidth = Math.min(MAX_PREVIEW_SIDE, west ? start.x + start.width : room.width - start.x);
  const maxHeight = Math.min(
    MAX_PREVIEW_SIDE,
    north ? start.y + start.height : room.height - start.y,
  );
  const limit = (value: number, min: number, max: number) =>
    Math.round(Math.max(Math.min(min, max), Math.min(max, value)));

  let width = start.width + (east ? dx : west ? -dx : 0);
  let height = start.height + (south ? dy : north ? -dy : 0);
  if (aspect !== null && aspect > 0) {
    const byWidth = previewHeight(width, aspect);
    const byHeight = (height - AROUND - PREVIEW_TITLE) / aspect + AROUND;
    const across = east || west;
    const down = north || south;
    if (across && (!down || width >= byHeight)) height = byWidth;
    else width = byHeight;
    // Held to the limits as a pair, so the shape survives reaching one.
    const shrink = Math.min(1, maxWidth / width, maxHeight / height);
    if (shrink < 1) {
      width = Math.max(AROUND, width * shrink);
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
 * The view that fits the whole plate in the picture, centred, with
 * PREVIEW_FIT_MARGIN of backdrop round it. `plate` is the plate's size
 * in CSS pixels at its own size.
 */
export function fitPreviewView(plate: Size, picture: Size): Viewport {
  const zoom = Math.max(
    0.0001,
    Math.min(
      (picture.width - PREVIEW_FIT_MARGIN * 2) / Math.max(1, plate.width),
      (picture.height - PREVIEW_FIT_MARGIN * 2) / Math.max(1, plate.height),
    ),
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
