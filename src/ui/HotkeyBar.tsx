import { useState } from "react";
import { bindingLabel, createHotkeySet, getBinding, HOTKEY_KEYS, setBinding } from "@/core/hotkeys";
import { useEditor, useStore } from "@/ui/hooks";

/**
 * The function-key row.
 *
 * Clicking a key types its binding. Shift-clicking binds it to the current
 * character instead, which is the fastest way to load a set while working.
 */
export function HotkeyBar(): React.ReactElement {
  const { prefs, brush } = useEditor();
  const store = useStore();
  const [renaming, setRenaming] = useState(false);

  const sets = prefs.hotkeySets;
  const active = sets.find((s) => s.id === prefs.activeHotkeySetId) ?? sets[0];

  const rebind = (index: number, value: string) => {
    if (!active) return;
    store.setHotkeySets(
      sets.map((set) => (set.id === active.id ? setBinding(set, index, value) : set)),
    );
  };

  return (
    <div className="hotkeybar">
      <div className="hotkey-keys">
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
                if (event.shiftKey) rebind(index, brush.char);
                else if (event.altKey) rebind(index, "");
                else store.pressHotkey(index);
              }}
            >
              <span className="hotkey-glyph">{bindingLabel(binding, 2)}</span>
              <span className="hotkey-key">{key}</span>
            </button>
          );
        })}
      </div>

      <div className="row hotkey-sets">
        {renaming && active ? (
          <input
            type="text"
            className="grow"
            // biome-ignore lint/a11y/noAutofocus: the field opens on demand, for one edit
            autoFocus
            defaultValue={active.name}
            aria-label="Hotkey set name"
            onBlur={(event) => {
              const name = event.target.value.trim();
              store.setHotkeySets(
                sets.map((set) =>
                  set.id === active.id ? { ...set, name: name || set.name } : set,
                ),
              );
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
            value={active?.id ?? ""}
            onChange={(event) => {
              store.setActiveHotkeySet(event.target.value);
            }}
          >
            {sets.map((set) => (
              <option key={set.id} value={set.id}>
                {set.name}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          title="Rename this set"
          disabled={!active}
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
            const created = createHotkeySet(`Set ${sets.length + 1}`);
            store.setHotkeySets([...sets, created], created.id);
          }}
        >
          New
        </button>
        <button
          type="button"
          title="Delete this set"
          disabled={sets.length <= 1 || !active}
          onClick={() => {
            if (!active) return;
            store.setHotkeySets(sets.filter((set) => set.id !== active.id));
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
