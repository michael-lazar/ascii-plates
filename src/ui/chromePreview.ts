/**
 * TEMPORARY: a hidden switch for how dark parts the top bars from the
 * sidebar, to judge live until it is decided (an open issue in
 * CLAUDE.md).
 *
 * Ctrl+Alt+Shift+L switches between the sidebar's switch as a band in
 * the title bars' grey, and the options bar's seam drawn again (a lit
 * hairline across the window) with the switch flat. The status bar names
 * the result, and it is remembered. All it does is set `data-dark-head`
 * on the root, which the last block of styles.css keys off.
 *
 * Installed when the module loads, as appearancePreview.ts is, so the
 * stored choice is on before the first paint and the key is heard before
 * the editor's.
 */

const HEADS = ["band", "rule"] as const;
type DarkHead = (typeof HEADS)[number];
const HEAD_NAMES: Record<DarkHead, string> = {
  band: "the sidebar's switch as a band",
  rule: "a hairline under the options bar, the switch flat",
};
const STORAGE_KEY = "chromePreview";

function load(): DarkHead {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { darkHead?: unknown };
    return HEADS.includes(stored.darkHead as DarkHead) ? (stored.darkHead as DarkHead) : "rule";
  } catch {
    return "rule";
  }
}

let darkHead = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.darkHead = darkHead;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ darkHead }));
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
  if (event.code !== "KeyL") return;
  darkHead = darkHead === "band" ? "rule" : "band";
  event.preventDefault();
  event.stopImmediatePropagation();
  apply();
  say(`Dark: ${HEAD_NAMES[darkHead]}. Ctrl+Alt+Shift+L for the other`);
}

if (typeof window !== "undefined") {
  apply();
  window.addEventListener("keydown", onKey, true);
  // A hot reload of this file would leave the old listener in place.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
