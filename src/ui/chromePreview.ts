/**
 * TEMPORARY: a hidden switch for a lit top edge on dark's sidebar band,
 * to judge live until it is decided (an open issue in CLAUDE.md).
 *
 * Ctrl+Alt+Shift+L draws a line of `--line-rule-strong` along the top of
 * the expanded sidebar switch in dark, as a panel's top edge is, and
 * takes it away again. The status bar names the result, and it is
 * remembered. All it does is set `data-band-edge` on the root, which the
 * last block of styles.css keys off.
 *
 * Installed when the module loads, as appearancePreview.ts is, so the
 * stored choice is on before the first paint and the key is heard before
 * the editor's.
 */

const EDGES = ["none", "lit"] as const;
type BandEdge = (typeof EDGES)[number];
const STORAGE_KEY = "chromePreview";

function load(): BandEdge {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { bandEdge?: unknown };
    return EDGES.includes(stored.bandEdge as BandEdge) ? (stored.bandEdge as BandEdge) : "lit";
  } catch {
    return "lit";
  }
}

let bandEdge = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.bandEdge = bandEdge;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ bandEdge }));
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
  bandEdge = bandEdge === "lit" ? "none" : "lit";
  event.preventDefault();
  event.stopImmediatePropagation();
  apply();
  say(
    `Sidebar band (dark): ${bandEdge === "lit" ? "lit top edge" : "no edge"}. Ctrl+Alt+Shift+L for the other`,
  );
}

if (typeof window !== "undefined") {
  apply();
  window.addEventListener("keydown", onKey, true);
  // A hot reload of this file would leave the old listener in place.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
