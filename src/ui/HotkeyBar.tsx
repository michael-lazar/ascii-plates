import { useEffect, useRef, useState } from "react";
import {
  bindingLabel,
  getBinding,
  HOTKEY_COUNT,
  HOTKEY_KEYS,
  HOTKEY_SETS,
  isBuiltInHotkeySet,
  isHotkeySetModified,
} from "@/core/hotkeys";
import { DeleteHotkeySetDialog, HotkeySetNameDialog } from "@/ui/HotkeySetDialogs";
import { useEditor, useStore } from "@/ui/hooks";
import { MENU_ICON } from "@/ui/icons";

/** Keys to a bank, as on a keyboard: F1-F4, F5-F8, F9-F12. */
const BANK_SIZE = 4;

/** Each bank's key indexes. */
const BANKS: readonly (readonly number[])[] = Array.from(
  { length: HOTKEY_COUNT / BANK_SIZE },
  (_, bank) => Array.from({ length: BANK_SIZE }, (_, i) => bank * BANK_SIZE + i),
);

type Asking = "rename" | "new" | "duplicate" | "delete";

/**
 * The function-key row.
 *
 * Clicking a key types its binding. Shift-clicking binds it to the current
 * character instead, which is the fastest way to load a set while working.
 *
 * The keys sit in banks of four, as on a keyboard, so one can be found by
 * eye. The set they come from follows them, in a group box with an Edit
 * menu whose every item asks first, in a dialog, as Theme does.
 *
 * The set list works as the Theme list does: the built-in sets, then your
 * own, and a built-in set that has been rebound shown on its own at the
 * top as modified, with its plain name below to put its keys back.
 */
export function HotkeyBar(): React.ReactElement {
  const { prefs, brush } = useEditor();
  const store = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);

  const saved = prefs.hotkeySets;
  const active = store.activeHotkeySet();
  const builtIn = isBuiltInHotkeySet(active.id);
  const modified = isHotkeySetModified(active.id, prefs.hotkeyEdits);

  // Opened, the menu takes the focus so the keyboard can reach it. A press
  // anywhere else, or Escape, closes it; Escape is caught on the way down
  // so it does not also reach the editor and clear the selection.
  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      // The Edit button toggles it, on its click.
      if (menuRef.current?.contains(target) || editRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMenuOpen(false);
      editRef.current?.focus();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [menuOpen]);

  const ask = (what: Asking) => () => {
    setMenuOpen(false);
    setAsking(what);
  };
  const closeDialog = () => {
    setAsking(null);
  };

  return (
    <div className="hotkeybar">
      <div className="hotkey-banks">
        {BANKS.map((bank) => (
          <div key={bank[0]} className="hotkey-bank">
            {bank.map((index) => {
              const key = HOTKEY_KEYS[index]!;
              const binding = getBinding(active, index);
              return (
                <button
                  key={key}
                  type="button"
                  className="hotkey"
                  data-shortcut={key}
                  title={
                    binding === ""
                      ? `${key}: unbound — shift-click to bind the current character`
                      : `${key}: ${binding} — shift-click to rebind, alt-click to clear`
                  }
                  onClick={(event) => {
                    if (event.shiftKey) store.bindHotkey(index, brush.char);
                    else if (event.altKey) store.bindHotkey(index, "");
                    else store.pressHotkey(index);
                  }}
                >
                  <span className="hotkey-glyph">{bindingLabel(binding, 2)}</span>
                  <span className="hotkey-key">{key}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <fieldset className="hotkey-set">
        <legend>Hotkey Set</legend>
        <div className="row">
          <select
            className="grow"
            aria-label="Hotkey set"
            value={active.id}
            onChange={(event) => {
              store.setActiveHotkeySet(event.target.value);
            }}
          >
            {/* First, so the select shows it. */}
            {modified ? <option value={active.id}>{active.name} (modified)</option> : null}
            <optgroup label="Built-in">
              {HOTKEY_SETS.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.name}
                </option>
              ))}
            </optgroup>
            {saved.length > 0 ? (
              <optgroup label="Saved">
                {saved.map((set) => (
                  <option key={set.id} value={set.id}>
                    {set.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>

          <div className="hotkey-edit">
            <button
              ref={editRef}
              type="button"
              className="hotkey-edit-button"
              title="Rename, add, copy or delete hotkey sets"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((open) => !open);
              }}
            >
              Edit {MENU_ICON}
            </button>
            {menuOpen ? (
              <div ref={menuRef} className="menu hotkey-menu" role="menu" aria-label="Hotkey set">
                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  disabled={builtIn}
                  onClick={ask("rename")}
                >
                  <span>Rename…</span>
                </button>
                <button type="button" className="menu-item" role="menuitem" onClick={ask("new")}>
                  <span>New…</span>
                </button>
                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  onClick={ask("duplicate")}
                >
                  <span>Duplicate…</span>
                </button>
                <div className="menu-separator" />
                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  disabled={builtIn}
                  onClick={ask("delete")}
                >
                  <span>Delete…</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </fieldset>

      {asking === "rename" ? (
        <HotkeySetNameDialog
          title="Rename Hotkey Set"
          action="Rename"
          initialName={active.name}
          onSubmit={(name) => store.renameHotkeySet(active.id, name)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "new" ? (
        <HotkeySetNameDialog
          title="New Hotkey Set"
          action="Create"
          initialName={store.nextHotkeySetName()}
          note="Starts with every key unbound. Shift-click a key to bind the current character."
          onSubmit={(name) => store.addHotkeySet(name)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "duplicate" ? (
        <HotkeySetNameDialog
          title="Duplicate Hotkey Set"
          action="Duplicate"
          initialName={`${active.name} copy`}
          note="Copies all twelve keys into a new set of your own."
          onSubmit={(name) => store.addHotkeySet(name, active.bindings)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "delete" ? (
        <DeleteHotkeySetDialog setId={active.id} name={active.name} onClose={closeDialog} />
      ) : null}
    </div>
  );
}
