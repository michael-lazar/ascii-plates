import { useState } from "react";
import {
  bindingLabel,
  getBinding,
  HOTKEY_COUNT,
  HOTKEY_KEYS,
  HOTKEY_SETS,
  isBuiltInHotkeySet,
  isHotkeySetModified,
} from "@/core/hotkeys";
import { isShiftEnter } from "@/ui/dom";
import {
  DeleteHotkeySetDialog,
  HotkeySetNameDialog,
  ResetHotkeySetDialog,
} from "@/ui/HotkeySetDialogs";
import { useEditor, useStore } from "@/ui/hooks";
import { ManageMenu } from "@/ui/ManageMenu";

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
 * The set leads the bar, unlabelled, and the keys follow it after a
 * rule. The list picks a set and is as wide as its longest name; the
 * button after it, three dots, opens Manage, what can be done to a set, each item
 * asking first in a dialog, as Theme does.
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
  const [asking, setAsking] = useState<Asking | null>(null);

  const saved = prefs.hotkeySets;
  const active = store.activeHotkeySet();
  const builtIn = isBuiltInHotkeySet(active.id);
  const modified = isHotkeySetModified(active.id, prefs.hotkeyEdits);

  const ask = (what: Asking) => () => {
    setAsking(what);
  };
  const closeDialog = () => {
    setAsking(null);
  };

  const manageMenu = (
    <ManageMenu
      label="Manage hotkey sets"
      title="Manage hotkey sets: add, copy, rename, reset or delete"
      opens="up"
      items={[
        { label: "New Hotkey Set…", onSelect: ask("new") },
        { label: "Duplicate Hotkey Set…", onSelect: ask("duplicate") },
        { label: "Rename Hotkey Set…", disabled: builtIn, onSelect: ask("rename") },
        "separator",
        { label: "Reset Hotkey Set…", disabled: !modified, onSelect: ask("reset") },
        { label: "Delete Hotkey Set…", disabled: builtIn, onSelect: ask("delete") },
      ]}
    />
  );

  return (
    <div className="hotkeybar">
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
        {manageMenu}
      </div>

      <span className="tool-options-rule" aria-hidden="true" />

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
                  // Shift-click and Alt-click from the keyboard: Shift+Enter
                  // binds, and Delete clears, as it removes a swatch.
                  onKeyDown={(event) => {
                    const clear = event.key === "Delete" || event.key === "Backspace";
                    if (!clear && !isShiftEnter(event)) return;
                    event.preventDefault();
                    // Not the window's handler, where Delete clears cells.
                    event.stopPropagation();
                    store.bindHotkey(index, clear ? "" : brush.char);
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
          note="A new hotkey set will be created."
          onSubmit={(name) => store.addHotkeySet(name)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "duplicate" ? (
        <HotkeySetNameDialog
          title="Duplicate Hotkey Set"
          action="Duplicate"
          initialName={`${active.name} copy`}
          note="The current key bindings will be copied to a new hotkey set."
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
