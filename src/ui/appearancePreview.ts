/**
 * TEMPORARY: a hidden switch for the character wells, to judge them live
 * until one is picked (an open issue in CLAUDE.md).
 *
 * Ctrl+Alt+Shift+D steps the character wells (the character grid, the
 * selected character, the magnifier, the status bar's character, the
 * hotkey keys) through following the chrome, black on white as the
 * canvas draws them, and following the chrome with the hotkey keys in the
 * brush's foreground and background (in light too). The status bar names
 * the result, and it is remembered. All it does is set
 * `data-character-wells` on the root, which is what the rules in
 * styles.css key off. Light and dark are Appearance in Settings now
 * (appearance.ts), which is where Ctrl+Alt+D's switch went.
 *
 * Installed when the module loads rather than in an effect, so the stored
 * choice is on before the first paint and the key is heard before the
 * editor's.
 */

/**
 * The character wells, in the order Ctrl+Alt+Shift+D steps: with the
 * chrome, black on white, or with the chrome but the hotkey keys in the
 * brush's colours.
 */
const WELLS = ["chrome", "paper", "brush"] as const;
type Wells = (typeof WELLS)[number];
const WELLS_NAMES: Record<Wells, string> = {
  chrome: "with the chrome",
  paper: "black on white",
  brush: "with the chrome, hotkeys in the brush's colours",
};
const STORAGE_KEY = "appearancePreview";

function load(): Wells {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { wells?: unknown };
    return WELLS.includes(stored.wells as Wells) ? (stored.wells as Wells) : "chrome";
  } catch {
    return "chrome";
  }
}

let wells = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.characterWells = wells;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wells }));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

/** Where the status bar's message goes, once the store is there. */
export function sayAppearanceWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function onKey(event: KeyboardEvent): void {
  if (!event.ctrlKey || !event.altKey || !event.shiftKey || event.metaKey) return;
  if (event.code !== "KeyD") return;
  wells = WELLS[(WELLS.indexOf(wells) + 1) % WELLS.length] ?? "chrome";
  event.preventDefault();
  event.stopImmediatePropagation();
  apply();
  say(`Character wells: ${WELLS_NAMES[wells]}. Ctrl+Alt+Shift+D for the next`);
}

if (typeof window !== "undefined") {
  apply();
  window.addEventListener("keydown", onKey, true);
  // A hot reload of this file would leave the old listener in place, ahead
  // of the new one, and it stops the key from reaching it.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
