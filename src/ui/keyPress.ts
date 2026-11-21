/**
 * Buttons that sink while their shortcut is held.
 *
 * A button with a key of its own -- a tool's Cmd+1, a hotkey's F1, the
 * options bar's Select all -- shows the key doing its work the way it
 * shows a click: pressed in for as long as the key is down. Without that,
 * a key that did something nowhere near the pointer gave no sign of which
 * of the buttons on screen it had stood in for.
 *
 * A button says which key is its own with `data-shortcut`, written as
 * `chordOfEvent` writes one: `Accel+1`, `Accel+Shift+X`, `F1`, `Enter`.
 * Nothing here knows what any key does. The press is shown whatever the
 * handler then decides, so a button only takes a shortcut that always
 * means it.
 */

import { useEffect } from "react";
import { isTextEntry } from "@/ui/dom";

/** Marks a button held down by its key. Styled as `:active` is. */
export const KEY_PRESSED_ATTR = "data-key-pressed";

/**
 * How long a press shows at the least. A tap can be up again within a
 * frame or two, which is gone before it is seen.
 */
const MIN_PRESS_MS = 100;

const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

/**
 * The chord a key press makes: Accel (Cmd or Ctrl), Alt and Shift, in
 * that order, then the key, a letter in capitals. Null for a modifier on
 * its own, which is not a chord yet.
 */
export function chordOfEvent(event: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  const parts: string[] = [];
  if (event.metaKey || event.ctrlKey) parts.push("Accel");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  // Shift turns = into + on most keyboards, and zoom in is either.
  const key = event.key === "+" ? "=" : event.key;
  parts.push(key.length === 1 ? key.toUpperCase() : key);
  return parts.join("+");
}

/**
 * The chord an Electron accelerator names: `CmdOrCtrl+Shift+P` is
 * `Accel+Shift+P`.
 */
export function chordOfAccelerator(accelerator: string): string {
  return accelerator
    .split("+")
    .map((part) => {
      if (part === "CmdOrCtrl" || part === "CommandOrControl") return "Accel";
      if (part === "Plus") return "=";
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join("+");
}

const held = new Map<Element, number>();
let releaseTimer: ReturnType<typeof setTimeout> | undefined;

/** Sink the buttons whose shortcut this chord is. */
export function pressShortcut(chord: string): void {
  const now = performance.now();
  for (const button of document.querySelectorAll(`button[data-shortcut="${CSS.escape(chord)}"]`)) {
    if ((button as HTMLButtonElement).disabled) continue;
    button.setAttribute(KEY_PRESSED_ATTR, "");
    held.set(button, now);
  }
}

/** Let every held button up, once it has shown for long enough. */
export function releaseShortcuts(): void {
  clearTimeout(releaseTimer);
  const now = performance.now();
  let wait = 0;
  for (const [button, since] of held) {
    const left = since + MIN_PRESS_MS - now;
    if (left > 0) {
      wait = Math.max(wait, left);
      continue;
    }
    button.removeAttribute(KEY_PRESSED_ATTR);
    held.delete(button);
  }
  if (wait > 0) releaseTimer = setTimeout(releaseShortcuts, wait);
}

/**
 * Sink a shortcut's buttons for a moment. For a key the desktop menu took
 * before the page saw it, whose key-up may not come here either.
 */
export function flashShortcut(chord: string): void {
  pressShortcut(chord);
  setTimeout(releaseShortcuts, MIN_PRESS_MS);
}

/**
 * Show shortcuts on their buttons. Listened for on the way down, so a
 * handler that stops the key does not stop the press showing; and let go
 * on any key coming up, since a Mac sends no key-up for a letter while Cmd
 * is held, only for the Cmd.
 */
export function useKeyPressedButtons(): void {
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (isTextEntry(event.target)) return;
      const chord = chordOfEvent(event);
      if (chord) pressShortcut(chord);
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", releaseShortcuts, true);
    window.addEventListener("blur", releaseShortcuts);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", releaseShortcuts, true);
      window.removeEventListener("blur", releaseShortcuts);
    };
  }, []);
}
