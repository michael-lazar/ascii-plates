/**
 * TEMPORARY: a hidden switch between the light and dark appearance, to
 * judge the dark one live before it has a setting (see
 * docs/design/dark-appearance.md).
 *
 * Ctrl+Alt+D switches light and dark; Ctrl+Alt+Shift+D steps through the
 * three dark greys tried in the Dark Chrome artifact
 * (https://claude.ai/artifact/9rEkUHyWf4pWi9Q57gaTk3). The status bar
 * names the result, and it is remembered. All it does is set
 * `data-appearance` (and `data-dark-greys`) on the root, which is what the
 * tokens in styles.css key off and what the real setting will set.
 *
 * Installed when the module loads rather than in an effect, so the stored
 * appearance is on before the first paint and the keys are heard before
 * the editor's: on Windows and Linux, Accel+D is Ctrl+D.
 */

import { announceAppearanceChange } from "@/ui/appearanceChange";

type Appearance = "light" | "dark";

/** The dark greys, as styles.css names them. */
const GREYS = ["charcoal", "graphite", "near-black"] as const;
type Greys = (typeof GREYS)[number];

const GREY_NAMES: Record<Greys, string> = {
  charcoal: "Charcoal",
  graphite: "Graphite",
  "near-black": "Near-black",
};

const STORAGE_KEY = "appearancePreview";

interface Stored {
  appearance: Appearance;
  greys: Greys;
}

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<Stored>;
    return {
      appearance: stored.appearance === "dark" ? "dark" : "light",
      greys: GREYS.includes(stored.greys as Greys) ? (stored.greys as Greys) : "charcoal",
    };
  } catch {
    return { appearance: "light", greys: "charcoal" };
  }
}

let state = load();
let say: (message: string) => void = () => {};

function apply(): void {
  const root = document.documentElement;
  root.dataset.appearance = state.appearance;
  root.dataset.darkGreys = state.greys;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

function describe(): string {
  const now = state.appearance === "dark" ? `Dark, ${GREY_NAMES[state.greys]} greys` : "Light";
  return `Appearance: ${now}. Ctrl+Alt+D for light or dark, Ctrl+Alt+Shift+D for the greys`;
}

/** Where the status bar's message goes, once the store is there. */
export function sayAppearanceWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function onKey(event: KeyboardEvent): void {
  if (event.code !== "KeyD" || !event.ctrlKey || !event.altKey || event.metaKey) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.shiftKey) {
    const next = GREYS[(GREYS.indexOf(state.greys) + 1) % GREYS.length] ?? "charcoal";
    state = { appearance: "dark", greys: next };
  } else {
    state = { ...state, appearance: state.appearance === "dark" ? "light" : "dark" };
  }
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
