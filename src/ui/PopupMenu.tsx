import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { focusAfterMenu } from "@/ui/dom";
import { menuArrows } from "@/ui/roving";

export interface PopupItem {
  label: string;
  disabled?: boolean;
  /**
   * For one of a set of choices: whether it is the one chosen, ticked with
   * a dot as the menu bar's radios are. For a switch, with `checkbox`,
   * whether it is on, ticked as the menu bar's checkboxes are.
   */
  checked?: boolean;
  /** A switch of its own rather than one of a set of choices. */
  checkbox?: boolean;
  /** The key that does the same, written at the right as the menu bar's shortcuts are. */
  shortcut?: string;
  onSelect: () => void;
}

interface PopupMenuProps {
  /** The menu's name for a screen reader. */
  label: string;
  items: readonly (PopupItem | "separator")[];
  /** Where it was asked for, in viewport pixels. */
  at: { x: number; y: number };
  onClose: () => void;
}

/** The widest the menu gets, so it can be kept inside the window before it is measured. */
const MENU_WIDTH = 180;

/**
 * A menu down from the pointer, from a right-click: on a ruler, or on the
 * Guides button. The menu itself takes the focus, as the status bar's view
 * menu does when clicked, so no item is lit before the pointer or an arrow
 * key reaches it; a click outside or Escape closes it.
 */
export function PopupMenu({ label, items, at, onClose }: PopupMenuProps): React.ReactElement {
  const menuRef = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => document.activeElement);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    menuRef.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      close.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    return () => {
      if (menu?.contains(document.activeElement)) focusAfterMenu(opener, false);
    };
  }, [opener]);

  const left = Math.max(0, Math.min(at.x, window.innerWidth - MENU_WIDTH));
  return (
    <div
      ref={menuRef}
      className="menu popup-menu"
      role="menu"
      aria-label={label}
      tabIndex={-1}
      style={{ left, top: at.y }}
      onKeyDown={menuArrows}
    >
      {items.map((item, i) =>
        item === "separator" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the list is fixed
          <div key={`separator-${i}`} className="menu-separator" />
        ) : (
          <button
            key={item.label}
            type="button"
            className="menu-item"
            role={
              item.checked === undefined
                ? "menuitem"
                : item.checkbox
                  ? "menuitemcheckbox"
                  : "menuitemradio"
            }
            {...(item.checked === undefined
              ? {}
              : { "aria-checked": item.checked, "data-checked": item.checked })}
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            <span>{item.label}</span>
            {item.shortcut ? <span className="menu-shortcut">{item.shortcut}</span> : null}
          </button>
        ),
      )}
    </div>
  );
}
