/**
 * The reference image: a picture laid over the plate to trace from.
 *
 * Part of the document, like the guides, and for the same reason: it is a
 * fact about one composition, and a plate reopened without the picture it
 * was being traced from has lost half of what was on the desk. It is
 * never composited and never exported -- the renderer only draws it when
 * the canvas asks -- and it is not on the undo history: moving the
 * picture about is setting up the desk, not drawing.
 *
 * Its place is kept in cells rather than in pixels, so zooming, panning
 * and resizing the window leave it where it was on the plate. Cells are
 * fractional here, because a picture has no reason to sit on the grid.
 *
 * The frame is taken hold of with the crop frame's own handles: the same
 * eight, hit the same way, so there is one idea of what a handle is.
 */

import type { Rect } from "@/core/border";
import type { CropGrip } from "@/core/crop";

export interface ReferenceImage {
  /** The picture itself, as a data URL, so the plate file carries it. */
  src: string;
  /** Its own size in pixels, which is what Original ratio puts back. */
  naturalWidth: number;
  naturalHeight: number;
  /** Where its top-left corner sits, in cells. */
  x: number;
  y: number;
  /** How much of the plate it covers, in cells. */
  width: number;
  height: number;
  /** How much of it shows over the art, from 0 to 1. */
  opacity: number;
}

/** What a picture starts at: enough to trace from, faint enough to see the art through. */
export const DEFAULT_REFERENCE_OPACITY = 0.4;

/**
 * The faintest it goes. Nought would be a picture that is there and
 * cannot be seen, which is what the switch beside the tools is for.
 */
export const MIN_REFERENCE_OPACITY = 0.05;

/** The smallest a side can be dragged down to, in cells. */
export const MIN_REFERENCE_SIDE = 1;

/**
 * How far from the plate it may reach, in cells, on either axis.
 *
 * Not pinned to the canvas -- a picture may run off the sheet onto the
 * pasteboard, and often should -- but pinned to something, the way the
 * guides are, so a value read from a file cannot put it in another county.
 */
export const REFERENCE_REACH = 2048;

export function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_REFERENCE_OPACITY;
  return Math.min(1, Math.max(MIN_REFERENCE_OPACITY, value));
}

function clampPosition(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(REFERENCE_REACH, Math.max(-REFERENCE_REACH, value));
}

function clampSide(value: number): number {
  if (!Number.isFinite(value)) return MIN_REFERENCE_SIDE;
  return Math.min(REFERENCE_REACH, Math.max(MIN_REFERENCE_SIDE, value));
}

/** Where the picture sits, as the rectangle the frame is drawn and hit on. */
export function referenceRect(ref: ReferenceImage): Rect {
  return { x: ref.x, y: ref.y, width: ref.width, height: ref.height };
}

/** The same picture somewhere else, with the place clamped to what is allowed. */
export function placeReference(ref: ReferenceImage, rect: Rect): ReferenceImage {
  return {
    ...ref,
    x: clampPosition(rect.x),
    y: clampPosition(rect.y),
    width: clampSide(rect.width),
    height: clampSide(rect.height),
  };
}

/**
 * The picture's own shape, measured in cells.
 *
 * A cell is about half as wide as it is tall, so a square photograph is
 * about twice as many cells across as it is down. `aspect` is a cell's
 * width over its height, on screen.
 */
export function naturalCellRatio(ref: ReferenceImage, aspect: number): number {
  const pixels = ref.naturalHeight > 0 ? ref.naturalWidth / ref.naturalHeight : 1;
  return aspect > 0 ? pixels / aspect : pixels;
}

/**
 * The largest the picture can be inside a box and keep its own shape,
 * centred in it.
 */
export function fitRect(ref: ReferenceImage, box: Rect, aspect: number): Rect {
  const ratio = naturalCellRatio(ref, aspect);
  let width = box.width;
  let height = width / ratio;
  if (height > box.height) {
    height = box.height;
    width = height * ratio;
  }
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}

/**
 * A new picture, fitted inside a box.
 *
 * The box is the border's inside when the plate has one: that is where
 * the drawing goes, so it is where the thing being traced belongs.
 */
export function createReference(
  src: string,
  naturalWidth: number,
  naturalHeight: number,
  box: Rect,
  aspect: number,
  opacity = DEFAULT_REFERENCE_OPACITY,
): ReferenceImage {
  const bare: ReferenceImage = {
    src,
    naturalWidth: Math.max(1, naturalWidth),
    naturalHeight: Math.max(1, naturalHeight),
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    opacity: clampOpacity(opacity),
  };
  return placeReference(bare, fitRect(bare, box, aspect));
}

/**
 * Put the picture's own shape back after a free resize.
 *
 * The width is kept and the height follows it, about the middle, so the
 * picture stays roughly where it was rather than growing off one edge.
 */
export function restoreRatio(ref: ReferenceImage, aspect: number): ReferenceImage {
  const height = ref.width / naturalCellRatio(ref, aspect);
  const middle = ref.y + ref.height / 2;
  return placeReference(ref, { x: ref.x, y: middle - height / 2, width: ref.width, height });
}

/** Carry the picture by a distance in cells, which is what a crop does to it. */
export function translateReference(ref: ReferenceImage, dx: number, dy: number): ReferenceImage {
  return placeReference(ref, { ...referenceRect(ref), x: ref.x + dx, y: ref.y + dy });
}

export interface ReferenceDragOptions {
  /** Shift: a corner keeps the shape the picture had when it was grabbed. */
  keepRatio: boolean;
  /** Alt: the opposite side moves too, so the picture grows about its middle. */
  fromCentre: boolean;
}

/**
 * The frame after a drag of this far, in cells, from where it began.
 *
 * Measured from the frame as it was when the press landed, so a drag that
 * doubles back lands where it started -- the same reason the crop frame
 * carries an origin.
 *
 * Free by default: an edge stretches one way, a corner two, and the shape
 * goes wherever the hand takes it. Shift on a corner holds the shape.
 * Unlike the crop frame, an edge dragged past its opposite stops at the
 * smallest size rather than flipping, because a flipped frame would be a
 * picture drawn the wrong way round.
 */
export function dragReference(
  origin: Rect,
  grip: CropGrip,
  dx: number,
  dy: number,
  options: ReferenceDragOptions,
): Rect {
  if (grip === "move") return { ...origin, x: origin.x + dx, y: origin.y + dy };

  const { fromCentre } = options;
  let left = origin.x;
  let top = origin.y;
  let right = origin.x + origin.width;
  let bottom = origin.y + origin.height;
  if (grip.includes("w")) {
    left += dx;
    if (fromCentre) right -= dx;
  }
  if (grip.includes("e")) {
    right += dx;
    if (fromCentre) left -= dx;
  }
  if (grip.includes("n")) {
    top += dy;
    if (fromCentre) bottom -= dy;
  }
  if (grip.includes("s")) {
    bottom += dy;
    if (fromCentre) top -= dy;
  }

  let width = Math.max(MIN_REFERENCE_SIDE, right - left);
  let height = Math.max(MIN_REFERENCE_SIDE, bottom - top);

  if (options.keepRatio && grip.length === 2) {
    // Whichever axis was dragged furthest out of true governs, and the
    // other follows it.
    const across = width / origin.width;
    const down = height / origin.height;
    const scale = Math.abs(across - 1) > Math.abs(down - 1) ? across : down;
    const least = MIN_REFERENCE_SIDE / Math.min(origin.width, origin.height);
    width = origin.width * Math.max(scale, least);
    height = origin.height * Math.max(scale, least);
  }

  // What stays put: the middle when Alt is held, otherwise the edge or
  // corner across from the one in hand.
  let x: number;
  let y: number;
  if (fromCentre) {
    x = origin.x + (origin.width - width) / 2;
    y = origin.y + (origin.height - height) / 2;
  } else {
    x = grip.includes("w") ? origin.x + origin.width - width : origin.x;
    y = grip.includes("n") ? origin.y + origin.height - height : origin.y;
  }
  // An edge leaves the other axis alone.
  if (grip === "n" || grip === "s") {
    x = origin.x;
    width = origin.width;
  }
  if (grip === "e" || grip === "w") {
    y = origin.y;
    height = origin.height;
  }
  return { x, y, width, height };
}

/**
 * Read a picture out of a file, or report that there is none.
 *
 * Null for anything that would not draw: a source that is not an image
 * data URL, a size that is not a number. A bad picture is dropped rather
 * than failing the document -- the plate without it is still the plate.
 */
export function readReference(raw: unknown): ReferenceImage | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const { src } = obj;
  if (typeof src !== "string" || !src.startsWith("data:image/")) return null;
  const num = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const naturalWidth = num(obj.naturalWidth);
  const naturalHeight = num(obj.naturalHeight);
  const x = num(obj.x);
  const y = num(obj.y);
  const width = num(obj.width);
  const height = num(obj.height);
  if (naturalWidth === null || naturalHeight === null || naturalWidth <= 0 || naturalHeight <= 0) {
    return null;
  }
  if (x === null || y === null || width === null || height === null) return null;
  return placeReference(
    {
      src,
      naturalWidth,
      naturalHeight,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      opacity: clampOpacity(num(obj.opacity) ?? DEFAULT_REFERENCE_OPACITY),
    },
    { x, y, width, height },
  );
}
