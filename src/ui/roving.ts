/**
 * One tab stop for a group of controls, and the arrow keys inside it.
 *
 * A grid of swatches was a tab stop per swatch, so getting past the
 * Colors panel took forty presses of Tab. Grouped, Tab enters on the one
 * that is chosen and leaves on the next press; the arrows move between
 * them, Home and End go to the ends. Left and Right go in order. Up and
 * Down go to the nearest control in the row above or below, found by
 * where they are drawn, so a group can mix a grid of swatches with a
 * wider button under it.
 */

import { useState } from "react";

/** Marks the controls in a group, in the order the arrows take them. */
const ROVING_ATTR = "data-roving";

export interface Roving {
  /** What the control at this place in the group is given. */
  item(index: number): { tabIndex: number; "data-roving": string; onFocus: () => void };
  /** What the element around the group is given. */
  group: {
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
    onBlur: (event: React.FocusEvent<HTMLElement>) => void;
  };
}

/** The nearest control in the row above (-1) or below (1), by where it is drawn. */
function nearestInRow(items: HTMLElement[], from: number, way: -1 | 1): number {
  const here = items[from]!.getBoundingClientRect();
  const centre = here.left + here.width / 2;
  let best = -1;
  let bestRow = way < 0 ? -Infinity : Infinity;
  let bestDistance = Infinity;
  items.forEach((item, index) => {
    const box = item.getBoundingClientRect();
    // A row is told by its top; anything not wholly past this one is not in another.
    const beyond = way < 0 ? box.bottom <= here.top + 1 : box.top >= here.bottom - 1;
    if (index === from || !beyond) return;
    const distance = Math.abs(box.left + box.width / 2 - centre);
    const nearer = way < 0 ? box.top > bestRow : box.top < bestRow;
    if (nearer || (box.top === bestRow && distance < bestDistance)) {
      best = index;
      bestRow = box.top;
      bestDistance = distance;
    }
  });
  return best;
}

/**
 * A group of `count` controls. The tab stop is the one last focused while
 * the focus is in the group, and otherwise `preferred`: the one chosen.
 */
export function useRoving(count: number, preferred = 0): Roving {
  const [current, setCurrent] = useState<number | null>(null);
  const stop = current !== null && current < count ? current : Math.min(preferred, count - 1);

  return {
    item: (index) => ({
      tabIndex: index === Math.max(0, stop) ? 0 : -1,
      [ROVING_ATTR]: "",
      onFocus: () => {
        setCurrent(index);
      },
    }),
    group: {
      onKeyDown: (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const items = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(`[${ROVING_ATTR}]`),
        ].filter((item) => !(item as HTMLButtonElement).disabled);
        const from = items.indexOf(event.target as HTMLElement);
        if (from < 0) return;
        let to: number;
        switch (event.key) {
          case "ArrowLeft":
            to = from - 1;
            break;
          case "ArrowRight":
            to = from + 1;
            break;
          case "ArrowUp":
            to = nearestInRow(items, from, -1);
            break;
          case "ArrowDown":
            to = nearestInRow(items, from, 1);
            break;
          case "Home":
            to = 0;
            break;
          case "End":
            to = items.length - 1;
            break;
          default:
            return;
        }
        // Taken even at an edge, so the key never falls through to the
        // window and moves the text cursor instead.
        event.preventDefault();
        event.stopPropagation();
        items[to]?.focus();
      },
      onBlur: (event) => {
        // Left for somewhere outside: Tab comes back in on the chosen one.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setCurrent(null);
      },
    },
  };
}
