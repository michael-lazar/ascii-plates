import { useEffect, useState, useSyncExternalStore } from "react";
import { blinkLit, onBlink } from "@/render/blink";
import { LIBRARY_KEY } from "@/state/persistence";
import { store } from "@/state/store";
import type { EditorState } from "@/state/types";
import { canvasHasKeys } from "@/ui/dom";

/** Subscribe to the editor state. */
export function useEditor(): EditorState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** The shared store instance, for handlers that only need to act. */
export function useStore(): typeof store {
  return store;
}

export type { EditorState };

/**
 * Keep the shared preferences -- themes, hotkey sets, the settings that are
 * yours rather than a window's -- in step with other windows, and other
 * tabs, as they save them. The browser tells every page but the one that
 * saved.
 */
export function useSharedLibrary(): void {
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === LIBRARY_KEY) store.reloadLibrary();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, []);
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void): () => void {
  const media = window.matchMedia?.(REDUCED_MOTION);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.(REDUCED_MOTION).matches ?? false;
}

function subscribeFocus(onChange: () => void): () => void {
  document.addEventListener("focusin", onChange);
  document.addEventListener("focusout", onChange);
  window.addEventListener("focus", onChange);
  window.addEventListener("blur", onChange);
  return () => {
    document.removeEventListener("focusin", onChange);
    document.removeEventListener("focusout", onChange);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("blur", onChange);
  };
}

/**
 * Whether a typed character would land on the canvas, kept in step with
 * the focus as it moves between fields, dialogs and windows.
 */
export function useCanvasHasKeys(): boolean {
  return useSyncExternalStore(subscribeFocus, canvasHasKeys, () => true);
}

/**
 * Whether anything on screen may blink: Disable blinking text is off in Settings and
 * the system has not asked for less motion. Covers the cursor as well as
 * the cells.
 */
export function useBlinkAllowed(): boolean {
  const { prefs } = useEditor();
  const reduced = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
  return prefs.animateBlink && !reduced;
}

/** Whether the shared blink clock has anything on the visible plate to turn. */
export function useBlinking(): boolean {
  useEditor();
  const allowed = useBlinkAllowed();
  return allowed && store.compositedBlinks();
}

/**
 * Whether blinking cells are lit, following the shared clock while
 * `running` and holding lit while not.
 */
export function useBlinkLit(running: boolean): boolean {
  const [lit, setLit] = useState(true);
  useEffect(() => {
    if (!running) return;
    setLit(blinkLit(Date.now()));
    return onBlink(setLit);
  }, [running]);
  return running ? lit : true;
}
