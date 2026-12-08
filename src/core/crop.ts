/**
 * The crop frame's geometry.
 *
 * The crop tool holds a rectangle over the plate -- the canvas as it would
 * be once the crop is applied -- and the whole of the tool is taking hold
 * of that rectangle and moving its edges. This is where the rectangle is
 * measured: which part of it a press has landed on, and where an edge goes
 * when it is dragged.
 *
 * The frame is not clamped to the plate. A frame drawn outside it is a
 * canvas with room added on that side, which `cropPlate` already produces
 * without being asked: a cell with no source is simply blank.
 *
 * With the plate's own frame on, the frame is drawn inside the rectangle
 * as a fainter outline where its inside will fall, since the margin keeps
 * its distance from the new edges (`framedInside`). Crop to Content and
 * Crop to Selection go the other way: they lay the frame round what they
 * crop to (`framedCanvas`).
 *
 * Handles are hit-tested in pixels rather than in cells. A handle is
 * chrome -- the same size at 25% zoom as at 1200%, where one cell is forty
 * pixels across -- so the cell it happens to sit on says nothing about
 * whether the pointer is on it.
 */

import { borderRect, hasRule, type Inset, type Rect } from "@/core/border";
import {
  MAX_CELLS,
  MAX_HEIGHT,
  MAX_WIDTH,
  MIN_DIMENSION,
  maxHeightFor,
  type Plate,
} from "@/core/plate";
import { type GridView, gridView } from "@/render/metrics";

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

/** The least a frame may measure with no plate's frame to hold. */
const MIN_SIZE: Size = { width: MIN_DIMENSION, height: MIN_DIMENSION };

/**
 * The eight handles, corners first.
 *
 * The order is the hit-test order, and it is the reason corners win: at a
 * small frame, or a low zoom, every handle overlaps its neighbours, and a
 * corner is the one that moves both of the edges meeting there. Going the
 * other way round would make the corners of a small frame unreachable.
 */
export const CROP_HANDLES = ["nw", "ne", "se", "sw", "n", "e", "s", "w"] as const;

export type CropHandle = (typeof CROP_HANDLES)[number];

/**
 * What a press takes hold of: one of the handles, or the frame itself.
 *
 * There is nothing else to take hold of. A press out on the backdrop used
 * to throw the frame away and drag a fresh one out from under the pointer,
 * which is a lot to lose to a misjudged click -- and nothing is gained,
 * since the frame starts as the whole canvas and every edge of it has a
 * handle. Out there the press simply does not land.
 */
export type CropGrip = CropHandle | "move";

/** How wide a handle is drawn, in pixels. */
export const CROP_HANDLE_SIZE = 9;

/**
 * How far from a handle's centre still counts as being on it.
 *
 * Wider than the handle is drawn. The mark is a target to be hit with a
 * mouse, and a nine pixel square is a small one.
 */
const CROP_HANDLE_REACH = 7;

/**
 * Where the grid sits on screen, under the name this module has always
 * called it.
 *
 * The thing itself moved to `metrics.ts` when the splines turned out to
 * want exactly the same four numbers measured exactly the same way. Two
 * copies of that would be two chances to disagree about where a cell is.
 */
export type CropView = GridView;
export const cropView = gridView;

/** The frame as pixels: the four edges, in the canvas element's space. */
export interface CropBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function cropFrameBox(rect: Rect, view: CropView): CropBox {
  const left = view.offsetX + rect.x * view.cellWidth;
  const top = view.offsetY + rect.y * view.cellHeight;
  return {
    left,
    top,
    right: left + rect.width * view.cellWidth,
    bottom: top + rect.height * view.cellHeight,
  };
}

/** Where each handle sits, which is both where it is drawn and where it is hit. */
export function cropHandlePoints(rect: Rect, view: CropView): Record<CropHandle, Point> {
  const box = cropFrameBox(rect, view);
  const midX = (box.left + box.right) / 2;
  const midY = (box.top + box.bottom) / 2;
  return {
    nw: { x: box.left, y: box.top },
    ne: { x: box.right, y: box.top },
    se: { x: box.right, y: box.bottom },
    sw: { x: box.left, y: box.bottom },
    n: { x: midX, y: box.top },
    e: { x: box.right, y: midY },
    s: { x: midX, y: box.bottom },
    w: { x: box.left, y: midY },
  };
}

/**
 * What is under a pixel: a handle, the frame's inside, or nothing.
 *
 * Null rather than a grip of its own, because this answers where the
 * pointer is and not what a press there would mean -- the cursor asks the
 * same question without pressing anything, and out past the frame the
 * answer to both is nothing.
 */
export function cropGripAt(
  rect: Rect,
  px: number,
  py: number,
  view: CropView,
): CropHandle | "move" | null {
  const points = cropHandlePoints(rect, view);
  for (const handle of CROP_HANDLES) {
    const point = points[handle];
    if (
      Math.abs(px - point.x) <= CROP_HANDLE_REACH &&
      Math.abs(py - point.y) <= CROP_HANDLE_REACH
    ) {
      return handle;
    }
  }

  const box = cropFrameBox(rect, view);
  const inside = px >= box.left && px <= box.right && py >= box.top && py <= box.bottom;
  return inside ? "move" : null;
}

/** The frame that is the whole canvas, which is where every frame starts. */
export function fullFrame(width: number, height: number): Rect {
  return { x: 0, y: 0, width, height };
}

/** No room round the art: the plate's frame is off. */
const NO_PAD: Inset = { x: 0, y: 0 };

/**
 * How far in from a canvas of this size the frame's inside starts.
 *
 * The margin plus the line when a rule is drawn; the margin alone with
 * none, since the line's cells are then the art's, as the mask has it.
 * The margin is the plate's, cut back as a crop to this size would cut
 * it. Nothing with the frame off, or one too big for the canvas to have
 * an inside, which is a frame that draws nothing.
 */
export function framePad(plate: Plate, width: number, height: number): Inset {
  if (!plate.frame.enabled) return NO_PAD;
  const inset = {
    x: Math.min(plate.frame.inset.x, Math.floor(Math.max(0, width - 2) / 2)),
    y: Math.min(plate.frame.inset.y, Math.floor(Math.max(0, height - 2) / 2)),
  };
  if (!borderRect(width, height, inset)) return NO_PAD;
  const line = hasRule(plate.frame.border) ? 1 : 0;
  const pad = { x: inset.x + line, y: inset.y + line };
  const roomy = width - pad.x * 2 >= MIN_DIMENSION && height - pad.y * 2 >= MIN_DIMENSION;
  return roomy ? pad : NO_PAD;
}

/**
 * Where the frame's inside would fall on the canvas a crop leaves, or
 * null with no frame to show. What the crop frame draws faintly inside
 * itself, so the framing is judged against the frame as well as the art.
 */
export function framedInside(rect: Rect, plate: Plate): Rect | null {
  const pad = framePad(plate, rect.width, rect.height);
  if (pad.x === 0 && pad.y === 0) return null;
  return {
    x: rect.x + pad.x,
    y: rect.y + pad.y,
    width: rect.width - pad.x * 2,
    height: rect.height - pad.y * 2,
  };
}

/**
 * The canvas that lays the plate's frame round an area, so the area
 * comes out as the frame's inside. What Crop to Content and Crop to
 * Selection crop to; with the frame off, the area itself.
 */
export function framedCanvas(area: Rect, plate: Plate): Rect {
  if (!plate.frame.enabled) return area;
  const line = hasRule(plate.frame.border) ? 1 : 0;
  const pad = { x: plate.frame.inset.x + line, y: plate.frame.inset.y + line };
  return {
    x: area.x - pad.x,
    y: area.y - pad.y,
    width: area.width + pad.x * 2,
    height: area.height + pad.y * 2,
  };
}

/**
 * The smallest canvas a crop may leave.
 *
 * With the plate's frame on, the one that still holds it: the margin as
 * it is set, the line when a rule is drawn, and a cell of inside for the
 * art. Anything smaller and the crop would have to cut the margin back
 * to fit, which is a setting changed by a tool that never showed it.
 * Never more than the canvas as it stands, so a plate already at its
 * frame's limit can still be cropped to itself.
 */
export function minCropSize(plate: Plate): Size {
  if (!plate.frame.enabled) return MIN_SIZE;
  const line = hasRule(plate.frame.border) ? 1 : 0;
  const { inset } = plate.frame;
  // Two cells past the margin is what the margin's own clamp asks for
  // (`clampInset`), rule or no rule.
  const side = (margin: number) => Math.max(margin * 2 + 2, (margin + line) * 2 + MIN_DIMENSION);
  return {
    width: Math.min(plate.width, side(inset.x)),
    height: Math.min(plate.height, side(inset.y)),
  };
}

/**
 * Whether applying this frame would leave a different canvas.
 *
 * What Apply is enabled by. A frame sitting exactly on the plate's edges
 * has nothing to do, and letting it through would push an undo step that
 * changes nothing -- which is worse than a disabled button, because it is
 * a disabled button you cannot see.
 */
export function cropChangesCanvas(rect: Rect, width: number, height: number): boolean {
  return rect.x !== 0 || rect.y !== 0 || rect.width !== width || rect.height !== height;
}

/**
 * The frame after a drag of this far, measured from where it began.
 *
 * From the frame as it stood when the press landed rather than from the
 * frame as it stands now, so a drag that doubles back lands exactly where
 * it started.
 *
 * An edge dragged past its opposite flips the frame rather than collapsing
 * it, which is what the normalising does: the two edges are a pair of
 * coordinates, and a rectangle is whatever lies between them.
 *
 * No side goes under `min`, which is the plate's `minCropSize`.
 */
export function moveCropFrame(
  origin: Rect,
  grip: CropGrip,
  dx: number,
  dy: number,
  proportional = false,
  min: Size = MIN_SIZE,
): Rect {
  if (grip === "move") return { ...origin, x: origin.x + dx, y: origin.y + dy };

  let left = origin.x;
  let top = origin.y;
  let right = origin.x + origin.width;
  let bottom = origin.y + origin.height;
  if (grip.includes("w")) left += dx;
  if (grip.includes("e")) right += dx;
  if (grip.includes("n")) top += dy;
  if (grip.includes("s")) bottom += dy;

  const clamped = clampFrame(
    {
      x: Math.min(left, right),
      y: Math.min(top, bottom),
      width: Math.abs(right - left),
      height: Math.abs(bottom - top),
    },
    min,
  );
  // A side cut short by the limits is cut on the edge in hand. The edge
  // across from it was not touched, and pinning the frame's corner
  // instead would have the west or north handle push the opposite edge
  // out once the frame is as big as it may be.
  const rect = {
    ...clamped,
    x: grip.includes("w")
      ? fromFixedEdge(right, left, clamped.width)
      : fromFixedEdge(left, right, clamped.width),
    y: grip.includes("n")
      ? fromFixedEdge(bottom, top, clamped.height)
      : fromFixedEdge(top, bottom, clamped.height),
  };
  return proportional && isCorner(grip) ? keepProportion(rect, origin, grip, min) : rect;
}

/**
 * Where a side this long starts, given the edge that stays and the one
 * being dragged: the dragged edge may have been carried past the other,
 * flipping which end of the side it is.
 */
function fromFixedEdge(fixed: number, moving: number, size: number): number {
  return moving < fixed ? fixed - size : fixed;
}

/**
 * The frame at a typed size, its top-left corner where it was.
 *
 * Typing a size has to grow from somewhere, and the top-left is what the
 * Document panel's size fields and the Canvas Size dialog anchor at too.
 * The handles are there for anything else.
 */
export function resizeCropFrame(
  rect: Rect,
  width: number,
  height: number,
  min: Size = MIN_SIZE,
): Rect {
  return clampFrame({ x: rect.x, y: rect.y, width, height }, min);
}

/** The four two-letter grips, which are the ones that move both axes. */
function isCorner(grip: CropGrip): grip is CropHandle {
  return grip.length === 2;
}

function clampFrame(rect: Rect, min: Size): Rect {
  const width = clampSide(rect.width, MAX_WIDTH, min.width);
  return {
    x: rect.x,
    y: rect.y,
    width,
    height: clampSide(rect.height, maxHeightFor(width), min.height),
  };
}

function clampSide(value: number, max: number, min = MIN_DIMENSION): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Hold the frame's shape while a corner is dragged, which is what shift
 * does.
 *
 * The proportion is the one the frame already had, in cells -- and since
 * every cell on the plate is the same size, a proportion held in cells is
 * held on screen too. Whichever axis was dragged furthest out of true
 * governs, and the corner opposite the one in hand stays where it is.
 */
function keepProportion(rect: Rect, origin: Rect, grip: CropHandle, min: Size): Rect {
  const ratio = origin.width / origin.height;
  const wide = rect.width / rect.height > ratio;
  let width = clampSide(wide ? rect.width : rect.height * ratio, MAX_WIDTH);
  let height = clampSide(wide ? rect.width / ratio : rect.height, MAX_HEIGHT);
  // Too small for the plate's frame: grow both sides together, for the
  // same reason.
  if (width < min.width || height < min.height) {
    const scale = Math.max(min.width / width, min.height / height);
    width = clampSide(Math.ceil(width * scale), MAX_WIDTH, min.width);
    height = clampSide(Math.ceil(height * scale), MAX_HEIGHT, min.height);
  }
  // Too many cells: shrink both sides together, so the shape still holds.
  if (width * height > MAX_CELLS) {
    const scale = Math.sqrt(MAX_CELLS / (width * height));
    width = clampSide(Math.floor(width * scale), MAX_WIDTH);
    height = clampSide(Math.floor(height * scale), maxHeightFor(width));
  }

  // The fixed corner is the one diagonally across from the handle, which
  // is the corner of the frame as it was before this drag touched it.
  const anchorX = grip.includes("w") ? origin.x + origin.width : origin.x;
  const anchorY = grip.includes("n") ? origin.y + origin.height : origin.y;
  return {
    x: grip.includes("w") ? anchorX - width : anchorX,
    y: grip.includes("n") ? anchorY - height : anchorY,
    width,
    height,
  };
}

/** The CSS cursor for a grip, so the pointer says what it would take hold of. */
export function cropCursor(grip: CropHandle | "move" | null): string {
  switch (grip) {
    case "nw":
    case "se":
      return "nwse-resize";
    case "ne":
    case "sw":
      return "nesw-resize";
    case "n":
    case "s":
      return "ns-resize";
    case "e":
    case "w":
      return "ew-resize";
    case "move":
      return "move";
    default:
      // Out past the frame, where a press does nothing. A crosshair here
      // would promise a gesture that is no longer offered.
      return "default";
  }
}
