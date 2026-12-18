import { useEffect, useRef, useState } from "react";
import { STEP_DOWN_ICON, STEP_UP_ICON } from "@/ui/icons";

interface NumberFieldProps {
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  title?: string | undefined;
  className?: string | undefined;
  disabled?: boolean;
  /**
   * Commit a step at once -- the arrow keys, the spin buttons, the wheel
   * over the field -- rather than waiting for Enter. For a number whose
   * effect is shown as it changes, where stepping and watching is the
   * point. Typing still waits, for the reason the field exists.
   */
  live?: boolean;
  /**
   * Draw step buttons of the chrome's own inside the field's well, one at
   * each end, in place of the browser's spin arrows -- which on a
   * 21-pixel field are two targets of about eight pixels each. The
   * Windows 95 combo box is the model: a sunken field holding a raised
   * button. Minus at the left, plus at the right. A step from
   * either commits at once, as `live` does.
   */
  stepper?: boolean;
  /**
   * Take whole numbers only: a fraction typed is rounded on its way in.
   * For a count of something -- columns, rows, cells of margin -- where
   * 80.5 has no meaning, and a plate made 80.5 wide has a grid that is
   * not the length its sides say.
   */
  integer?: boolean;
  /**
   * Step to the next multiple of the step rather than by it, so 37 steps
   * up to 40 and down to 35. For a number read in round figures, where a
   * value typed off the grid would otherwise carry its odd ones through
   * every step after.
   */
  snap?: boolean;
}

/**
 * One step from a number onto the next multiple of the step, up or down:
 * 37 by 5 goes up to 40 and down to 35, and 40 to 45 and 35. Rounded
 * first, so a fraction a hair off a multiple counts as on it.
 */
export function snapStep(from: number, direction: 1 | -1, step: number): number {
  const steps = Math.round((from / step) * 1e6) / 1e6;
  return (direction > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1) * step;
}

/** How long a step button is held before it repeats, and how often it then does. */
const REPEAT_DELAY = 400;
const REPEAT_INTERVAL = 60;

/**
 * A number field that commits a whole value rather than every keystroke.
 *
 * Writing straight through to the store on `change` is wrong for anything
 * that acts on the number: clearing the field reads as 0, which gets clamped
 * to the minimum, and the next keystroke appends to the clamp -- so clearing
 * "50" and typing "40" lands on 140, and for the canvas size that resize
 * truncates the plate on the way. The draft is held locally instead, and
 * committed on blur or Enter; Escape puts the field back.
 */
export function NumberField({
  value,
  onCommit,
  min,
  max,
  step,
  label,
  title,
  className = "field-narrow",
  disabled = false,
  live: liveProp = false,
  stepper = false,
  integer = false,
  snap = false,
}: NumberFieldProps): React.ReactElement {
  const live = liveProp || stepper;
  const [draft, setDraft] = useState(String(value));
  const editing = useRef(false);
  /** Set by Escape, so the blur it causes does not commit the abandoned draft. */
  const abandoned = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  // Follow the store while the field is not being edited, so a change made
  // somewhere else -- a crop, an undo -- still shows up here.
  useEffect(() => {
    if (!editing.current) setDraft(String(value));
  }, [value]);

  const stepBy = step ?? 1;
  const clamp = (n: number) => {
    let next = integer ? Math.round(n) : n;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  };

  /** One step from a number, up or down, onto the grid when the field snaps. */
  const stepFrom = (from: number, direction: 1 | -1) => {
    return clamp(snap ? snapStep(from, direction, stepBy) : from + direction * stepBy);
  };

  // A wheel turned over a live field steps it. Added by hand because
  // React's wheel listener is passive, and the page must not scroll too.
  const latest = useRef({ value, onCommit, stepFrom, draft, disabled });
  latest.current = { value, onCommit, stepFrom, draft, disabled };
  useEffect(() => {
    const element = input.current;
    if (!live || !element) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0 || latest.current.disabled) return;
      event.preventDefault();
      const { value, onCommit, stepFrom } = latest.current;
      const next = stepFrom(value, event.deltaY < 0 ? 1 : -1);
      if (next !== value) onCommit(next);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", onWheel);
    };
  }, [live]);

  const commit = (text: string) => {
    const parsed = Number(text);
    if (text.trim() === "" || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const next = clamp(parsed);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  /*
   * A step button: one step on the press, then, held, a step every
   * REPEAT_INTERVAL after REPEAT_DELAY, the way the spin buttons went. It
   * steps from what the field shows, so a number typed and not yet
   * committed is the one stepped from. The release is listened for on the
   * window: the button can disable under the pointer at the limit, and a
   * disabled button gets no events.
   */
  const repeat = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopRepeat = useRef(() => {});
  useEffect(() => () => stopRepeat.current(), []);

  const stepOnce = (direction: 1 | -1): boolean => {
    const { value, onCommit, stepFrom, draft } = latest.current;
    const shown = Number(draft);
    const from = draft.trim() !== "" && Number.isFinite(shown) ? shown : value;
    const next = stepFrom(from, direction);
    setDraft(String(next));
    if (next !== value) onCommit(next);
    return next !== from;
  };

  const startStepping = (direction: 1 | -1) => {
    stopRepeat.current();
    if (!stepOnce(direction)) return;
    const tick = () => {
      repeat.current = stepOnce(direction) ? setTimeout(tick, REPEAT_INTERVAL) : null;
    };
    repeat.current = setTimeout(tick, REPEAT_DELAY);
    const stop = () => {
      if (repeat.current !== null) clearTimeout(repeat.current);
      repeat.current = null;
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
    };
    stopRepeat.current = stop;
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
  };

  const field = (
    <input
      ref={input}
      type="number"
      className={stepper ? "stepper-field" : className}
      min={min}
      max={max}
      step={step}
      value={draft}
      aria-label={label}
      title={title}
      disabled={disabled}
      onFocus={() => {
        editing.current = true;
      }}
      onChange={(event) => {
        setDraft(event.target.value);
        // A step arrives with no input type, where typing and pasting
        // each name theirs.
        const typed = (event.nativeEvent as InputEvent).inputType;
        if (live && !typed) commit(event.target.value);
      }}
      onBlur={(event) => {
        editing.current = false;
        if (abandoned.current) {
          abandoned.current = false;
          setDraft(String(value));
          return;
        }
        commit(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          commit(event.currentTarget.value);
          return;
        }
        if (live && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
          event.preventDefault();
          // From what the field shows, as the step buttons go, so a
          // number typed and not yet committed is the one stepped from.
          stepOnce(event.key === "ArrowUp" ? 1 : -1);
          return;
        }
        if (event.key === "Escape") {
          abandoned.current = true;
          setDraft(String(value));
          event.currentTarget.blur();
        }
      }}
    />
  );

  if (!stepper) return field;

  /*
   * The buttons take no tab stop: the field already steps with the arrow
   * keys, and two more stops per number would double the walk across the
   * options bar. At a limit, the button that would pass it is disabled.
   */
  const stepButton = (direction: 1 | -1) => (
    <button
      type="button"
      className="stepper-button"
      tabIndex={-1}
      aria-label={`${direction < 0 ? "Decrease" : "Increase"} ${label.toLowerCase()}`}
      disabled={
        disabled ||
        (direction < 0 ? min !== undefined && value <= min : max !== undefined && value >= max)
      }
      onPointerDown={(event) => {
        // Chromium sends pointer events to a disabled button, though not
        // the click, so the press that steps has to check for itself.
        if (event.button !== 0 || event.currentTarget.disabled) return;
        // Keep the focus where it was, so a draft being typed is not blurred and committed first.
        event.preventDefault();
        startStepping(direction);
      }}
    >
      {direction < 0 ? STEP_DOWN_ICON : STEP_UP_ICON}
    </button>
  );

  return (
    <span className={`stepper ${className}`} title={title}>
      {stepButton(-1)}
      {field}
      {stepButton(1)}
    </span>
  );
}
