/**
 * The window's appearance, light or dark, put on the page from Appearance
 * in Settings.
 *
 * The stylesheet's dark tokens key off `data-appearance` on the root, not
 * the media query, so a setting fixed to one or the other needs nothing
 * more; under the system's, the query is watched and the attribute
 * follows it. On the desktop the host is told too, which puts the native
 * menus and title bar in the same appearance and sets what the query
 * reports.
 *
 * The setting is read from storage when this module loads, so the page is
 * in its appearance before the first paint, then kept in step with the
 * store's copy by `setAppearanceSetting`, which another window's change
 * reaches as the rest of the library does.
 */

import { loadLibrary } from "@/state/persistence";
import type { AppearanceSetting } from "@/state/types";
import { type Appearance, announceAppearanceChange } from "@/ui/appearanceChange";

const DARK_QUERY = "(prefers-color-scheme: dark)";

let setting: AppearanceSetting = "system";

function systemIsDark(): boolean {
  return typeof matchMedia === "function" && matchMedia(DARK_QUERY).matches;
}

function resolve(): Appearance {
  if (setting === "system") return systemIsDark() ? "dark" : "light";
  return setting;
}

/** Set the root's attribute, and say so when it changed. */
function apply(): void {
  const root = document.documentElement;
  const next = resolve();
  if (root.dataset.appearance === next) return;
  root.dataset.appearance = next;
  announceAppearanceChange();
}

/** Put the page, and on the desktop the host, in the appearance a setting asks for. */
export function setAppearanceSetting(next: AppearanceSetting): void {
  setting = next;
  window.asciiPlates?.setAppearance(next);
  apply();
}

if (typeof window !== "undefined") {
  try {
    setting = loadLibrary(localStorage)?.appearance ?? "system";
  } catch {
    // No storage: the system's, until the store says otherwise.
  }
  apply();
  if (typeof matchMedia === "function") {
    matchMedia(DARK_QUERY).addEventListener("change", () => {
      if (setting === "system") apply();
    });
  }
}
