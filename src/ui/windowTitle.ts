/**
 * How much of the window's top its title bar takes, when the page draws it.
 *
 * On macOS the native title bar cannot be given a colour, so the host hides
 * it and the page draws a strip there (TitleBar.tsx), the chrome's own colour
 * in dark and the native bar's in light. A window's title bar style is fixed
 * when it is made, so light cannot go back to the native one.
 * The system still draws the window buttons over the strip. The host says
 * how tall it is, and 0 everywhere the system draws the whole bar: on
 * Windows and Linux, and in the browser. In full screen there is no bar,
 * so it is 0 there too.
 *
 * The strip moves the window, and the system takes every press on it, so
 * nothing that is dragged or clicked may sit under it: whatever floats is
 * held below `titleBarHeight`, and the stylesheet reads the same number as
 * `--window-title-height`.
 *
 * Listening starts when the module loads rather than in an effect, since
 * the host says whether the window is full screen as the page finishes
 * loading.
 */

import { useSyncExternalStore } from "react";

let fullScreen = false;
const listeners = new Set<() => void>();

/** The strip's height now, in CSS pixels; 0 when there is none. */
export function titleBarHeight(): number {
  if (typeof window === "undefined" || fullScreen) return 0;
  return window.asciiPlates?.titleBarHeight ?? 0;
}

function apply(): void {
  document.documentElement.style.setProperty("--window-title-height", `${titleBarHeight()}px`);
}

/** Put the window in or out of full screen, as the host reports it. */
export function setFullScreen(on: boolean): void {
  if (on === fullScreen) return;
  fullScreen = on;
  apply();
  for (const listener of listeners) listener();
  // The room for what floats has changed, which is what a resize means to
  // it. The window's own resize came before the host's word.
  window.dispatchEvent(new Event("resize"));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `titleBarHeight`, drawing again when it changes. */
export function useTitleBarHeight(): number {
  return useSyncExternalStore(subscribe, titleBarHeight);
}

if (typeof window !== "undefined") {
  apply();
  window.asciiPlates?.onFullScreen?.(setFullScreen);
}
