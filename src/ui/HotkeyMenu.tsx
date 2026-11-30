import { useEffect, useRef } from "react";
import { findHotkeySet, getBinding, HOTKEY_KEYS } from "@/core/hotkeys";
import { useEditor, useStore } from "@/ui/hooks";
import { menuArrows } from "@/ui/roving";

interface HotkeyMenuProps {
  /** The set the key belongs to. */
  setId: string;
  index: number;
  /** Where it was asked for, in viewport pixels: the pointer, or a key's corner from the keyboard. */
  at: { x: number; y: number };
  onClose: () => void;
}

/** The widest the menu gets, so it can be kept inside the window before it is measured. */
const MENU_WIDTH = 200;

/**
 * A key's menu, from a right-click on the bar or in the Hotkey Editor:
 * bind the current character to it, clear it, or open the editor. The
 * first two name the modifier that does the same without the menu, so
 * the fast way is taught by the discoverable one.
 *
 * Opened, the menu takes the focus so the keyboard can reach it, and
 * closes on a press anywhere else or on Escape, which is caught on the
 * way down so it does not also reach the editor or close a window.
 */
export function HotkeyMenu({ setId, index, at, onClose }: HotkeyMenuProps): React.ReactElement {
  const { prefs, brush } = useEditor();
  const store = useStore();
  const menuRef = useRef<HTMLDivElement>(null);

  const key = HOTKEY_KEYS[index] ?? "";
  const set = findHotkeySet(setId, prefs.hotkeySets, prefs.hotkeyEdits);
  const binding = set ? getBinding(set, index) : "";

  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  const items = [
    {
      label: `Bind “${brush.char}”`,
      shortcut: "Shift-click",
      disabled: brush.char === "" || binding === brush.char,
      onSelect: () => store.bindHotkey(index, brush.char, setId),
    },
    {
      label: `Clear ${key}`,
      shortcut: "Alt-click",
      disabled: binding === "",
      onSelect: () => store.bindHotkey(index, "", setId),
    },
    "separator" as const,
    { label: "Hotkey Editor…", onSelect: () => store.showHotkeys() },
  ];

  // Up from the point asked at, which is a bar at the window's foot or a
  // field in a window, and kept inside the window's width.
  const left = Math.max(0, Math.min(at.x, window.innerWidth - MENU_WIDTH));
  return (
    <div
      ref={menuRef}
      className="menu hotkey-menu"
      role="menu"
      aria-label={`${key} menu`}
      tabIndex={-1}
      style={{ left, bottom: Math.max(0, window.innerHeight - at.y) }}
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
            role="menuitem"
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
