/**
 * TEMPORARY: a hidden switch for the chrome's hairlines, to judge them
 * live until one is picked (an open issue in CLAUDE.md).
 *
 * Ctrl+Alt+Shift+L switches between today's lines and fewer of them:
 * without the seams round the canvas (the tool options' foot, the tool
 * column's right, the sidebar's left, the hotkey bar's top), the rule
 * after the tool's name and the line under the sidebar's switch. Both
 * appearances. The status bar names the result, and it is remembered.
 * All it does is set `data-lines` on the root, which the rules at the
 * end of styles.css key off. Explored in
 * https://claude.ai/artifact/BjDArPns1n7Z7JQA4yZCGF.
 *
 * Installed when the module loads, as appearancePreview.ts is, so the
 * stored choice is on before the first paint and the key is heard before
 * the editor's.
 */

const LINES = ["all", "fewer"] as const;
type Lines = (typeof LINES)[number];
const LINES_NAMES: Record<Lines, string> = {
  all: "all of them",
  fewer: "fewer (no seams round the canvas)",
};
const STORAGE_KEY = "linesPreview";

function load(): Lines {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { lines?: unknown };
    return LINES.includes(stored.lines as Lines) ? (stored.lines as Lines) : "all";
  } catch {
    return "all";
  }
}

let lines = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.lines = lines;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines }));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

/** Where the status bar's message goes, once the store is there. */
export function sayLinesWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function onKey(event: KeyboardEvent): void {
  if (!event.ctrlKey || !event.altKey || !event.shiftKey || event.metaKey) return;
  if (event.code !== "KeyL") return;
  lines = LINES[(LINES.indexOf(lines) + 1) % LINES.length] ?? "all";
  event.preventDefault();
  event.stopImmediatePropagation();
  apply();
  say(`Hairlines: ${LINES_NAMES[lines]}. Ctrl+Alt+Shift+L for the other`);
}

if (typeof window !== "undefined") {
  apply();
  window.addEventListener("keydown", onKey, true);
  // A hot reload of this file would leave the old listener in place.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
