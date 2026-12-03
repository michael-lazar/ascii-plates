import { useEffect } from "react";
import { isCanvasEntry } from "@/ui/dom";

/** How long after a press or a key a focus is still taken to be its doing. */
const MEANT_MS = 1000;
/** How long after the canvas lost the focus a field taking it is still taking it from the canvas. */
const HANDED_ON_MS = 100;

const TOUCH = "(any-pointer: coarse)";

/** True when the target is a field of the chrome's: one that typing or a picker goes with. */
function isField(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement) || isCanvasEntry(target)) return false;
  return target.tagName === "SELECT" || target.tagName === "INPUT" || target.tagName === "TEXTAREA";
}

/**
 * Let go of a field the on-screen keyboard's closing moved the focus to.
 *
 * Safari on an iPad, as its keyboard is put away, passes the focus from
 * the canvas's entry field to the next field in the page, as its
 * next-field arrow does. That is the Theme list, or the Hotkey Set list
 * with the sidebar collapsed, and a list that takes the focus there opens
 * its picker: closing the keyboard brought up a menu of themes.
 *
 * So on a touch screen, a field that takes the focus straight from the
 * canvas, with no press and no Tab or shortcut behind it, gives it up
 * again. A press anywhere counts: one on the field is the user choosing
 * it, and one on a menu row or a button is what opened whatever is asking
 * for the focus.
 */
export function useStrayFocus(): void {
  useEffect(() => {
    let meantAt = Number.NEGATIVE_INFINITY;
    const meant = (event: Event) => {
      meantAt = event.timeStamp;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab" || event.metaKey || event.ctrlKey || event.altKey) meant(event);
    };
    // The focus may be passed on in one move or in two, a blur and then a focus.
    let leftCanvasAt = Number.NEGATIVE_INFINITY;
    const onBlur = (event: FocusEvent) => {
      if (isCanvasEntry(event.target)) leftCanvasAt = event.timeStamp;
    };
    const onFocus = (event: FocusEvent) => {
      if (!isField(event.target)) return;
      const fromCanvas =
        isCanvasEntry(event.relatedTarget) || event.timeStamp - leftCanvasAt < HANDED_ON_MS;
      if (!fromCanvas) return;
      if (!window.matchMedia?.(TOUCH).matches) return;
      if (event.timeStamp - meantAt < MEANT_MS) return;
      event.target.blur();
    };
    document.addEventListener("pointerdown", meant, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusout", onBlur);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", meant, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusout", onBlur);
      document.removeEventListener("focusin", onFocus);
    };
  }, []);
}
