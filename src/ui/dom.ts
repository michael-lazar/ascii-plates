/**
 * Small DOM helpers shared by the keyboard, canvas and menu handlers.
 *
 * Duck-typed rather than written against DOM classes, so they are safe to
 * call from tests running outside a browser.
 */

interface MaybeElement {
  tagName?: string;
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

function asElement(value: unknown): MaybeElement | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as MaybeElement;
  return typeof candidate.tagName === "string" ? candidate : null;
}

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
  return (
    element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.tagName === "SELECT"
  );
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
 * True when a key asks to edit the focused control rather than press it:
 * Alt+Down, the key that opens a select, and what a double-click does.
 */
export function isEditKey(event: { key: string; altKey: boolean }): boolean {
  return event.altKey && event.key === "ArrowDown";
}

/**
 * True for Shift+Enter, which presses a control as a Shift-click does.
 * Asked for by name, because whether a click raised by Enter carries
 * Shift varies with the browser.
 */
export function isShiftEnter(event: { key: string; shiftKey: boolean }): boolean {
  return event.shiftKey && event.key === "Enter";
}

/** True when focus is currently in a text field. */
export function focusInTextEntry(): boolean {
  if (typeof document === "undefined") return false;
  return isTextEntry(document.activeElement);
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
