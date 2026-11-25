import { useEffect, useRef, useState } from "react";
import { MORE_ICON } from "@/ui/icons";
import { menuArrows } from "@/ui/roving";

/** One command in the menu, or a separator between groups of them. */
export type ManageItem =
  | { label: string; shortcut?: string; disabled?: boolean; onSelect: () => void }
  | "separator";

interface ManageMenuProps {
  /** What the button is called, to a screen reader and as the menu's name. */
  label: string;
  title: string;
  /** Which way the menu opens: up from a bar at the window's foot, down from a panel. */
  opens: "up" | "down";
  items: readonly ManageItem[];
  /** What the button shows, when it is not the three dots: a labelled button such as Import. */
  face?: React.ReactNode;
  /** A class for the whole, to size the button and place the menu. */
  className?: string;
}

/**
 * The three-dot button beside a list of saved things, and the menu of
 * what can be done to the one chosen: the hotkey sets and the themes.
 *
 * Opened, the menu takes the focus so the keyboard can reach it: from the
 * keyboard on its first item, and from a click on the menu itself, so no
 * item is lit until the arrows or the pointer pick one. A press
 * anywhere else, or Escape, closes it; Escape is caught on the way down
 * so it does not also reach the editor and clear the selection.
 */
export function ManageMenu({
  label,
  title,
  opens,
  items,
  face,
  className,
}: ManageMenuProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  // Whether the keyboard opened it, which is when an item starts lit.
  const byKeyboard = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    if (byKeyboard.current) menu?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    else menu?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      // The button toggles it, on its click.
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div className={className ? `manage ${className}` : "manage"}>
      <button
        ref={buttonRef}
        type="button"
        className="manage-button"
        aria-label={label}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          // A click from Enter or Space has no count, and is the keyboard's.
          byKeyboard.current = event.detail === 0;
          setOpen((was) => !was);
        }}
      >
        {face ?? MORE_ICON}
      </button>
      {open ? (
        <div
          ref={menuRef}
          className={`menu manage-menu manage-menu-${opens}`}
          role="menu"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={menuArrows}
        >
          {items.map((item, i) =>
            item === "separator" ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: the list is fixed in each place it is used
              <div key={`separator-${i}`} className="menu-separator" />
            ) : (
              <button
                key={item.label}
                type="button"
                className="menu-item"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
              >
                <span>{item.label}</span>
                {item.shortcut ? <span className="menu-shortcut">{item.shortcut}</span> : null}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
