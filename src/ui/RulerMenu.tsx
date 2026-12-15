import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { focusAfterMenu } from "@/ui/dom";
import { useEditor, useStore } from "@/ui/hooks";
import { menuArrows } from "@/ui/roving";

interface RulerMenuProps {
  /** The mark or span right-clicked, by its place in the plate's list, or null for the bare ruler. */
  index: number | null;
  /** Where it was asked for, in viewport pixels. */
  at: { x: number; y: number };
  onClose: () => void;
}

/** The widest the menu gets, so it can be kept inside the window before it is measured. */
const MENU_WIDTH = 180;

/**
 * A ruler's menu, from a right-click on it: delete the mark or span under
 * the pointer, or clear them all. There is no clearing one ruler alone:
 * Photoshop has only Clear Guides, and a second command a word apart from
 * the first read as the same one.
 *
 * Opened and closed as a key's menu on the hotkey bar is.
 */
export function RulerMenu({ index, at, onClose }: RulerMenuProps): React.ReactElement {
  const { plate } = useEditor();
  const store = useStore();
  const menuRef = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => document.activeElement);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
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

  const mark = index === null ? undefined : plate.rulerMarks[index];
  const items = [
    ...(mark && index !== null
      ? [
          {
            label: mark.kind === "mark" ? "Delete Mark" : "Delete Span",
            disabled: false,
            onSelect: () => store.deleteRulerMark(index),
          },
          "separator" as const,
        ]
      : []),
    {
      label: "Clear Ruler Marks",
      disabled: plate.rulerMarks.length === 0,
      onSelect: () => store.clearRulerMarks(),
    },
  ];

  const left = Math.max(0, Math.min(at.x, window.innerWidth - MENU_WIDTH));
  return (
    <div
      ref={menuRef}
      className="menu ruler-menu"
      role="menu"
      aria-label="Ruler menu"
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
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            <span>{item.label}</span>
          </button>
        ),
      )}
    </div>
  );
}
