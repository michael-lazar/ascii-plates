import { useLayoutEffect, useRef, useState } from "react";
import { characterTooltip, describeCharacter } from "@/core/characters";
import { resolveColor } from "@/core/colors";
import { getBinding, HOTKEY_KEYS, HOTKEY_SETS } from "@/core/hotkeys";
import { plateTheme } from "@/core/plate";
import { graphemeWidth } from "@/core/unicode";
import { drawingFamily } from "@/render/metrics";
import { CellGlyph, drawsCell } from "@/ui/CellGlyph";
import { HotkeyMenu } from "@/ui/HotkeyMenu";
import { useEditor, useStore } from "@/ui/hooks";
import { useCharacterNames } from "@/ui/useCharacterNames";
import { useDrawnByEach, useFontCoverage } from "@/ui/useDrawingFont";
import { seatStyle, useGlyphSeat } from "@/ui/useGlyphSeat";

/**
 * A key's tooltip: the character described as its row in the Hotkey
 * Browser describes it, name over code point and font, then after a blank
 * line what a click and a right-click do. The character itself is on the
 * key, so it is not repeated.
 */
export function hotkeyTitle(
  key: string,
  binding: string,
  names: ReadonlyMap<string, string> | null,
  drawnBy = "",
): string {
  if (binding === "") return `${key} is unbound\n\nRight-click to bind it.`;
  const head = characterTooltip(describeCharacter(binding, names?.get(binding), drawnBy));
  return `${head}\n\nClick to use the character. Right-click to edit.`;
}

/**
 * Clear space kept above and below a key's character, in pixels. None:
 * the well is only 22 inside its bevel, and a margin made an emoji and a
 * box-drawing rule smaller than they need to be.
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
 * Where the row starts in the bar, so that the middle of the set and the
 * keys together is the canvas area's middle, the canvas being what the
 * keys draw on: it moves as the sidebar opens and closes. Held inside the
 * bar's padding when the canvas is too narrow for the row to centre on,
 * and out from under the sidebar when the whole row fits beside it, the
 * bar's padding clear of the sidebar's edge: in a narrow window with the
 * sidebar collapsed it was pushed against the window's edge, under the
 * slots, with room to spare at the other end. When it does not fit (the
 * sidebar open in a narrow window) it is placed as before, not shoved to
 * the window's other edge.
 */
function useRowCentredOnCanvas(): {
  bar: React.RefObject<HTMLElement | null>;
  row: React.RefObject<HTMLDivElement | null>;
  offset: number | null;
} {
  const bar = useRef<HTMLElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState<number | null>(null);

  useLayoutEffect(() => {
    const canvas = document.querySelector(".canvas-area");
    const sidebar = document.querySelector(".sidebar-column");
    if (!bar.current || !row.current || !canvas) return;
    const measure = (): void => {
      if (!bar.current || !row.current) return;
      const barBox = bar.current.getBoundingClientRect();
      const style = getComputedStyle(bar.current);
      const start = barBox.left + parseFloat(style.paddingLeft);
      const width = row.current.getBoundingClientRect().width;
      const padRight = parseFloat(style.paddingRight);
      const sidebarLeft = sidebar?.getBoundingClientRect().left ?? barBox.right;
      const besideSidebar = sidebarLeft - padRight;
      const end =
        start + width <= besideSidebar
          ? Math.min(besideSidebar, barBox.right - padRight)
          : barBox.right - padRight;
      const canvasBox = canvas.getBoundingClientRect();
      const centred = canvasBox.left + canvasBox.width / 2 - width / 2;
      setOffset(Math.round(Math.max(start, Math.min(centred, end - width)) - start));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar.current);
    observer.observe(row.current);
    observer.observe(canvas);
    if (sidebar) observer.observe(sidebar);
    return () => {
      observer.disconnect();
    };
  }, []);

  return { bar, row, offset };
}

/**
 * The function-key row.
 *
 * One line: a _Hotkeys_ label in the title bars' type, the list of sets
 * beside it, then the twelve keys past a gap rather than a rule, the
 * whole row centred under the canvas area. Each key is its name and then its
 * character in a sunken well, as Moebius and PabloDraw put the name
 * before the character, and the wells are evenly spaced rather than in
 * banks of four. The Hotkey Editor opens from the Document menu and from
 * a key's menu.
 *
 * Clicking a key does what its F-key does: the Text tool types its
 * character at the cursor, and any other tool picks it as a click in the
 * Characters panel does. Shift-clicking binds the key to the current character, which is
 * the fastest way to load a set while working, Alt-clicking clears it,
 * and a right-click opens a menu that names both.
 *
 * A built-in set can be rebound like any other and stays one entry in
 * the list, unmarked: its edits are kept until the Hotkey Editor's Reset
 * puts the shipped keys back.
 */
export function HotkeyBar(): React.ReactElement {
  const { prefs, brush, plate } = useEditor();
  /*
   * The brush's colours, for the temporary "brush" character wells (see
   * appearancePreview.ts). A see-through background shows as the plate's
   * own, as on an empty canvas.
   */
  const theme = plateTheme(plate);
  const store = useStore();
  const names = useCharacterNames();
  const { bar, row, offset } = useRowCentredOnCanvas();
  const [menu, setMenu] = useState<{
    index: number;
    x: number;
    y: number;
    byKeyboard: boolean;
  } | null>(null);

  const saved = prefs.hotkeySets;
  const blocks = plate.font.blocks;
  const active = store.activeHotkeySet();
  const coverage = useFontCoverage(plate.font.family);
  const bindings = HOTKEY_KEYS.map((_, index) => getBinding(active, index));
  const drawnBy = useDrawnByEach(
    bindings,
    plate.font,
    coverage,
    (index) => `[data-hotkeybar-probe="${HOTKEY_KEYS[index]}"]`,
  );

  return (
    <section ref={bar} className="hotkeybar" aria-label="Hotkeys">
      <div
        ref={row}
        className="hotkey-row"
        style={offset === null ? undefined : { marginLeft: offset }}
      >
        <div className="hotkey-set">
          {/* The bar's own name already, so not read out a second time. */}
          <span className="hotkey-set-label" aria-hidden="true">
            Hotkeys
          </span>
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
        </div>

        <div
          className="hotkey-keys"
          style={
            {
              "--brush-fg": resolveColor(brush.fg, theme, "fg", plate.defaultColors),
              "--brush-bg": resolveColor(brush.bg, theme, "bg", plate.defaultColors),
            } as React.CSSProperties
          }
        >
          {HOTKEY_KEYS.map((key, index) => {
            const binding = bindings[index]!;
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
                title={hotkeyTitle(key, binding, names, drawnBy[index])}
                onClick={(event) => {
                  const held = store.heldModifiers();
                  store.releaseLatchedKeys();
                  if (event.shiftKey || held.shift) store.bindHotkey(index, brush.char);
                  else if (event.altKey || held.alt) store.bindHotkey(index, "");
                  else store.pressHotkey(index);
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
                <span className="hotkey-key">{key}</span>
                <span className={glyphClass}>
                  {binding === "" ? null : (
                    <span className="hotkey-field">
                      {drawsCell(binding, blocks) ? (
                        <CellGlyph char={binding} className="cell-glyph" />
                      ) : (
                        <KeyChar char={binding} />
                      )}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/*
       * Each key's character as text in the plate's font, for Chromium to
       * say which font draws it on the plate, for the key's tooltip.
       */}
      <span
        className="hotkey-probes"
        aria-hidden="true"
        style={{ fontFamily: drawingFamily(plate.font.family) }}
      >
        {bindings.map((binding, index) =>
          binding === "" || drawsCell(binding, blocks) ? null : (
            <span key={HOTKEY_KEYS[index]} data-hotkeybar-probe={HOTKEY_KEYS[index]}>
              {binding}
            </span>
          ),
        )}
      </span>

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
