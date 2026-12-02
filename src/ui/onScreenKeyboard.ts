import { useEffect } from "react";
import type { EditorStore } from "@/state/store";
import { CANVAS_ENTRY_ATTR } from "@/ui/dom";

/** The CSS variable the app's height is cut by while an on-screen keyboard is up. */
export const KEYBOARD_INSET_VAR = "--keyboard-inset";
/** Set on the root element while one is up, which lets the app be shorter than its minimum. */
export const KEYBOARD_ATTR = "data-keyboard";

/**
 * Keep the window clear of a touch screen's on-screen keyboard.
 *
 * Safari on iOS lays the keyboard over the page without making the page
 * any shorter: only the visual viewport shrinks, and the editor, sized to
 * the window, went on under it with the Text tool's cursor hidden behind
 * the keys. The difference is taken off the app's height here, so the
 * canvas ends where the keyboard begins, and the cursor is then scrolled
 * into what is left. Chrome on Android, told `interactive-widget=
 * resizes-content` in the viewport, makes the page shorter itself, which
 * leaves no difference to take but still wants the cursor shown.
 */
export function useOnScreenKeyboard(store: EditorStore): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let height = viewport.height;
    let frame = 0;
    const onResize = () => {
      // A page pinched larger shrinks the visual viewport too, by its scale,
      // and that is no keyboard.
      const zoomed = Math.abs(viewport.scale - 1) > 0.01;
      const inset = zoomed
        ? 0
        : Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
      root.style.setProperty(KEYBOARD_INSET_VAR, `${inset}px`);
      root.toggleAttribute(KEYBOARD_ATTR, inset > 0);
      // Safari scrolls the page to bring the focused field into view, and
      // a page with no scrolling of its own should stay where it is.
      if (inset > 0 && (window.scrollX !== 0 || window.scrollY !== 0)) window.scrollTo(0, 0);
      const shrank = viewport.height < height;
      height = viewport.height;
      if (!shrank || !document.activeElement?.hasAttribute(CANVAS_ENTRY_ATTR)) return;
      // After the canvas has taken its new size, which the frame after
      // this one is when its resize has been seen.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          const { cursor } = store.getState();
          store.moveCursorTo(cursor.x, cursor.y);
        });
      });
    };
    viewport.addEventListener("resize", onResize);
    return () => {
      viewport.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
      root.style.removeProperty(KEYBOARD_INSET_VAR);
      root.removeAttribute(KEYBOARD_ATTR);
    };
  }, [store]);
}
