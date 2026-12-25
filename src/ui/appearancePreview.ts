/**
 * TEMPORARY: a hidden switch between the light and dark appearance, to
 * judge the dark one live before it has a setting (see
 * docs/design/dark-appearance.md).
 *
 * Ctrl+Alt+D switches light and dark. The status bar names the result,
 * and it is remembered. All it does is set `data-appearance` on the root,
 * which is what the tokens in styles.css key off and what the real
 * setting will set.
 *
 * Installed when the module loads rather than in an effect, so the stored
 * appearance is on before the first paint and the keys are heard before
 * the editor's: on Windows and Linux, Accel+D is Ctrl+D.
 */

import { announceAppearanceChange } from "@/ui/appearanceChange";

type Appearance = "light" | "dark";

const STORAGE_KEY = "appearancePreview";

interface Stored {
  appearance: Appearance;
}

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<Stored>;
    return { appearance: stored.appearance === "dark" ? "dark" : "light" };
  } catch {
    return { appearance: "light" };
  }
}

let state = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.appearance = state.appearance;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

function describe(): string {
  const now = state.appearance === "dark" ? "Dark" : "Light";
  return `Appearance: ${now}. Ctrl+Alt+D for light or dark`;
}

/** Where the status bar's message goes, once the store is there. */
export function sayAppearanceWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function onKey(event: KeyboardEvent): void {
  if (event.code !== "KeyD" || !event.ctrlKey || !event.altKey || event.metaKey || event.shiftKey)
    return;
  event.preventDefault();
  event.stopImmediatePropagation();
  state = { appearance: state.appearance === "dark" ? "light" : "dark" };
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
