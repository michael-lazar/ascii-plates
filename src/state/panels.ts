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
 * Below this width the sidebar starts collapsed.
 *
 * An iPad in portrait is 744 to 834 wide, and with the sidebar open it
 * took two fifths of that, leaving the canvas about 400 pixels. Collapsed,
 * the panels are a strip of names whose panels float over the canvas when
 * pressed, and every tool's options and all twelve hotkeys still fit.
 * `useNarrowWindow` keeps it so as the window changes.
 */
export const NARROW_WIDTH = 900;

/** Whether the window is narrower than the sidebar is left open for. */
export function isNarrowWindow(): boolean {
  return typeof window !== "undefined" && window.innerWidth < NARROW_WIDTH;
}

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
