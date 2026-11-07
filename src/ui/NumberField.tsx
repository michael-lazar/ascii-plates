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
}: NumberFieldProps): React.ReactElement {
  const [draft, setDraft] = useState(String(value));
  const editing = useRef(false);
  /** Set by Escape, so the blur it causes does not commit the abandoned draft. */
  const abandoned = useRef(false);

  // Follow the store while the field is not being edited, so a change made
  // somewhere else -- a crop, an undo -- still shows up here.
  useEffect(() => {
    if (!editing.current) setDraft(String(value));
  }, [value]);

  const commit = (text: string) => {
    const parsed = Number(text);
    if (text.trim() === "" || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    let next = parsed;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <input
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
        if (event.key === "Escape") {
          abandoned.current = true;
          setDraft(String(value));
          event.currentTarget.blur();
        }
      }}
    />
  );
}
