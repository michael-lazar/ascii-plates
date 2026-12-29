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
 * Ctrl+Alt+Shift+S steps how dark marks a switch that is on (the options
 * bar's toggles and segments, a latched status cell): pressed into the
 * dark, a blue outline, or a lit chip in a track (directions A, B and C
 * of https://claude.ai/artifact/URV2Xk3RSdr6QhdMmxREmv). It sets
 * `data-switches` on the root, and is also an open issue in CLAUDE.md.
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

/** How dark marks a switch that is on, in the order Ctrl+Alt+Shift+S steps. */
const SWITCHES = ["well", "outline", "chip"] as const;
type Switches = (typeof SWITCHES)[number];
const SWITCHES_NAMES: Record<Switches, string> = {
  well: "pressed into the dark (now)",
  outline: "blue outline",
  chip: "lit chip in a track",
};
const STORAGE_KEY = "appearancePreview";

function load(): { wells: Wells; switches: Switches } {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      wells?: unknown;
      switches?: unknown;
    };
    return {
      wells: WELLS.includes(stored.wells as Wells) ? (stored.wells as Wells) : "chrome",
      switches: SWITCHES.includes(stored.switches as Switches)
        ? (stored.switches as Switches)
        : "well",
    };
  } catch {
    return { wells: "chrome", switches: "well" };
  }
}

let { wells, switches } = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.characterWells = wells;
  document.documentElement.dataset.switches = switches;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wells, switches }));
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
  if (event.code === "KeyD") {
    wells = WELLS[(WELLS.indexOf(wells) + 1) % WELLS.length] ?? "chrome";
    say(`Character wells: ${WELLS_NAMES[wells]}. Ctrl+Alt+Shift+D for the next`);
  } else if (event.code === "KeyS") {
    switches = SWITCHES[(SWITCHES.indexOf(switches) + 1) % SWITCHES.length] ?? "well";
    say(`Switches in dark: ${SWITCHES_NAMES[switches]}. Ctrl+Alt+Shift+S for the next`);
  } else {
    return;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  apply();
}

if (typeof window !== "undefined") {
  apply();
  window.addEventListener("keydown", onKey, true);
  // A hot reload of this file would leave the old listener in place, ahead
  // of the new one, and it stops the key from reaching it.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
