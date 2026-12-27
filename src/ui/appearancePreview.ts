/**
 * TEMPORARY: a hidden switch between the light and dark appearance, to
 * judge the dark one live before it has a setting (see
 * docs/design/dark-appearance.md).
 *
 * Ctrl+Alt+D switches light and dark. Ctrl+Alt+Shift+D switches dark's
 * character wells (the character grid, the selected character, the
 * magnifier, the status bar's character, the hotkey keys) between
 * following the chrome and black on white, as the canvas draws them,
 * until one is picked. Ctrl+Alt+T steps the strength of dark's blue tint
 * (its OKLCH chroma), from neutral to 0.030. Ctrl+Alt+L steps how a
 * latched button looks in dark: blue, a lighter face, pressed in, or a
 * dark dither. The status bar names the result, and it is remembered. All
 * it does is set `data-appearance`, `data-character-wells`,
 * `data-dark-tint` and `data-dark-latch` on the root, which is what the
 * rules in styles.css key off.
 *
 * Installed when the module loads rather than in an effect, so the stored
 * appearance is on before the first paint and the keys are heard before
 * the editor's: on Windows and Linux, Accel+D is Ctrl+D.
 */

import { announceAppearanceChange } from "@/ui/appearanceChange";

type Appearance = "light" | "dark";
/** Dark's character wells: dark with the chrome, or black on white. */
type Wells = "chrome" | "paper";
/** The chroma of dark's tint, in thousandths: neutral, then least to most. */
const TINTS = ["0", "10", "15", "20", "25", "30"] as const;
type Tint = (typeof TINTS)[number];
/** How a latched button looks in dark, in the order Ctrl+Alt+L steps. */
const LATCHES = ["blue", "lit", "well", "dither"] as const;
type Latch = (typeof LATCHES)[number];
const LATCH_NAMES: Record<Latch, string> = {
  blue: "blue",
  lit: "lighter face",
  well: "pressed in",
  dither: "dark dither",
};

const STORAGE_KEY = "appearancePreview";

interface Stored {
  appearance: Appearance;
  wells: Wells;
  tint: Tint;
  latch: Latch;
}

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<Stored>;
    return {
      appearance: stored.appearance === "dark" ? "dark" : "light",
      wells: stored.wells === "paper" ? "paper" : "chrome",
      tint: TINTS.includes(stored.tint as Tint) ? (stored.tint as Tint) : "20",
      latch: LATCHES.includes(stored.latch as Latch) ? (stored.latch as Latch) : "blue",
    };
  } catch {
    return { appearance: "light", wells: "chrome", tint: "20", latch: "blue" };
  }
}

let state = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.appearance = state.appearance;
  document.documentElement.dataset.characterWells = state.wells;
  document.documentElement.dataset.darkTint = state.tint;
  document.documentElement.dataset.darkLatch = state.latch;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

function tintName(tint: Tint): string {
  return tint === "0" ? "neutral greys" : `tint 0.${tint.padStart(3, "0")}`;
}

function describe(): string {
  const wells = state.wells === "paper" ? "black on white" : "dark";
  const now =
    state.appearance === "dark"
      ? `Dark, ${tintName(state.tint)}, character wells ${wells}, latched ${LATCH_NAMES[state.latch]}`
      : "Light";
  return `Appearance: ${now}. Ctrl+Alt+D for light or dark, Ctrl+Alt+Shift+D for the wells, Ctrl+Alt+T for the tint, Ctrl+Alt+L for latched buttons`;
}

/** Where the status bar's message goes, once the store is there. */
export function sayAppearanceWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function onKey(event: KeyboardEvent): void {
  if (!event.ctrlKey || !event.altKey || event.metaKey) return;
  if (event.code === "KeyT" && !event.shiftKey) {
    const next = TINTS[(TINTS.indexOf(state.tint) + 1) % TINTS.length] ?? "20";
    state = { ...state, appearance: "dark", tint: next };
  } else if (event.code === "KeyL" && !event.shiftKey) {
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
