import { useState } from "react";
import {
  bindingLabel,
  getBinding,
  HOTKEY_KEYS,
  HOTKEY_SETS,
  isBuiltInHotkeySet,
  isHotkeySetModified,
} from "@/core/hotkeys";
import { useEditor, useStore } from "@/ui/hooks";

/**
 * The function-key row.
 *
 * Clicking a key types its binding. Shift-clicking binds it to the current
 * character instead, which is the fastest way to load a set while working.
 *
 * The set list works as the Theme list does: the built-in sets, then your
 * own, and a built-in set that has been rebound shown on its own at the
 * top as modified, with its plain name below to put its keys back.
 */
export function HotkeyBar(): React.ReactElement {
  const { prefs, brush } = useEditor();
  const store = useStore();
  const [renaming, setRenaming] = useState(false);

  const saved = prefs.hotkeySets;
  const active = store.activeHotkeySet();
  const builtIn = isBuiltInHotkeySet(active.id);
  const modified = isHotkeySetModified(active.id, prefs.hotkeyEdits);

  return (
    <div className="hotkeybar">
      {HOTKEY_KEYS.map((key, index) => {
        const binding = getBinding(active, index);
        return (
          <button
            key={key}
            type="button"
            className="hotkey"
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

      <div className="row grow hotkey-set">
        {renaming && !builtIn ? (
          <input
            type="text"
            className="grow"
            // biome-ignore lint/a11y/noAutofocus: the field opens on demand, for one edit
            autoFocus
            defaultValue={active.name}
            aria-label="Hotkey set name"
            onBlur={(event) => {
              // A blank or refused name keeps the old one.
              store.renameHotkeySet(active.id, event.target.value);
              setRenaming(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") setRenaming(false);
            }}
          />
        ) : (
          <select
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
        )}

        <button
          type="button"
          title="Rename this set"
          disabled={builtIn}
          onClick={() => {
            setRenaming(true);
          }}
        >
          Rename
        </button>
        <button
          type="button"
          title="Add an empty set"
          onClick={() => {
            store.addHotkeySet();
          }}
        >
          New
        </button>
        <button
          type="button"
          title="Delete this set"
          disabled={builtIn}
          onClick={() => {
            store.deleteHotkeySet(active.id);
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
