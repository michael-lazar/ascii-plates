/**
 * The Hotkey Editor: every hotkey set, to look through, choose, make,
 * save as your own, rename, reset and delete, and the keys of the chosen
 * one to type into.
 *
 * The Theme Editor's shape: the list at the left, built-in sets then
 * saved ones, opening with the set in use selected; the chosen set at
 * the right in a group box named for it, with its twelve keys as fields
 * and the commands that act on it; Use and Close at the foot. A change
 * to a key takes at once, as a bind on the bar does, so there is nothing
 * to save: Use only puts the chosen set on the bar.
 *
 * Most of the characters a key holds are not on a keyboard, which is the
 * point of the keys. A field takes a paste as well as a keystroke, and
 * the character's name beside it, over its code point, tells one
 * box-drawing corner from another.
 */

import { useEffect, useId, useState } from "react";
import { codePointLabel } from "@/core/characters";
import {
  findHotkeySet,
  getBinding,
  HOTKEY_KEYS,
  HOTKEY_SETS,
  isBuiltInHotkeySet,
  isHotkeySetModified,
} from "@/core/hotkeys";
import { type Mark, marked, spoken } from "@/core/marks";
import { toGraphemes } from "@/core/unicode";
import { CellGlyph, drawsCell } from "@/ui/CellGlyph";
import { HotkeyMenu } from "@/ui/HotkeyMenu";
import { DeleteHotkeySetDialog, ResetHotkeySetDialog } from "@/ui/HotkeySetDialogs";
import { useEditor, useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";
import { NameDialog } from "@/ui/NameDialog";
import { useRoving } from "@/ui/roving";
import { useCharacterNames } from "@/ui/useCharacterNames";

type Asking = "new" | "saveAs" | "rename" | "delete" | "reset";

/**
 * The character a key's field now holds, from what was typed or pasted
 * into it: the first grapheme of what was added after what it held, or
 * of a value that replaced it. Blanks do not count, so clearing the
 * field or typing a space unbinds the key.
 */
export function typedBinding(previous: string, value: string): string {
  const added =
    previous !== "" && value.startsWith(previous) ? value.slice(previous.length) : value;
  return toGraphemes(added).find((g) => g.trim() !== "") ?? "";
}

interface HotkeysWindowProps {
  onClose: () => void;
}

export function HotkeysWindow({ onClose }: HotkeysWindowProps): React.ReactElement {
  const { prefs, plate } = useEditor();
  const store = useStore();
  const names = useCharacterNames();
  const fieldId = useId();
  const blocks = plate.font.blocks;

  const { hotkeySets: saved, hotkeyEdits: edits, activeHotkeySetId: activeId } = prefs;
  const [selectedId, setSelectedId] = useState(activeId);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [menu, setMenu] = useState<{ index: number; x: number; y: number } | null>(null);

  // A set deleted from under the selection, or gone from another window's
  // save, gives way to the one in use.
  const selected = findHotkeySet(selectedId, saved, edits);
  useEffect(() => {
    if (!selected) setSelectedId(activeId);
  }, [selected, activeId]);
  const current = selected ?? store.activeHotkeySet();

  const entries = [...HOTKEY_SETS, ...saved];
  const list = useRoving(
    entries.length,
    Math.max(
      0,
      entries.findIndex((set) => set.id === current.id),
    ),
  );

  const builtIn = isBuiltInHotkeySet(current.id);
  const edited = isHotkeySetModified(current.id, edits);
  const inUse = current.id === activeId;

  // A built-in set with edits is not marked: Reset says so, and a saved
  // set has no shipped keys to differ from, so the mark would be uneven.
  const marksOf = (id: string): Mark[] => (id === activeId ? ["in use"] : []);

  const use = (id: string) => {
    store.setActiveHotkeySet(id);
  };
  const closeDialog = () => {
    setAsking(null);
  };

  const row = (set: { id: string; name: string }, index: number) => {
    const on = set.id === current.id;
    const marks = marksOf(set.id);
    const own = !isBuiltInHotkeySet(set.id);
    return (
      <button
        key={set.id}
        type="button"
        role="option"
        aria-selected={on}
        aria-label={spoken(set.name, marks)}
        className="themes-row hotkeys-row"
        {...list.item(index)}
        onFocus={() => {
          list.item(index).onFocus();
          setSelectedId(set.id);
        }}
        onClick={(event) => {
          setSelectedId(set.id);
          if (event.detail === 2) use(set.id);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            use(set.id);
          } else if (event.key === "F2" && own) {
            event.preventDefault();
            setAsking("rename");
          } else if ((event.key === "Delete" || event.key === "Backspace") && own) {
            event.preventDefault();
            event.stopPropagation();
            setAsking("delete");
          }
        }}
      >
        <span className="themes-row-name">
          {set.name}
          {marks.length > 0 ? (
            <span className="hint themes-row-meta">{marked("", marks)}</span>
          ) : null}
        </span>
      </button>
    );
  };

  const keyRow = (index: number) => {
    const key = HOTKEY_KEYS[index]!;
    const binding = getBinding(current, index);
    const id = `${fieldId}-${key}`;
    // The name over the code point, or the code point alone when the
    // character has no name of its own.
    let lines = ["unbound"];
    if (binding !== "") {
      const label = codePointLabel(binding);
      const name = names?.get(binding);
      lines = name && name !== label ? [name, label] : [label];
    }
    return (
      <div key={key} className="hotkeys-key-row">
        <label className="hotkeys-key" htmlFor={id}>
          {key}
        </label>
        {/*
         * A block element is drawn over its field as the canvas would draw
         * it, in one cell's width in the middle of the field, with the
         * field's own text made clear so the two do not show at once. The
         * field still takes the focus, the caret and a paste.
         */}
        <span className="hotkeys-cell">
          <input
            id={id}
            type="text"
            className={drawsCell(binding, blocks) ? "hotkeys-field is-drawn" : "hotkeys-field"}
            value={binding}
            onChange={(event) => {
              store.bindHotkey(index, typedBinding(binding, event.target.value), current.id);
            }}
            onFocus={(event) => {
              event.currentTarget.select();
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu({ index, x: event.clientX, y: event.clientY });
            }}
          />
          {drawsCell(binding, blocks) ? (
            <CellGlyph char={binding} className="cell-glyph hotkeys-drawn" />
          ) : null}
        </span>
        <span className="hint hotkeys-name" title={lines.join(" · ")}>
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      </div>
    );
  };

  return (
    <>
      <Modal
        title="Hotkey Editor"
        className="modal-themes modal-hotkeys"
        onClose={onClose}
        onSubmit={() => {
          if (!inUse) use(current.id);
        }}
      >
        <div className="themes">
          <div className="themes-main hotkeys-main">
            <div className="themes-side hotkeys-side">
              <div
                className="themes-list well"
                role="listbox"
                aria-label="Hotkey sets"
                {...list.group}
              >
                <div className="hint themes-heading">Built-in</div>
                {HOTKEY_SETS.map((set, i) => row(set, i))}
                <div className="hint themes-heading">Saved</div>
                {saved.length > 0 ? (
                  saved.map((set, i) => row(set, HOTKEY_SETS.length + i))
                ) : (
                  <div className="hint themes-empty">No saved hotkeys yet</div>
                )}
              </div>
              <button
                type="button"
                title="Make a new hotkey set"
                onClick={() => {
                  setAsking("new");
                }}
              >
                New…
              </button>
            </div>

            <div className="themes-detail">
              <fieldset className="themes-group hotkeys-group">
                <legend className="themes-name">Hotkey Set: {current.name}</legend>
                <div className="hotkeys-keys">{HOTKEY_KEYS.map((_, index) => keyRow(index))}</div>
                <div className="hint">Type or paste a character into a key.</div>
                <div className="themes-actions">
                  <button
                    type="button"
                    title="Save these keys as a new hotkey set"
                    onClick={() => {
                      setAsking("saveAs");
                    }}
                  >
                    Save As…
                  </button>
                  <button
                    type="button"
                    disabled={!edited}
                    title={edited ? "Undo the changes to this hotkey set" : "No changes to undo"}
                    onClick={() => {
                      setAsking("reset");
                    }}
                  >
                    Reset
                  </button>
                  <span className="grow" />
                  <button
                    type="button"
                    disabled={builtIn}
                    title={
                      builtIn ? "Built-in hotkeys cannot be renamed" : "Rename this hotkey set (F2)"
                    }
                    onClick={() => {
                      setAsking("rename");
                    }}
                  >
                    Rename…
                  </button>
                  <button
                    type="button"
                    disabled={builtIn}
                    title={
                      builtIn ? "Built-in hotkeys cannot be deleted" : "Delete this hotkey set"
                    }
                    onClick={() => {
                      setAsking("delete");
                    }}
                  >
                    Delete…
                  </button>
                </div>
              </fieldset>
            </div>
          </div>

          <div className="row modal-actions modal-actions-end">
            <button
              type="submit"
              disabled={inUse}
              title={inUse ? "This hotkey set is already in use" : "Use this hotkey set"}
            >
              Use
            </button>
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </Modal>

      {menu ? (
        <HotkeyMenu
          setId={current.id}
          index={menu.index}
          at={menu}
          onClose={() => {
            setMenu(null);
          }}
        />
      ) : null}

      {asking === "new" ? (
        <NameDialog
          title="New Hotkey Set"
          action="Create"
          initialName={store.nextHotkeySetName()}
          note="A new blank hotkey set will be created."
          onSubmit={(name) => {
            const added = store.addHotkeySet(name);
            if (added) setSelectedId(store.getState().prefs.activeHotkeySetId);
            return added;
          }}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "saveAs" ? (
        <NameDialog
          title="Save Hotkey Set As"
          action="Save"
          initialName={`${current.name} copy`}
          onSubmit={(name) => {
            const saved = store.saveHotkeySetAs(current.id, name);
            if (saved) setSelectedId(store.getState().prefs.activeHotkeySetId);
            return saved;
          }}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "rename" ? (
        <NameDialog
          title="Rename Hotkey Set"
          action="Rename"
          initialName={current.name}
          onSubmit={(name) => store.renameHotkeySet(current.id, name)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "delete" ? (
        <DeleteHotkeySetDialog setId={current.id} name={current.name} onClose={closeDialog} />
      ) : null}
      {asking === "reset" ? (
        <ResetHotkeySetDialog setId={current.id} name={current.name} onClose={closeDialog} />
      ) : null}
    </>
  );
}
