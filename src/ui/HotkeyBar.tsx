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
import {
  DeleteHotkeySetDialog,
  HotkeySetNameDialog,
  ResetHotkeySetDialog,
} from "@/ui/HotkeySetDialogs";
import { useEditor, useStore } from "@/ui/hooks";
import { MORE_ICON } from "@/ui/icons";

/** Keys to a bank, as on a keyboard: F1-F4, F5-F8, F9-F12. */
const BANK_SIZE = 4;

/** Each bank's key indexes. */
const BANKS: readonly (readonly number[])[] = Array.from(
  { length: HOTKEY_COUNT / BANK_SIZE },
  (_, bank) => Array.from({ length: BANK_SIZE }, (_, i) => bank * BANK_SIZE + i),
);

type Asking = "rename" | "new" | "duplicate" | "reset" | "delete";

/**
 * The function-key row.
 *
 * The set follows the keys, after a rule, and sits beside them rather
 * than across the window. It goes unlabelled: a list of set names beside
 * twelve keys says what it is, and its tooltip names it. The list picks a set and is as
 * wide as its longest name; the button after it, three dots, opens
 * Manage, what can be done to a set, each item asking first in a dialog,
 * as Theme does.
 *
 * Clicking a key types its binding. Shift-clicking binds it to the
 * current character instead, which is the fastest way to load a set
 * while working, and Alt-clicking clears it.
 *
 * The keys sit in banks of four, as on a keyboard, so one can be found by
 * eye.
 *
 * A built-in set that has been rebound stays one entry in the list,
 * marked with an asterisk as an edited file is, whether or not it is the
 * one in use, and Manage has Reset to put its keys back.
 */
export function HotkeyBar(): React.ReactElement {
  const { prefs, brush } = useEditor();
  const store = useStore();
  const [manageOpen, setManageOpen] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const manageMenuRef = useRef<HTMLDivElement>(null);
  const manageRef = useRef<HTMLButtonElement>(null);

  const saved = prefs.hotkeySets;
  const active = store.activeHotkeySet();
  const builtIn = isBuiltInHotkeySet(active.id);
  const modified = isHotkeySetModified(active.id, prefs.hotkeyEdits);

  // Opened, the menu takes the focus so the keyboard can reach it. A press
  // anywhere else, or Escape, closes it; Escape is caught on the way down
  // so it does not also reach the editor and clear the selection.
  useEffect(() => {
    if (!manageOpen) return;
    manageMenuRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      // The button toggles it, on its click.
      if (manageMenuRef.current?.contains(target) || manageRef.current?.contains(target)) return;
      setManageOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setManageOpen(false);
      manageRef.current?.focus();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [manageOpen]);

  const ask = (what: Asking) => () => {
    setManageOpen(false);
    setAsking(what);
  };
  const closeDialog = () => {
    setAsking(null);
  };

  const manageButton = (
    <div className="hotkey-manage">
      <button
        ref={manageRef}
        type="button"
        className="hotkey-manage-button"
        aria-label="Manage hotkey sets"
        title="Manage hotkey sets: add, copy, rename, reset or delete"
        aria-haspopup="menu"
        aria-expanded={manageOpen}
        onClick={() => {
          setManageOpen((open) => !open);
        }}
      >
        {MORE_ICON}
      </button>
      {manageOpen ? (
        <div
          ref={manageMenuRef}
          className="menu hotkey-menu"
          role="menu"
          aria-label="Manage hotkey sets"
        >
          <button type="button" className="menu-item" role="menuitem" onClick={ask("new")}>
            <span>New Set…</span>
          </button>
          <button type="button" className="menu-item" role="menuitem" onClick={ask("duplicate")}>
            <span>Duplicate Set…</span>
          </button>
          <button
            type="button"
            className="menu-item"
            role="menuitem"
            disabled={builtIn}
            onClick={ask("rename")}
          >
            <span>Rename Set…</span>
          </button>
          <div className="menu-separator" />
          <button
            type="button"
            className="menu-item"
            role="menuitem"
            disabled={!modified}
            onClick={ask("reset")}
          >
            <span>Reset {active.name}…</span>
          </button>
          <button
            type="button"
            className="menu-item"
            role="menuitem"
            disabled={builtIn}
            onClick={ask("delete")}
          >
            <span>Delete Set…</span>
          </button>
        </div>
      ) : null}
    </div>
  );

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
                      ? `${key}: unbound (Shift-click to bind the current character)`
                      : `${key}: ${binding} (Shift-click to rebind, Alt-click to clear)`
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

      <span className="tool-options-rule" aria-hidden="true" />

      <div className="hotkey-set">
        <select
          className="hotkey-set-select"
          title={modified ? `${active.name} (modified)` : undefined}
          aria-label="Hotkey set"
          value={active.id}
          onChange={(event) => {
            store.setActiveHotkeySet(event.target.value);
          }}
        >
          <optgroup label="Built-in">
            {HOTKEY_SETS.map((set) => (
              <option key={set.id} value={set.id}>
                {isHotkeySetModified(set.id, prefs.hotkeyEdits) ? `${set.name}*` : set.name}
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
        {manageButton}
      </div>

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
          note="All keys start empty. Shift-click a key to put the current character on it."
          onSubmit={(name) => store.addHotkeySet(name)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "duplicate" ? (
        <HotkeySetNameDialog
          title="Duplicate Hotkey Set"
          action="Duplicate"
          initialName={`${active.name} copy`}
          note="The new set starts with the same keys as this one."
          onSubmit={(name) => store.addHotkeySet(name, active.bindings)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "reset" ? (
        <ResetHotkeySetDialog setId={active.id} name={active.name} onClose={closeDialog} />
      ) : null}
      {asking === "delete" ? (
        <DeleteHotkeySetDialog setId={active.id} name={active.name} onClose={closeDialog} />
      ) : null}
    </div>
  );
}
