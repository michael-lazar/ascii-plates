/**
 * Small DOM helpers shared by the keyboard, canvas and menu handlers.
 *
 * Duck-typed rather than written against DOM classes, so they are safe to
 * call from tests running outside a browser.
 */

interface MaybeElement {
  tagName?: string;
  /** An input's type, which says whether it takes text. */
  type?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/**
 * Marks the canvas's own entry field.
 *
 * It is an `<input>`, so every check here would otherwise take it for a
 * place someone is typing prose. It is not: it holds the focus on behalf
 * of the canvas so the system character palette has somewhere to insert
 * into, and the editor's own keys have to keep working while it does.
 */
export const CANVAS_ENTRY_ATTR = "data-canvas-entry";

const IS_MAC = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);

/** The accelerator key as a Mac or PC keyboard prints it, for shortcuts shown in the chrome. */
export const ACCEL = IS_MAC ? "Cmd" : "Ctrl";

/**
 * The key that clears a selection, as the keyboard prints it: on a Mac
 * the one labelled Delete, which sends Backspace.
 */
export const DELETE_KEY = IS_MAC ? "Delete" : "Del";

/** That key as `data-shortcut` takes it, so a button can sink with it. */
export const DELETE_CHORD = IS_MAC ? "Backspace" : "Delete";

function asElement(value: unknown): MaybeElement | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as MaybeElement;
  return typeof candidate.tagName === "string" ? candidate : null;
}

/*
 * The input types a person types into. Every key there is the field's:
 * a letter is a letter, the arrows move the caret, Cmd+Z undoes the
 * typing. An input of any other type -- a checkbox, a slider -- takes a
 * few keys and no text, and is not on this list.
 */
const TEXT_INPUT_TYPES = new Set([
  "",
  "text",
  "search",
  "number",
  "email",
  "url",
  "password",
  "tel",
]);

/** True when the target is somewhere text is being typed. */
export function isTextEntry(target: unknown): boolean {
  const element = asElement(target);
  if (!element) return false;
  if (
    typeof element.getAttribute === "function" &&
    element.getAttribute(CANVAS_ENTRY_ATTR) !== null
  )
    return false;
  if (element.isContentEditable === true) return true;
  if (element.tagName === "TEXTAREA") return true;
  return element.tagName === "INPUT" && TEXT_INPUT_TYPES.has((element.type ?? "").toLowerCase());
}

/**
 * True when the target is a control that sets a value without taking
 * text: a checkbox, a radio button, a slider, a dropdown.
 *
 * These once counted as text fields, and a click on one left every
 * editor key dead until the canvas was clicked again. They answer a few
 * keys of their own, and the editor's accelerators are not among them.
 */
export function isFormControl(target: unknown): boolean {
  const element = asElement(target);
  if (!element || isCanvasEntry(element)) return false;
  if (element.tagName === "SELECT") return true;
  return element.tagName === "INPUT" && !isTextEntry(element);
}

/**
 * True when the focused control answers this key itself, so the editor
 * leaves it alone: Space ticks a checkbox, the arrows move a slider, a
 * letter finds a dropdown's option. A key with Cmd or Ctrl is never the
 * control's, so Select All and Undo still reach the plate from one.
 */
export function controlTakesKey(
  target: unknown,
  event: { ctrlKey: boolean; metaKey: boolean },
): boolean {
  return isFormControl(target) && !event.ctrlKey && !event.metaKey;
}

/**
 * True when a key belongs to an input method or a dead key composing a
 * character: Enter chooses a candidate, Escape gives the composition up,
 * and neither is the field's or the window's to act on. 229 is what a
 * browser reports for a key the input method took.
 */
export function isComposing(event: { isComposing?: boolean; keyCode?: number }): boolean {
  return event.isComposing === true || event.keyCode === 229;
}

/**
 * True while a dialog is open. A dialog holds the keyboard until it
 * closes, so nothing behind it answers a key, whichever of its controls
 * has the focus.
 */
export function dialogOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector(".modal-backdrop") !== null;
}

/** True when the target is the canvas's own entry field, which is where the canvas keeps the focus. */
export function isCanvasEntry(target: unknown): boolean {
  const element = asElement(target);
  return (
    element !== null &&
    typeof element.getAttribute === "function" &&
    element.getAttribute(CANVAS_ENTRY_ATTR) !== null
  );
}

/** Roles whose element is pressed with Enter or Space, as a button is. */
const PRESSED_ROLES = new Set([
  "button",
  "tab",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "gridcell",
]);

/** True when the target is a control that answers Enter and Space itself. */
export function isPressable(target: unknown): boolean {
  const element = asElement(target);
  if (!element) return false;
  if (element.tagName === "BUTTON" || element.tagName === "A" || element.tagName === "SUMMARY") {
    return true;
  }
  const role = typeof element.getAttribute === "function" ? element.getAttribute("role") : null;
  return role !== null && PRESSED_ROLES.has(role);
}

/**
 * Marks a control, or a group of them, that keeps the focus when it is
 * clicked, because it has keys of its own to answer: Delete on a swatch,
 * the arrows in a grid. Every other button hands the focus back to the
 * canvas after a click.
 */
export const CLICK_FOCUS_ATTR = "data-click-focus";

/** Put the focus back on the canvas, where the editor's keys go. */
export function focusCanvas(): void {
  if (typeof document === "undefined") return;
  document.querySelector<HTMLElement>(`[${CANVAS_ENTRY_ATTR}]`)?.focus({ preventScroll: true });
}

/**
 * Where the focus goes when a menu that held it closes. Left in the menu,
 * it falls to the page's body as the menu goes, where a dead key, an
 * input method or the character palette has nothing to type into.
 *
 * Back to what opened the menu, if it is still there: a field, or a
 * button the keyboard was on. A button pressed with the pointer gives
 * the focus to the canvas instead, as it does after a click.
 */
export function focusAfterMenu(opener: Element | null, byKeyboard: boolean): void {
  if (typeof document === "undefined") return;
  const back =
    opener instanceof HTMLElement &&
    opener.isConnected &&
    opener !== document.body &&
    (byKeyboard ||
      dialogOpen() ||
      !isPressable(opener) ||
      opener.closest(`[${CLICK_FOCUS_ATTR}]`) !== null);
  if (back) opener.focus({ preventScroll: true });
  else focusCanvas();
}

/** True when focus is currently in a text field. */
export function focusInTextEntry(): boolean {
  if (typeof document === "undefined") return false;
  return isTextEntry(document.activeElement);
}

/**
 * True while a typed character would land on the canvas: this window has
 * the keyboard, no dialog is open, and the focus is not in a field of its
 * own. The same test the key handler makes of each key, which is not the
 * same as the focus being in the canvas -- with it on a button, or on
 * nothing at all, the keys are still the canvas's.
 */
export function canvasHasKeys(): boolean {
  if (typeof document === "undefined") return false;
  return document.hasFocus() && !dialogOpen() && !focusInTextEntry();
}

/**
 * Run a built-in editing command against the focused field.
 * Returns false when there is no field to run it against.
 */
export function runFieldCommand(name: "undo" | "redo" | "selectAll"): boolean {
  if (!focusInTextEntry()) return false;
  if (typeof document === "undefined" || typeof document.execCommand !== "function") return false;
  document.execCommand(name);
  return true;
}
