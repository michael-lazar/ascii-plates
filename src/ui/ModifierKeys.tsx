import { useRef, useSyncExternalStore } from "react";
import { MODIFIER_KEYS, type ModifierKey } from "@/state/types";
import { ACCEL } from "@/ui/dom";
import { useEditor, useStore } from "@/ui/hooks";

/** The longest a press on a key lasts and still counts as a tap, which latches it. */
const TAP_MS = 350;

const TOUCH = "(any-pointer: coarse)";

function subscribeTouch(onChange: () => void): () => void {
  const query = window.matchMedia?.(TOUCH);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** Whether there is a touch screen to press with, which is when the keys are shown. */
export function useTouchScreen(): boolean {
  return useSyncExternalStore(
    subscribeTouch,
    () => window.matchMedia?.(TOUCH).matches ?? false,
    () => false,
  );
}

const NAMES: Record<ModifierKey, string> = { shift: "Shift", alt: "Alt", accel: ACCEL };

const HINTS: Record<ModifierKey, string> = {
  shift: "Hold, or tap for the next stroke: a line on from the last, a square, add to a selection",
  alt: "Hold, or tap for the next stroke: pick up a cell, draw from the centre, take from a selection",
  accel: `Hold, or tap for the next stroke: what ${ACCEL} does with a press on the canvas`,
};

/**
 * Shift, Alt and Cmd for a hand with no keyboard, at the foot of the tool
 * column, under the thumb of the hand holding a tablet.
 *
 * Held, a key is down for as long as the finger is on it, so one hand
 * holds Shift while the other draws. Tapped, it stays down for the next
 * stroke and comes up after it; tapped again first, it comes up unused.
 * Down either way, it is pressed in, as a switch is. A press reads them as
 * the keyboard's own, so what each does is whatever the key does there.
 * Only shown where there is a touch screen.
 */
export function ModifierKeys(): React.ReactElement | null {
  const { heldKeys } = useEditor();
  const store = useStore();
  const touch = useTouchScreen();
  /** The press under way on each key: when, whether it was latched, and the revision then. */
  const presses = useRef<
    Partial<Record<ModifierKey, { at: number; latched: boolean; revision: number }>>
  >({});
  if (!touch) return null;

  const release = (key: ModifierKey, timeStamp: number) => {
    const press = presses.current[key];
    if (!press) return;
    delete presses.current[key];
    // A quick tap that drew nothing meanwhile latches; a hold, a tap on a
    // latched key, or one held while something was drawn lets it up.
    const tapped =
      !press.latched &&
      timeStamp - press.at < TAP_MS &&
      store.getState().revision === press.revision;
    store.setHeldKey(key, tapped ? "latched" : null);
  };

  return (
    <fieldset className="toolbar-modifiers" aria-label="Modifier keys">
      <div className="toolbar-separator" />
      {MODIFIER_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          className="tool-button modifier-key"
          aria-pressed={heldKeys[key] !== null}
          title={`${NAMES[key]} — ${HINTS[key]}`}
          onPointerDown={(event) => {
            // The focus stays where typing goes, as a stepper's press leaves it.
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            presses.current[key] = {
              at: event.timeStamp,
              latched: store.getState().heldKeys[key] === "latched",
              revision: store.getState().revision,
            };
            store.setHeldKey(key, "held");
          }}
          onPointerUp={(event) => {
            release(key, event.timeStamp);
          }}
          onPointerCancel={(event) => {
            release(key, event.timeStamp);
          }}
          onClick={(event) => {
            // Enter or Space, which give a click no count: latch, or let up.
            if (event.detail !== 0) return;
            store.setHeldKey(key, store.getState().heldKeys[key] === null ? "latched" : null);
          }}
        >
          {NAMES[key]}
        </button>
      ))}
    </fieldset>
  );
}
