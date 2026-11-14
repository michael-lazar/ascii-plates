/**
 * Where the preview window sits, and how big it is.
 *
 * The window is pinned to a corner of the canvas rather than placed at a
 * point. A point would need a rule for what happens to it when the window
 * shrinks or the sidebar widens, and the only rule that keeps it where it
 * was put is "the same distance from the nearest corner" -- which is a
 * corner with a fussier gap. Dragging it moves it freely; letting go
 * settles it into whichever corner it was nearest.
 *
 * It is sized by its width alone. The height follows from the plate, so a
 * resize changes how big the picture is and never its shape.
 */

import type { PreviewCorner } from "@/state/types";

/**
 * The gap between the window and the canvas edges it is pinned to: the
 * canvas's own sunken edge, its border and the inner line drawn over the
 * canvas, and nothing more, so the window sits in its corner rather than
 * hovering near it. A wider gap left a strip of plate round two sides of
 * it that could be drawn in but hardly seen.
 */
export const PREVIEW_MARGIN = 2;

/** The bevel and the padding inside it, on each side of the picture. */
export const PREVIEW_FRAME = 4;

/** The title bar's height. */
export const PREVIEW_TITLE = 19;

/**
 * The narrowest the window can be sized to. Small enough for a glance
 * at the shape of a plate; any smaller and the title has no room.
 */
export const MIN_PREVIEW_WIDTH = 96;

/**
 * The widest it can be asked to be. A wider window than this is a second
 * canvas, and the canvas it is sitting on will hold it back long before
 * on most screens.
 */
export const MAX_PREVIEW_WIDTH = 1200;

export const DEFAULT_PREVIEW_WIDTH = 240;

export function clampPreviewWidth(width: number): number {
  return Math.round(Math.max(MIN_PREVIEW_WIDTH, Math.min(MAX_PREVIEW_WIDTH, width)));
}

export interface Size {
  width: number;
  height: number;
}

/** The window's outer height at a width, for a plate of this shape. */
export function previewHeight(width: number, aspect: number): number {
  const picture = Math.max(0, width - PREVIEW_FRAME * 2);
  return Math.round(picture * aspect + PREVIEW_FRAME * 2 + PREVIEW_TITLE);
}

/**
 * The window's size, given the width asked for and the room there is.
 *
 * The width asked for is a preference and outlives the canvas it was set
 * on: shrinking the window gives way here, and growing it back returns
 * the preview to the size it was given, rather than leaving it at
 * whatever it was squeezed to.
 *
 * `aspect` is the plate's height over its width, in pixels.
 */
export function fitPreview(wanted: number, aspect: number, room: Size): Size {
  const frame = PREVIEW_FRAME * 2;
  const across = room.width - PREVIEW_MARGIN * 2;
  const down = room.height - PREVIEW_MARGIN * 2 - frame - PREVIEW_TITLE;
  const byHeight = aspect > 0 ? down / aspect + frame : across;
  const width = Math.max(frame + 1, Math.floor(Math.min(wanted, across, byHeight)));
  return { width, height: previewHeight(width, aspect) };
}

/** Where a window of this size sits when pinned, from the canvas's top left. */
export function cornerOffset(
  corner: PreviewCorner,
  size: Size,
  room: Size,
): { x: number; y: number } {
  return {
    x: corner.endsWith("left") ? PREVIEW_MARGIN : room.width - size.width - PREVIEW_MARGIN,
    y: corner.startsWith("top") ? PREVIEW_MARGIN : room.height - size.height - PREVIEW_MARGIN,
  };
}

/** The corner a window dropped with its top left here would settle into. */
export function nearestCorner(x: number, y: number, size: Size, room: Size): PreviewCorner {
  const top = y + size.height / 2 < room.height / 2;
  const left = x + size.width / 2 < room.width / 2;
  return `${top ? "top" : "bottom"}-${left ? "left" : "right"}`;
}

/**
 * The two edges a pinned window is resized by: the ones facing into the
 * canvas. The other two are against the canvas's own edges, where there
 * is nothing to pull them towards.
 */
export function innerEdges(corner: PreviewCorner): {
  across: "left" | "right";
  down: "top" | "bottom";
} {
  return {
    across: corner.endsWith("right") ? "left" : "right",
    down: corner.startsWith("bottom") ? "top" : "bottom",
  };
}

/** Which of the inner edges a resize has hold of; both at the corner. */
export type ResizeAxis = "across" | "down" | "both";

/**
 * The width a resize has reached, from the width it began at and how far
 * the pointer has moved since.
 *
 * Dragging an inner edge away from the pinned corner grows the window, so
 * which way that is depends on the corner. The bottom edge's movement is
 * turned back into a width through the plate's shape; at the corner the
 * edge that has gone further wins, so a diagonal drag follows whichever
 * the pointer is leading with.
 */
export function resizedWidth(
  start: number,
  dx: number,
  dy: number,
  axis: ResizeAxis,
  corner: PreviewCorner,
  aspect: number,
): number {
  const { across, down } = innerEdges(corner);
  const byX = start + (across === "right" ? dx : -dx);
  const byY = aspect > 0 ? start + (down === "bottom" ? dy : -dy) / aspect : start;
  const width = axis === "across" ? byX : axis === "down" ? byY : Math.max(byX, byY);
  return clampPreviewWidth(width);
}
