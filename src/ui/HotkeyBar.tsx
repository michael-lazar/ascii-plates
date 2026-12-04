import { useState } from "react";
import { codePointLabel } from "@/core/characters";
import { getBinding, HOTKEY_COUNT, HOTKEY_KEYS, HOTKEY_SETS } from "@/core/hotkeys";
import { graphemeWidth } from "@/core/unicode";
import { CellGlyph, drawsCell } from "@/ui/CellGlyph";
import { HotkeyMenu } from "@/ui/HotkeyMenu";
import { useEditor, useStore } from "@/ui/hooks";
import { MORE_ICON } from "@/ui/icons";
import { useCharacterNames } from "@/ui/useCharacterNames";
import { seatStyle, useGlyphSeat } from "@/ui/useGlyphSeat";

/** Keys to a bank, as on a keyboard: F1-F4, F5-F8, F9-F12. */
const BANK_SIZE = 4;

/** Each bank's key indexes. */
const BANKS: readonly (readonly number[])[] = Array.from(
  { length: HOTKEY_COUNT / BANK_SIZE },
  (_, bank) => Array.from({ length: BANK_SIZE }, (_, i) => bank * BANK_SIZE + i),
);

/** What a readout says when there is nothing to show: a dash, as the status bar's do. */
const UNBOUND = "–";

/**
 * A key's tooltip: the character's name and code point, as the Characters
 * panel gives them, then what a click and a right-click do. The character
 * itself is on the key, so it is not repeated.
 */
export function hotkeyTitle(
  key: string,
  binding: string,
  names: ReadonlyMap<string, string> | null,
): string {
  if (binding === "") return `${key} is unbound\nRight-click to bind the current character.`;
  const label = codePointLabel(binding);
  const name = names?.get(binding);
  const head = name && name !== label ? `${name}\n${label}` : label;
  return `${head}\nClick to select the character. Right-click to edit.`;
}

/**
 * Clear space kept above and below a key's character, in pixels. None:
 * the cell is only seventeen inside its bevel, and a margin made an emoji
 * and a box-drawing rule smaller than they need to be.
 */
const KEY_MARGIN = 0;

/**
 * A key's character, seated in its cell as the status bar seats its own:
 * an emoji is drawn larger than the two columns it takes, and a
 * box-drawing rule taller than its line, so each is scaled down to fit.
 */
function KeyChar({ char }: { char: string }): React.ReactElement {
  const { ref, seat } = useGlyphSeat(char, KEY_MARGIN);
  return (
    <span ref={ref} className="hotkey-char" style={seatStyle(seat)}>
      {char}
    </span>
  );
}

/**
 * The function-key row.
 *
 * The set leads the bar: the list of sets, with no caption, since the
 * F-keys under the keys say what the bar is, and a square button of three
 * dots that opens the Hotkey Editor. The keys follow past a rule, in banks
 * of four as on a keyboard so one can be found by eye, and the whole row
 * is centred in the bar.
 *
 * Clicking a key picks its character, as a click in the Characters panel
 * does: the brush takes it and the Brush tool comes up unless the tool in
 * hand already draws with it. The F-key itself still types in the Text
 * tool. Shift-clicking binds the key to the current character, which is
 * the fastest way to load a set while working, Alt-clicking clears it,
 * and a right-click opens a menu that names both.
 *
 * A built-in set can be rebound like any other and stays one entry in
 * the list, unmarked: its edits are kept until the Hotkey Editor's Reset
 * puts the shipped keys back.
 */
export function HotkeyBar(): React.ReactElement {
  const { prefs, brush, plate } = useEditor();
  const store = useStore();
  const names = useCharacterNames();
  const [menu, setMenu] = useState<{
    index: number;
    x: number;
    y: number;
    byKeyboard: boolean;
  } | null>(null);

  const saved = prefs.hotkeySets;
  const blocks = plate.font.blocks;
  const active = store.activeHotkeySet();

  return (
    <section className="hotkeybar" aria-label="Hotkeys">
      <div className="hotkey-set">
        <select
          className="hotkey-set-select"
          aria-label="Hotkey set"
          value={active.id}
          onChange={(event) => {
            store.setActiveHotkeySet(event.target.value);
          }}
        >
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
        <button
          type="button"
          className="hotkey-set-edit"
          aria-label="Hotkey Editor…"
          title="Hotkey Editor: browse, edit and delete hotkey sets"
          onClick={() => {
            store.showHotkeys();
          }}
        >
          {MORE_ICON}
        </button>
      </div>

      <span className="tool-options-rule" aria-hidden="true" />

      <div className="hotkey-banks">
        {BANKS.map((bank) => (
          <div key={bank[0]} className="hotkey-bank">
            {bank.map((index) => {
              const key = HOTKEY_KEYS[index]!;
              const binding = getBinding(active, index);
              const glyphClass = [
                "hotkey-glyph",
                binding === "" ? "is-empty" : "",
                binding !== "" && graphemeWidth(binding) === 2 ? "is-wide" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <button
                  key={key}
                  type="button"
                  className="hotkey"
                  data-shortcut={key}
                  aria-label={`${key}, ${binding === "" ? "unbound" : binding}`}
                  title={hotkeyTitle(key, binding, names)}
                  onClick={(event) => {
                    const held = store.heldModifiers();
                    store.releaseLatchedKeys();
                    if (event.shiftKey || held.shift) store.bindHotkey(index, brush.char);
                    else if (event.altKey || held.alt) store.bindHotkey(index, "");
                    else if (binding !== "") store.chooseBrushChar(binding);
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ index, x: event.clientX, y: event.clientY, byKeyboard: false });
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))
                      return;
                    event.preventDefault();
                    event.stopPropagation();
                    const box = event.currentTarget.getBoundingClientRect();
                    setMenu({ index, x: box.left, y: box.top, byKeyboard: true });
                  }}
                >
                  <span className={glyphClass}>
                    {binding === "" ? (
                      UNBOUND
                    ) : drawsCell(binding, blocks) ? (
                      <CellGlyph char={binding} className="cell-glyph" />
                    ) : (
                      <KeyChar char={binding} />
                    )}
                  </span>
                  <span className="hotkey-key">{key}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {menu ? (
        <HotkeyMenu
          setId={active.id}
          index={menu.index}
          at={menu}
          byKeyboard={menu.byKeyboard}
          onClose={() => {
            setMenu(null);
          }}
        />
      ) : null}
    </section>
  );
}
