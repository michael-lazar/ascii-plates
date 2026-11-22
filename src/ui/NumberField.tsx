import { useEffect, useRef, useState } from "react";

interface NumberFieldProps {
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  title?: string | undefined;
  className?: string | undefined;
  /**
   * Commit a step at once -- the arrow keys, the spin buttons, the wheel
   * over the field -- rather than waiting for Enter. For a number whose
   * effect is shown as it changes, where stepping and watching is the
   * point. Typing still waits, for the reason the field exists.
   */
  live?: boolean;
}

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
  live = false,
}: NumberFieldProps): React.ReactElement {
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
    let next = n;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  };

  // A wheel turned over a live field steps it. Added by hand because
  // React's wheel listener is passive, and the page must not scroll too.
  const latest = useRef({ value, onCommit, clamp, step: stepBy });
  latest.current = { value, onCommit, clamp, step: stepBy };
  useEffect(() => {
    const element = input.current;
    if (!live || !element) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      const { value, onCommit, clamp, step } = latest.current;
      const next = clamp(value + (event.deltaY < 0 ? step : -step));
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

  return (
    <input
      ref={input}
      type="number"
      className={className}
      min={min}
      max={max}
      step={step}
      value={draft}
      aria-label={label}
      title={title}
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
          commit(String(clamp(value + (event.key === "ArrowUp" ? stepBy : -stepBy))));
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
}
