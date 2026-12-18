/**
 * The reference image: a picture laid over the plate to trace from.
 *
 * Part of the document, like the guides: it is a fact about one
 * composition. The desktop app keeps the picture itself in a folder of
 * its own and the plate only names it, so a plate stays small; a plate
 * opened where that picture is not -- another computer -- opens as though
 * it had none, which is accepted. The browser has no folder, so there the
 * plate carries the picture as a data URL.
 *
 * It is never composited and never exported -- the renderer only draws
 * it when the canvas asks -- and it is not on the undo history: moving
 * the picture about is setting up the desk, not drawing.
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
  /**
   * The picture: on the desktop, the name the app keeps it under (see
   * `isKeptReferenceName`); in the browser, or just loaded and not yet
   * kept, a data URL.
   */
  src: string;
  /** Its own size in pixels, which is what Reset puts its shape back from. */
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

/**
 * A name the desktop app keeps a picture under: the SHA-256 of its bytes
 * and an extension. Nothing else is ever read from the folder, so a plate
 * cannot name a file outside it.
 */
const KEPT_NAME = /^sha256-[0-9a-f]{64}\.[a-z0-9]{1,8}$/;

export function isKeptReferenceName(src: string): boolean {
  return KEPT_NAME.test(src);
}

/** True for a picture carried whole, as a data URL. */
export function isEmbeddedReference(src: string): boolean {
  return src.startsWith("data:image/");
}

/** What a picture starts at: enough to trace from, faint enough to see the art through. */
export const DEFAULT_REFERENCE_OPACITY = 0.4;

/**
 * The faintest it goes. Nought would be a picture that is there and
 * cannot be seen, which is what the switch beside the tools is for.
 */
export const MIN_REFERENCE_OPACITY = 0.05;

/** How far one step of the opacity field moves it: the faintest, and every step from there. */
export const REFERENCE_OPACITY_STEP = 0.05;

/**
 * How far one step of the scale moves it, in percent, and the smallest a
 * step goes to. Steps land on its multiples, as the opacity's do.
 */
export const REFERENCE_SCALE_STEP = 5;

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
 * Where a picture is fitted, on loading and on Reset: the whole canvas,
 * margins and all. A picture traced for a bordered plate is usually meant
 * to fill it, frame included.
 */
export function referenceBox(plate: { width: number; height: number }): Rect {
  return { x: 0, y: 0, width: plate.width, height: plate.height };
}

/**
 * How big the picture is drawn, as a percent of the size it was fitted to
 * the canvas at: 100 is the picture as loading it, or Reset, left it.
 * Taken across, so a frame stretched out of shape by an edge reads by its
 * width. `aspect` is a cell's width over its height, on screen.
 *
 * Worked out from the frame rather than kept, so it follows the canvas: a
 * plate made bigger has a bigger fit, and the same frame reads smaller.
 */
export function referenceScale(ref: ReferenceImage, box: Rect, aspect: number): number {
  const fitted = fitRect(ref, box, aspect).width;
  return fitted > 0 ? (ref.width / fitted) * 100 : 100;
}

/**
 * The picture at another scale, grown or shrunk about its middle so what
 * was lined up stays lined up. Both sides change by the one factor, so a
 * stretched frame stays stretched. The factor is held to what keeps both
 * sides between the smallest and the reach, rather than letting the clamp
 * on each side bend the shape.
 */
export function scaleReference(
  ref: ReferenceImage,
  percent: number,
  box: Rect,
  aspect: number,
): ReferenceImage {
  const current = referenceScale(ref, box, aspect);
  if (!Number.isFinite(percent) || percent <= 0 || current <= 0) return ref;
  const least = MIN_REFERENCE_SIDE / Math.min(ref.width, ref.height);
  const most = REFERENCE_REACH / Math.max(ref.width, ref.height);
  const factor = Math.min(most, Math.max(least, percent / current));
  const width = ref.width * factor;
  const height = ref.height * factor;
  return placeReference(ref, {
    x: ref.x + (ref.width - width) / 2,
    y: ref.y + (ref.height - height) / 2,
    width,
    height,
  });
}

/** Carry the picture by a distance in cells, which is what a crop does to it. */
export function translateReference(ref: ReferenceImage, dx: number, dy: number): ReferenceImage {
  return placeReference(ref, { ...referenceRect(ref), x: ref.x + dx, y: ref.y + dy });
}

export interface ReferenceDragOptions {
  /** Shift: a corner or an edge keeps the shape the picture had when it was grabbed. */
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
 * goes wherever the hand takes it. Shift holds the shape: on a corner the
 * axis dragged furthest governs, on an edge that edge's axis does, and the
 * other axis grows about its middle.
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

  const across = width / origin.width;
  const down = height / origin.height;
  const sideways = grip === "e" || grip === "w";
  const upright = grip === "n" || grip === "s";
  if (options.keepRatio) {
    // On a corner whichever axis was dragged furthest out of true governs;
    // on an edge, the edge's own. The other axis follows it.
    let scale: number;
    if (sideways) scale = across;
    else if (upright) scale = down;
    else scale = Math.abs(across - 1) > Math.abs(down - 1) ? across : down;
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
  // An edge leaves the other axis alone, unless Shift has it follow, in
  // which case it grows about its middle.
  if (upright) {
    if (options.keepRatio) x = origin.x + (origin.width - width) / 2;
    else {
      x = origin.x;
      width = origin.width;
    }
  }
  if (sideways) {
    if (options.keepRatio) y = origin.y + (origin.height - height) / 2;
    else {
      y = origin.y;
      height = origin.height;
    }
  }
  return { x, y, width, height };
}

/**
 * Read a picture out of a file, or report that there is none.
 *
 * Null for anything that would not draw: a source that is neither an
 * image data URL nor a kept picture's name, a size that is not a number. A bad picture is dropped rather
 * than failing the document -- the plate without it is still the plate.
 */
export function readReference(raw: unknown): ReferenceImage | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const { src } = obj;
  if (typeof src !== "string" || !(isEmbeddedReference(src) || isKeptReferenceName(src))) {
    return null;
  }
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
