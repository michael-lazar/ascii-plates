/**
 * TEMPORARY: a hidden switch for the title bars' grooves in light, to
 * judge live until it is decided (an open issue in CLAUDE.md).
 *
 * Ctrl+Alt+Shift+G takes the grooves out of the title bars (between the
 * grip and the buttons, and between two buttons) and puts them back.
 * Dark has none already. The status bar names the result, and it is
 * remembered. All it does is set `data-title-grooves` on the root, which
 * the last block of styles.css keys off.
 *
 * Installed when the module loads, as appearancePreview.ts is, so the
 * stored choice is on before the first paint and the key is heard before
 * the editor's.
 */

const GROOVES = ["on", "off"] as const;
type TitleGrooves = (typeof GROOVES)[number];
const STORAGE_KEY = "chromePreview";

function load(): TitleGrooves {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      titleGrooves?: unknown;
    };
    return GROOVES.includes(stored.titleGrooves as TitleGrooves)
      ? (stored.titleGrooves as TitleGrooves)
      : "on";
  } catch {
    return "on";
  }
}

let titleGrooves = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.titleGrooves = titleGrooves;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ titleGrooves }));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

/** Where the status bar's message goes, once the store is there. */
export function sayChromeWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function onKey(event: KeyboardEvent): void {
  if (!event.ctrlKey || !event.altKey || !event.shiftKey || event.metaKey) return;
  if (event.code !== "KeyG") return;
  titleGrooves = titleGrooves === "on" ? "off" : "on";
  event.preventDefault();
  event.stopImmediatePropagation();
  apply();
  say(`Title bar grooves (light): ${titleGrooves}. Ctrl+Alt+Shift+G for the other`);
}

if (typeof window !== "undefined") {
  apply();
  window.addEventListener("keydown", onKey, true);
  // A hot reload of this file would leave the old listener in place.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
