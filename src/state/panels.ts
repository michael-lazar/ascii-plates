/**
 * Where the sidebar's panels are.
 *
 * A panel is either docked -- stacked in the column, in the fixed order
 * `PANEL_IDS` gives -- or floating, loose over the canvas at a point it
 * remembers. The column needs no arithmetic: the panels render in order
 * and the docked ones are simply the ones that render in place. All that
 * is held here is the floating stack, which does.
 */

import { PANEL_IDS, type PanelId, type PanelLayout, type PanelPlacement } from "@/state/types";

/** An edge or a corner a window is resized by, as compass points. */
export const RESIZE_HANDLES = ["n", "s", "e", "w", "nw", "ne", "sw", "se"] as const;
export type ResizeHandle = (typeof RESIZE_HANDLES)[number];

/**
 * Where a panel sits before it has been anywhere.
 *
 * The corner, which is never where one is actually dropped: the first
 * float measures the panel in the column and asks for that spot instead,
 * so this is only what a layout read back from a stale preferences file
 * falls through to.
 */
export function defaultPlacement(): PanelPlacement {
  return { floating: false, x: 0, y: 0, z: 0, growX: 0, growY: 0 };
}

/** Every panel docked, which is how the sidebar has always looked. */
export function defaultPanelLayout(): PanelLayout {
  return Object.fromEntries(PANEL_IDS.map((id) => [id, defaultPlacement()])) as PanelLayout;
}

/**
 * Renumber the floating stack, optionally bringing one panel to the front.
 *
 * Counting a z upwards forever would work on its own, but the number is
 * added to a z-index and there is a modal above these at 50. Renumbering
 * 0..n-1 on every change keeps the ladder as short as the number of panels
 * that are actually out, so it cannot climb into anything.
 *
 * Passing null for `front` leaves the order alone and only closes the gap
 * a docked panel left behind.
 */
export function restack(panels: PanelLayout, front: PanelId | null): PanelLayout {
  const behind = PANEL_IDS.filter((id) => panels[id].floating && id !== front).sort(
    (a, b) => panels[a].z - panels[b].z,
  );
  const order = front !== null && panels[front].floating ? [...behind, front] : behind;

  const next = { ...panels };
  order.forEach((id, index) => {
    if (next[id].z !== index) next[id] = { ...next[id], z: index };
  });
  return next;
}

/** The part of a placement a resize changes. */
export type PanelSize = Pick<PanelPlacement, "x" | "y" | "growX" | "growY">;

/**
 * Where a floating panel's corner is, and how far it has grown, part way
 * through a resize by one of its edges or corners.
 *
 * It grows in whole steps -- a column of characters across, a row down --
 * so the grid always holds whole cells, and never below its docked size,
 * which is the size everything in it is laid out for. A held edge goes no
 * further than the app window's, and the edge across from it stays put.
 * A panel already hanging off the window is not made smaller for it. `top`
 * is the height of a title bar the page draws, which its top edge stops at.
 */
export function resizePanel(
  start: PanelSize,
  box: { left: number; top: number; right: number; bottom: number },
  handle: ResizeHandle,
  dx: number,
  dy: number,
  room: { width: number; height: number; top?: number },
  step: { x: number; y: number },
): PanelSize {
  const east = handle.includes("e");
  const west = handle.includes("w");
  const north = handle.includes("n");
  const south = handle.includes("s");
  const grow = (from: number, by: number, space: number, size: number) => {
    const most = Math.max(from, Math.floor((from + space) / size) * size);
    return Math.max(0, Math.min(most, Math.round((from + by) / size) * size));
  };
  const growX = east
    ? grow(start.growX, dx, room.width - box.right, step.x)
    : west
      ? grow(start.growX, -dx, box.left, step.x)
      : start.growX;
  const growY = south
    ? grow(start.growY, dy, room.height - box.bottom, step.y)
    : north
      ? grow(start.growY, -dy, box.top - (room.top ?? 0), step.y)
      : start.growY;
  return {
    x: west ? start.x - (growX - start.growX) : start.x,
    y: north ? start.y - (growY - start.growY) : start.y,
    growX,
    growY,
  };
}
