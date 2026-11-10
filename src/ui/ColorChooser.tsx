/**
 * A colour picked from the palette, shown as the colour itself.
 *
 * The alternative is a dropdown of slot names, which asks you to know
 * what "Bright Yellow" looks like in a theme you may have just changed.
 * The trigger is a swatch of the chosen colour; the menu under it is the
 * palette laid out the same way it is everywhere else in the panel.
 */

import { useEffect, useId, useRef, useState } from "react";
import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  type Ground,
  resolveColor,
  type Theme,
} from "@/core/colors";
import { PALETTE_SLOT_NAMES } from "@/core/themes";

export interface ColorChooserProps {
  /** Accessible name of the trigger, and the stem of each swatch's name. */
  label: string;
  value: ColorRef;
  theme: Theme;
  /** The ground, which is what Default is drawn as. */
  ground: Ground;
  /** Which of the ground's two colours the special slots resolve to. */
  channel: "fg" | "bg";
  /**
   * Non-palette slots offered above the palette, in order. COLOR_DEFAULT
   * is the ground's colour; COLOR_INHERIT lets the layer below show
   * through. Empty for a chooser that only ever holds a palette slot.
   */
  extras?: readonly ColorRef[];
  /**
   * Which edge the menu hangs from. It is wider than the trigger, so one
   * sitting in the right half of a row has to open leftwards or it would
   * be clipped by the sidebar.
   */
  align?: "left" | "right";
  onChange: (color: ColorRef) => void;
}

/** What a slot is called, for the tooltip and the accessible name. */
function slotName(color: ColorRef): string {
  if (color === COLOR_DEFAULT) return "Default";
  if (color === COLOR_INHERIT) return "Transparent";
  return PALETTE_SLOT_NAMES[color] ?? "Unknown";
}

/** The style a swatch of one slot is painted with. */
function swatchStyle(
  color: ColorRef,
  theme: Theme,
  channel: "fg" | "bg",
  ground: Ground,
): React.CSSProperties {
  // Transparent has no colour of its own, so it shows the chequer the
  // brush's own background swatch uses.
  if (color === COLOR_INHERIT) {
    return {
      backgroundImage: "repeating-linear-gradient(45deg, #fff 0 3px, #bbb 3px 6px)",
    };
  }
  return { background: resolveColor(color, theme, channel, ground) };
}

export function ColorChooser({
  label,
  value,
  theme,
  ground,
  channel,
  extras = [COLOR_DEFAULT],
  align = "left",
  onChange,
}: ColorChooserProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // A press anywhere else closes the menu. Pointerdown rather than click,
  // so reaching for another control does not need two presses.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapperRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    // Caught on the way down, so Escape shuts the menu rather than reaching
    // the editor's own handler and clearing the selection behind it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const choose = (color: ColorRef) => {
    onChange(color);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const slot = (color: ColorRef, key: string) => (
    <button
      key={key}
      type="button"
      className="swatch"
      aria-pressed={value === color}
      aria-label={`${label} ${slotName(color)}`}
      title={slotName(color)}
      style={swatchStyle(color, theme, channel, ground)}
      onClick={() => {
        choose(color);
      }}
    />
  );

  return (
    <div className="color-chooser grow" ref={wrapperRef}>
      <button
        type="button"
        ref={triggerRef}
        className="color-trigger"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={`${label}: ${slotName(value)}`}
        onClick={() => {
          setOpen((wasOpen) => !wasOpen);
        }}
      >
        <span className="color-trigger-swatch" style={swatchStyle(value, theme, channel, ground)} />
        <span className="color-trigger-caret" aria-hidden="true" />
      </button>
      {open ? (
        <div className={`color-menu raised ${align === "right" ? "align-right" : ""}`} id={menuId}>
          {extras.length > 0 ? (
            <div className="color-menu-extras">
              {extras.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="color-menu-extra"
                  aria-pressed={value === color}
                  aria-label={`${label} ${slotName(color)}`}
                  onClick={() => {
                    choose(color);
                  }}
                >
                  {slotName(color)}
                </button>
              ))}
            </div>
          ) : null}
          <div className="palette">
            {PALETTE_SLOT_NAMES.map((name, index) => slot(index, name))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
