/**
 * TEMPORARY: a hidden switch between the light and dark appearance, to
 * judge the dark one live before it has a setting (see
 * docs/design/dark-appearance.md).
 *
 * Ctrl+Alt+D switches light and dark. Ctrl+Alt+Shift+D switches dark's
 * character wells (the character grid, the selected character, the
 * magnifier, the status bar's character, the hotkey keys) between
 * following the chrome and black on white, as the canvas draws them,
 * until one is picked. Ctrl+Alt+L steps how a latched button looks in
 * dark: blue, blue tools with the rest lighter, a lighter face, pressed
 * in, or a dark dither. The status
 * bar names the result, and it is remembered. All it does is set
 * `data-appearance`, `data-character-wells` and `data-dark-latch` on the
 * root, which is what the rules in styles.css key off.
 *
 * Installed when the module loads rather than in an effect, so the stored
 * appearance is on before the first paint and the keys are heard before
 * the editor's: on Windows and Linux, Accel+D is Ctrl+D.
 */

import { announceAppearanceChange } from "@/ui/appearanceChange";

type Appearance = "light" | "dark";
/** Dark's character wells: dark with the chrome, or black on white. */
type Wells = "chrome" | "paper";
/** How a latched button looks in dark, in the order Ctrl+Alt+L steps. */
const LATCHES = ["blue", "mixed", "lit", "well", "dither"] as const;
type Latch = (typeof LATCHES)[number];
const LATCH_NAMES: Record<Latch, string> = {
  blue: "blue",
  mixed: "blue tools, lighter elsewhere",
  lit: "lighter face",
  well: "pressed in",
  dither: "dark dither",
};

const STORAGE_KEY = "appearancePreview";

interface Stored {
  appearance: Appearance;
  wells: Wells;
  latch: Latch;
}

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<Stored>;
    return {
      appearance: stored.appearance === "dark" ? "dark" : "light",
      wells: stored.wells === "paper" ? "paper" : "chrome",
      latch: LATCHES.includes(stored.latch as Latch) ? (stored.latch as Latch) : "blue",
    };
  } catch {
    return { appearance: "light", wells: "chrome", latch: "blue" };
  }
}

let state = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.appearance = state.appearance;
  document.documentElement.dataset.characterWells = state.wells;
  document.documentElement.dataset.darkLatch = state.latch;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

function describe(): string {
  const wells = state.wells === "paper" ? "black on white" : "dark";
  const now =
    state.appearance === "dark"
      ? `Dark, character wells ${wells}, latched ${LATCH_NAMES[state.latch]}`
      : "Light";
  return `Appearance: ${now}. Ctrl+Alt+D for light or dark, Ctrl+Alt+Shift+D for the wells, Ctrl+Alt+L for latched buttons`;
}

/** Where the status bar's message goes, once the store is there. */
export function sayAppearanceWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function onKey(event: KeyboardEvent): void {
  if (!event.ctrlKey || !event.altKey || event.metaKey) return;
  if (event.code === "KeyL" && !event.shiftKey) {
    const next = LATCHES[(LATCHES.indexOf(state.latch) + 1) % LATCHES.length] ?? "blue";
    state = { ...state, appearance: "dark", latch: next };
  } else if (event.code !== "KeyD") {
    return;
  } else if (event.shiftKey) {
    state = { ...state, appearance: "dark", wells: state.wells === "paper" ? "chrome" : "paper" };
  } else {
    state = { ...state, appearance: state.appearance === "dark" ? "light" : "dark" };
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  apply();
  announceAppearanceChange();
  say(describe());
}

if (typeof window !== "undefined") {
  apply();
  window.addEventListener("keydown", onKey, true);
  // A hot reload of this file would leave the old listener in place, ahead
  // of the new one, and it stops the key from reaching it.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
