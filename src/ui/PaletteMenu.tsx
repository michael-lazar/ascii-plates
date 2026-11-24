/**
 * The sixteen palette slots in a menu, hung from the control that opened it.
 *
 * Opened by double-clicking Default in the Colors panel, to choose what
 * Default is. No Default or Transparent: Default is what it is choosing,
 * and the default colours have no Transparent. The menu is the palette
 * laid out the same way it is everywhere else in the panel, so the colour
 * chosen is the one seen rather than a name to be looked up; anything
 * else is behind More colors, which hands over to the colour window.
 */

import { useEffect, useRef } from "react";
import { type ColorRef, isPaletteIndex } from "@/core/colors";
import { PALETTE_SLOT_NAMES } from "@/core/themes";
import { arrowsIn } from "@/ui/roving";

export interface PaletteMenuProps {
  /** Accessible name of the menu, and the stem of each swatch's name. */
  label: string;
  value: ColorRef;
  /** The sixteen "#rrggbb" colours the slots are drawn in. */
  palette: readonly string[];
  /** The control the menu hangs from, which has the focus back on close. */
  anchor: React.RefObject<HTMLElement | null>;
  onChoose: (color: ColorRef) => void;
  /** Close the menu for the colour window, to choose a colour of its own. */
  onMore: () => void;
  onClose: () => void;
}

export function PaletteMenu({
  label,
  value,
  palette,
  anchor,
  onChoose,
  onMore,
  onClose,
}: PaletteMenuProps): React.ReactElement {
  const menuRef = useRef<HTMLFieldSetElement>(null);

  // Opened from the keyboard, the arrow keys and Enter need somewhere to
  // start: the slot it is on now, or More colors when it is on none.
  useEffect(() => {
    const menu = menuRef.current;
    (
      menu?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      menu?.querySelector<HTMLElement>(".color-menu-more")
    )?.focus();
  }, []);

  // A press anywhere else closes the menu. Pointerdown rather than click,
  // so reaching for another control does not need two presses.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || anchor.current?.contains(target)) return;
      onClose();
    };
    // Caught on the way down, so Escape shuts the menu rather than reaching
    // the editor's own handler and clearing the selection behind it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
      anchor.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [anchor, onClose]);

  return (
    <fieldset
      className="color-menu raised"
      ref={menuRef}
      aria-label={label}
      onKeyDown={(event) => {
        arrowsIn(event, "button");
      }}
    >
      <div className="palette">
        {PALETTE_SLOT_NAMES.map((name, slot) => (
          <button
            key={name}
            type="button"
            className="swatch"
            aria-pressed={value === slot}
            aria-label={`${label} ${name}`}
            title={name}
            style={{ background: palette[slot] }}
            onClick={() => {
              onChoose(slot);
              onClose();
              anchor.current?.focus();
            }}
          />
        ))}
      </div>
      <button
        type="button"
        className="color-menu-more"
        aria-pressed={!isPaletteIndex(value)}
        onClick={onMore}
      >
        More colors…
      </button>
    </fieldset>
  );
}
