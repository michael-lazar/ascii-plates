/**
 * Small DOM helpers shared by the keyboard, canvas and menu handlers.
 *
 * Duck-typed rather than written against DOM classes, so they are safe to
 * call from tests running outside a browser.
 */

interface MaybeElement {
  tagName?: string;
  isContentEditable?: boolean;
}

function asElement(value: unknown): MaybeElement | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as MaybeElement;
  return typeof candidate.tagName === "string" ? candidate : null;
}

/** True when the target is somewhere text is being typed. */
export function isTextEntry(target: unknown): boolean {
  const element = asElement(target);
  if (!element) return false;
  if (element.isContentEditable === true) return true;
  return (
    element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.tagName === "SELECT"
  );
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
