/**
 * TEMPORARY: hidden switches for two details of the chrome, to judge them
 * live until each is picked (open issues in CLAUDE.md).
 *
 * Ctrl+Alt+Shift+L steps the expanded sidebar switch's look in dark: a
 * hairline under it, a band in the panel title bars' grey, a raised
 * button, or flat. Ctrl+Alt+Shift+G takes the grooves out of the title
 * bars (between the grip and the buttons, and between two buttons) and
 * puts them back, in both appearances. The status bar names the result,
 * and both are remembered. All they do is set `data-sidebar-switch` and
 * `data-title-grooves` on the root, which the last block of styles.css
 * keys off.
 *
 * Installed when the module loads, as appearancePreview.ts is, so the
 * stored choice is on before the first paint and the keys are heard
 * before the editor's.
 */

const SWITCHES = ["line", "band", "button", "flat"] as const;
type SidebarSwitch = (typeof SWITCHES)[number];
const SWITCH_NAMES: Record<SidebarSwitch, string> = {
  line: "a hairline under it",
  band: "a band in the title bars' grey",
  button: "a raised button",
  flat: "flat",
};
const GROOVES = ["on", "off"] as const;
type TitleGrooves = (typeof GROOVES)[number];
const STORAGE_KEY = "chromePreview";

interface Stored {
  sidebarSwitch: SidebarSwitch;
  titleGrooves: TitleGrooves;
}

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, unknown>;
    return {
      sidebarSwitch: SWITCHES.includes(stored.sidebarSwitch as SidebarSwitch)
        ? (stored.sidebarSwitch as SidebarSwitch)
        : "line",
      titleGrooves: GROOVES.includes(stored.titleGrooves as TitleGrooves)
        ? (stored.titleGrooves as TitleGrooves)
        : "on",
    };
  } catch {
    return { sidebarSwitch: "line", titleGrooves: "on" };
  }
}

const state = load();
let say: (message: string) => void = () => {};

function apply(): void {
  document.documentElement.dataset.sidebarSwitch = state.sidebarSwitch;
  document.documentElement.dataset.titleGrooves = state.titleGrooves;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Not remembered, which is fine for a preview.
  }
}

/** Where the status bar's message goes, once the store is there. */
export function sayChromeWith(setMessage: (message: string) => void): void {
  say = setMessage;
}

function next<T>(list: readonly T[], current: T): T {
  return list[(list.indexOf(current) + 1) % list.length] ?? current;
}

function onKey(event: KeyboardEvent): void {
  if (!event.ctrlKey || !event.altKey || !event.shiftKey || event.metaKey) return;
  if (event.code === "KeyL") {
    state.sidebarSwitch = next(SWITCHES, state.sidebarSwitch);
    say(
      `Sidebar switch (dark): ${SWITCH_NAMES[state.sidebarSwitch]}. Ctrl+Alt+Shift+L for the next`,
    );
  } else if (event.code === "KeyG") {
    state.titleGrooves = next(GROOVES, state.titleGrooves);
    say(`Title bar grooves: ${state.titleGrooves}. Ctrl+Alt+Shift+G for the other`);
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
  // A hot reload of this file would leave the old listener in place.
  import.meta.hot?.dispose(() => window.removeEventListener("keydown", onKey, true));
}
