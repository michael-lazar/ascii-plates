/**
 * The shortcuts the browser build moves, because a browser keeps them.
 *
 * The desktop keys stay as they are. In a browser, a few of them open a
 * window, switch tabs or do something else of the browser's own before
 * the page ever hears of them, so the web build binds those with Alt
 * added, as VS Code's web build does, and its menu and tooltips show that
 * key. One set for every browser, though each keeps a different few:
 *
 * - Cmd+N and Cmd+Shift+N open windows everywhere; Cmd+E opens one in
 *   Chromium; Cmd+Shift+P opens a private window in Firefox.
 * - Safari keeps Cmd+1 to Cmd+9 for its tabs, Cmd+, for its settings and
 *   Cmd+O for its own Open.
 *
 * Zoom is left to the browser altogether: Cmd+Plus, Cmd+Minus and Cmd+0
 * zoom the page there, and the canvas zooms with the wheel and a pinch.
 *
 * A moved key the browser does pass on still works as on the desktop, so
 * Cmd+O in Chrome opens the app's Open rather than Chrome's.
 *
 * Every accelerator the chrome shows -- a menu item, a tooltip, the
 * chord a button sinks on -- is written through `accelLabel` and
 * `accelChord`, moved or not, so moving one more is a line here. The
 * desktop's native menu has its own list, in electron/menu.ts.
 */

import { ACCEL } from "@/ui/dom";

/** A desktop chord after the accelerator, to the browser's, or null for none at all. */
const MOVED: Readonly<Record<string, string | null>> = {
  N: "Alt+N",
  "Shift+N": "Alt+Shift+N",
  O: "Alt+O",
  ",": "Alt+,",
  E: "Alt+E",
  "Shift+P": "Alt+Shift+P",
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [String(n), `Alt+${n}`])),
  "=": null,
  "-": null,
  "0": null,
};

function inBrowser(): boolean {
  return typeof window !== "undefined" && window.asciiPlates === undefined;
}

/**
 * The keys after the accelerator as this build binds them: `keys` on the
 * desktop, the moved ones in a browser, or null where there is no key.
 */
export function accelKeys(keys: string): string | null {
  if (!inBrowser() || !(keys in MOVED)) return keys;
  return MOVED[keys] ?? null;
}

/** The shortcut as the chrome writes it, `Cmd+Alt+N`, or undefined where there is none. */
export function accelLabel(keys: string): string | undefined {
  const bound = accelKeys(keys);
  return bound === null ? undefined : `${ACCEL}+${bound}`;
}

/** The chord a button's `data-shortcut` takes, so it sinks while the key is held. */
export function accelChord(keys: string): string | undefined {
  const bound = accelKeys(keys);
  return bound === null ? undefined : `Accel+${bound}`;
}

/** The key's name as a chord writes it, by its place on the keyboard where Alt is held. */
export function keyOfEvent(event: KeyboardEvent): string {
  // On a Mac, Option turns the key into another character: Option+N is
  // a dead key, Option+1 is ¡. Where it is held, the key's place says
  // which it was.
  if (event.altKey) {
    const letter = /^Key([A-Z])$/.exec(event.code);
    if (letter) return letter[1]!;
    const digit = /^Digit(\d)$/.exec(event.code);
    if (digit) return digit[1]!;
    if (event.code === "Comma") return ",";
  }
  // Shift turns = into + on most keyboards, and zoom in is either.
  const key = event.key === "+" ? "=" : event.key;
  return key.length === 1 ? key.toUpperCase() : key;
}

/** What a press means in a browser, for the shortcuts this file moves. */
export type WebPress =
  /** Not one of these. */
  | null
  /** One the browser build leaves to the browser: do nothing with it. */
  | "browser"
  /** A moved one, as the desktop key it stands for, lowercased as `event.key` would be. */
  | { key: string };

/** Read an accelerator press in the browser build. Null on the desktop. */
export function webPress(event: KeyboardEvent): WebPress {
  if (!inBrowser() || !(event.metaKey || event.ctrlKey)) return null;
  const key = keyOfEvent(event);
  const shift = event.shiftKey ? "Shift+" : "";
  if (event.altKey) {
    const pressed = `Alt+${shift}${key}`;
    for (const [desktop, web] of Object.entries(MOVED)) {
      if (web === pressed) return { key: desktop.replace("Shift+", "").toLowerCase() };
    }
    return null;
  }
  return MOVED[`${shift}${key}`] === null || MOVED[key] === null ? "browser" : null;
}
