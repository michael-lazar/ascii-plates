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

/**
 * Where a panel sits before it has been anywhere.
 *
 * The corner, which is never where one is actually dropped: the first
 * float measures the panel in the column and asks for that spot instead,
 * so this is only what a layout read back from a stale preferences file
 * falls through to.
 */
export function defaultPlacement(): PanelPlacement {
  return { floating: false, x: 0, y: 0, z: 0 };
}

/** Every panel docked, which is how the sidebar has always looked. */
export function defaultPanelLayout(): PanelLayout {
  return Object.fromEntries(PANEL_IDS.map((id) => [id, defaultPlacement()])) as PanelLayout;
}

/** The column's stacking order before anyone has rearranged it. */
export function defaultPanelOrder(): PanelId[] {
  return [...PANEL_IDS];
}

/**
 * Move a panel to just above another, or to the foot when `before` is null.
 *
 * The order holds every panel, floating ones included, so a panel keeps its
 * place in the column for as long as it is out and goes back to it when the
 * dock button -- rather than a drop at a particular height -- puts it back.
 */
export function reorder(order: PanelId[], id: PanelId, before: PanelId | null): PanelId[] {
  const rest = order.filter((other) => other !== id);
  const at = before === null ? -1 : rest.indexOf(before);
  return at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)];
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
