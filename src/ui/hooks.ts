import { useEffect, useState, useSyncExternalStore } from "react";
import { gridHasStyle, STYLE_BLINK } from "@/core/grid";
import { blinkLit, onBlink } from "@/render/blink";
import { store } from "@/state/store";
import type { EditorState } from "@/state/types";

/** Subscribe to the editor state. */
export function useEditor(): EditorState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** The shared store instance, for handlers that only need to act. */
export function useStore(): typeof store {
  return store;
}

export type { EditorState };

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void): () => void {
  const media = window.matchMedia?.(REDUCED_MOTION);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.(REDUCED_MOTION).matches ?? false;
}

/**
 * Whether anything on screen may blink: View > Animate Blinking is on and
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
  return allowed && gridHasStyle(store.composited(), STYLE_BLINK);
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
