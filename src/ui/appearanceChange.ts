import { useSyncExternalStore } from "react";

/** The window's appearance: the chrome's light or dark greys. */
export type Appearance = "light" | "dark";

/**
 * Word that the window's appearance (light or dark) has changed.
 *
 * Most of the chrome follows the stylesheet's tokens by itself. What is
 * drawn on a canvas from them, the rulers and Character Lookup's drawing
 * pad, reads them when it draws, so it listens for this and draws again.
 */

const EVENT = "ascii-plates:appearance";

/** Say that the appearance has changed, once the root's attributes are set. */
export function announceAppearanceChange(): void {
  window.dispatchEvent(new Event(EVENT));
}

/** Call `listener` on each change; returns the function that stops it. */
export function onAppearanceChange(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

/** The appearance now, as the root's attribute has it; light without one. */
export function currentAppearance(): Appearance {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.appearance === "dark" ? "dark" : "light";
}

/**
 * The appearance, for a component that draws from it (the backdrop) and
 * has to draw again when it changes.
 */
export function useAppearance(): Appearance {
  return useSyncExternalStore(onAppearanceChange, currentAppearance, () => "light");
}
