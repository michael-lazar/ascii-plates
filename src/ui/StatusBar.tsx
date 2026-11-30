import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { codePointLabel } from "@/core/characters";
import {
  COLOR_INHERIT,
  type ColorRef,
  type DefaultColors,
  extendedHex,
  resolveColor,
  type Theme,
} from "@/core/colors";
import { ATTR_BLINK, ATTR_REVERSE, type CellAttrs } from "@/core/grid";
import { activeLayer, plateTheme } from "@/core/plate";
import { colorName } from "@/core/themes";
import { graphemeWidth } from "@/core/unicode";
import { GLYPH_SEAT_AS_IS, type GlyphSeat, measureGlyph, seatGlyph } from "@/render/metrics";
import {
  CANVAS_VIEW_LABELS,
  CANVAS_VIEWS,
  type CanvasView,
  PASTE_HINT,
  TOOLS,
} from "@/state/types";
import { CellGlyph, drawsCell } from "@/ui/CellGlyph";
import { CharacterMagnifier } from "@/ui/CharacterMagnifier";
import { TRANSPARENT_SWATCH } from "@/ui/checker";
import { useBlinkAllowed, useBlinkLit, useEditor, useStore } from "@/ui/hooks";
import { menuArrows } from "@/ui/roving";
import { describeAttrs, textAttrVars } from "@/ui/textAttrs";
import { useCharacterNames } from "@/ui/useCharacterNames";
import { accelLabel } from "@/ui/webKeys";

/**
 * Hold a readout to the width of the longest thing it will ever say.
 *
 * The cells are laid out left to right and sized to their contents, so a
 * coordinate ticking from 9 to 10 used to shove everything after it along.
 * Every readout that changes is pinned instead, in `ch` of the monospace
 * face it is set in.
 *
 * A width rather than a least width. The text of the longest reading
 * came out a sixty-fourth of a pixel wider than its own count of `ch`, so
 * a least width let the cell grow by that much whenever the coordinates
 * reached it, and the border after the next cell crossed a pixel and
 * jumped. A width holds the cell still whatever the text measures.
 */
function pinned(characters: number): React.CSSProperties {
  return { width: `${characters}ch` };
}

const digits = (value: number): number => String(Math.max(0, Math.trunc(value))).length;

/** What a readout says when it has nothing to show: a dash, as a blank table cell does. */
const EMPTY_READOUT = "–";

/** Widest the zoom readout gets: 1200% at the top of the range. */
const ZOOM_WIDTH = 5;

/**
 * Clear space kept above and below the current character, in pixels.
 *
 * The readout's content box is fifteen pixels and a light vertical is
 * fifteen pixels of ink on its own, so without this the glyph is wedged
 * hard against the top and the bottom of the cell.
 */
const CHAR_MARGIN = 2;

/**
 * Seat the current character in its cell with that margin around it.
 *
 * Measured against the element's own computed font rather than against
 * the stylesheet written out a second time here, and remeasured only
 * when the character or its attributes change.
 */
function useGlyphSeat(
  char: string,
  cellStyle: CellAttrs,
): {
  ref: React.RefObject<HTMLSpanElement | null>;
  seat: GlyphSeat;
} {
  const ref = useRef<HTMLSpanElement>(null);
  const [seat, setSeat] = useState<GlyphSeat>(GLYPH_SEAT_AS_IS);

  // The style is never read here: it reaches the element through CSS, and
  // the effect reads the result back off the element's computed font. It
  // is a dependency so that a change of attributes is remeasured all the same.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      setSeat(GLYPH_SEAT_AS_IS);
      return;
    }
    const style = getComputedStyle(element);
    const size = Number.parseFloat(style.fontSize);
    const face = `${style.fontStyle} ${style.fontWeight} `;
    const glyph = measureGlyph(char, size, style.fontFamily, face);
    const height = element.parentElement?.clientHeight ?? 0;
    // The span is set at `line-height: 1`, so its line box is the size.
    setSeat(glyph && height > 0 ? seatGlyph(glyph, size, height, CHAR_MARGIN) : GLYPH_SEAT_AS_IS);
  }, [char, cellStyle]);

  return { ref, seat };
}

/**
 * A brush colour as its tooltip gives it: the name the Colour panel uses,
 * and the colour it comes out as where the name does not already say.
 * Transparent comes out as whatever is under it, so it has no hex.
 */
function describeColor(
  color: ColorRef,
  theme: Theme,
  role: "fg" | "bg",
  defaultColors: DefaultColors,
): string {
  const name = colorName(color);
  if (color === COLOR_INHERIT || extendedHex(color) === name) return name;
  return `${name} (${resolveColor(color, theme, role, defaultColors)})`;
}

/**
 * The character's Unicode name, once the catalogue has arrived.
 *
 * The catalogue is the same one the picker loads, fetched once and kept,
 * so asking for it here costs nothing past the first time. Until it is in,
 * and for a character it has no name for, there is the code point.
 */
function useCharacterName(char: string): string {
  const names = useCharacterNames();
  const label = codePointLabel(char);
  const name = names?.get(char);
  return name ? `${name} (${label})` : label;
}

/** The transform a seat asks for, or none where it asks for nothing. */
function seatStyle(seat: GlyphSeat): React.CSSProperties | undefined {
  if (seat.scale === 1 && seat.shift === 0) return undefined;
  return { transform: `translateY(${seat.shift}px) scale(${seat.scale})` };
}

export function StatusBar({
  onCanvasSize,
}: {
  /** Open Canvas Size, which a press on the size readout does. */
  onCanvasSize?: () => void;
} = {}): React.ReactElement {
  const state = useEditor();
  const store = useStore();
  const { plate, cursor, hover, brush, viewport, message } = state;
  const theme = plateTheme(plate);
  const layer = activeLayer(plate);
  const point = hover ?? cursor;
  const tool = TOOLS.find((t) => t.id === state.tool);
  // Standing only while a mode waits on a key nobody would guess: Enter
  // to place a paste or make a crop, Esc to leave it. Otherwise a tool's
  // hint is said once, when the tool is taken up.
  const hint = state.floating?.pasted ? PASTE_HINT : state.crop ? tool?.hint : undefined;
  const glyph = useGlyphSeat(brush.char, brush.attrs);
  const styled = describeAttrs(brush.attrs);
  const charName = useCharacterName(brush.char);
  const fgName = describeColor(brush.fg, theme, "fg", plate.defaultColors);
  const bgName = describeColor(brush.bg, theme, "bg", plate.defaultColors);
  const fgColor = resolveColor(brush.fg, theme, "fg", plate.defaultColors);
  const bgColor = resolveColor(brush.bg, theme, "bg", plate.defaultColors);
  /*
   * The character as the canvas would draw it, all six attributes in. The
   * text decorations come in through `textAttrVars`; reverse exchanges the
   * field's two colours, and blink hides the glyph on the plate's own
   * clock and keeps its field, as a blinking cell keeps its background.
   */
  const reversed = (brush.attrs & ATTR_REVERSE) !== 0;
  const lit = useBlinkLit(useBlinkAllowed() && (brush.attrs & ATTR_BLINK) !== 0);
  const [magnified, setMagnified] = useState(false);

  return (
    <section className="statusbar" aria-label="Status bar">
      <div
        className="status-cell mono"
        title="Cursor position"
        // The bottom-right cell of the plate is as long as this ever gets.
        style={pinned(digits(plate.width - 1) + digits(plate.height - 1) + 2)}
      >
        {point.x}, {point.y}
      </div>
      {/* A button, since the size is the one readout that can be changed from here. */}
      <button
        type="button"
        className="status-cell status-button mono"
        title="Canvas size: click to resize"
        style={pinned(digits(plate.width) + digits(plate.height) + 1)}
        onClick={onCanvasSize}
      >
        {plate.width}×{plate.height}
      </button>
      {/*
       * The two colours, and nothing else. They used to be captioned with
       * their slot names -- "default/none" -- which names the mechanism
       * rather than the colour, and the chips beside them already say what
       * the brush will paint.
       */}
      <div className="status-cell center">
        <span
          className="status-chip"
          title={`Foreground: ${fgName}`}
          style={{ background: resolveColor(brush.fg, theme, "fg", plate.defaultColors) }}
        />
        <span
          className="status-chip"
          title={`Background: ${bgName}`}
          style={{
            background:
              brush.bg === COLOR_INHERIT
                ? TRANSPARENT_SWATCH
                : resolveColor(brush.bg, theme, "bg", plate.defaultColors),
          }}
        />
      </div>
      {/*
       * The character in the brush's own colours, so it is seen the way it
       * would land. Transparent has nothing of its own to show, so it
       * stands for what is under it: the canvas default. The field is as
       * wide as the cells it would cover, one column or two, and sits in
       * the middle of the cell, pinned to the two columns of a wide one
       * and the white margin either side of them.
       *
       * Hovered, it shows the character magnified, named and numbered, at
       * once and in place of a tooltip: the glyph here is too small to
       * read, and a tooltip's delay was a wait every time to read it.
       */}
      <div
        className="status-cell status-char-cell center mono"
        // A picture of the character, named for anyone who cannot see it.
        role="img"
        aria-label={
          brush.char === ""
            ? "Current character: none"
            : `Current character: ${charName}${styled ? `, ${styled}` : ""}`
        }
        style={{ minWidth: "calc(2ch + 2px)", ...textAttrVars(brush.attrs) }}
        onPointerEnter={() => setMagnified(true)}
        onPointerLeave={() => setMagnified(false)}
      >
        {magnified && brush.char !== "" ? (
          <CharacterMagnifier char={brush.char} attrs={brush.attrs} font={plate.font} />
        ) : null}
        {brush.char === "" ? (
          <span className="muted">{EMPTY_READOUT}</span>
        ) : (
          <span
            className="status-char-field"
            style={{
              width: `${graphemeWidth(brush.char)}ch`,
              color: reversed ? bgColor : fgColor,
              background: reversed ? fgColor : bgColor,
            }}
          >
            {drawsCell(brush.char, plate.font.blocks) ? (
              <CellGlyph
                char={brush.char}
                className="cell-glyph"
                style={{ visibility: lit ? undefined : "hidden" }}
              />
            ) : (
              <span
                ref={glyph.ref}
                className="status-char"
                style={{ ...seatStyle(glyph.seat), visibility: lit ? undefined : "hidden" }}
              >
                {brush.char}
              </span>
            )}
          </span>
        )}
      </div>
      {/*
       * The brush's attributes, in words. Last of the brush, and next to the
       * layer and the message, since it changes width as attributes are
       * turned on and off, and there only the layer and the message move.
       */}
      <div className="status-cell" title={styled ? `Attributes: ${styled}` : "Attributes: none"}>
        {styled ? (
          `${styled.charAt(0).toUpperCase()}${styled.slice(1)}`
        ) : (
          <span className="muted">{EMPTY_READOUT}</span>
        )}
      </div>
      {/*
       * The layer the brush paints on, after the brush: it says what the
       * next stroke goes onto. Next to the message, since a layer's name
       * is any length, and only the message gives way to it.
       */}
      <div className="status-cell" title="Active layer">
        {layer.name}
      </div>
      <div className="status-cell grow" title={hint}>
        {/*
         * The message is announced; the hint, which follows the pointer,
         * is not, or it would be read out at every move.
         */}
        <span className="status-message" role="status">
          {message}
        </span>
        {message ? null : <span className="status-message">{hint || ""}</span>}
      </div>
      {/*
       * A click for Fit to Window. A button, as the canvas size is, so it
       * is drawn pressed while it is held; the View menu and the key cover
       * the keyboard.
       */}
      <button
        type="button"
        className="status-cell status-button mono"
        title={`Zoom: click to fit the canvas in the window (${accelLabel("9")})`}
        style={pinned(ZOOM_WIDTH)}
        onClick={() => store.requestFit()}
      >
        {Math.round(viewport.zoom * 100)}%
      </button>
      {/*
       * How the canvas is shown, at the right-hand end beside the zoom:
       * the two are how the canvas is looked at, not what is on it. A
       * dropdown, as a choice of three; a readout in Color, and latched
       * down in the other two, so a gray or uncolored canvas is explained
       * at a glance.
       */}
      <CanvasViewControl />
    </section>
  );
}

/**
 * The canvas view, as a dropdown: the view's name, and an arrow that says
 * there is a list. A press anywhere on it opens the list above it, since
 * the bar is at the foot of the window. Next View's key steps through the
 * same list without opening it.
 */
function CanvasViewControl(): React.ReactElement {
  const state = useEditor();
  const store = useStore();
  const view = state.prefs.canvasView;
  const label = CANVAS_VIEW_LABELS[view];
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Open, and whether the keyboard opened it, which is when the item for
  // the view shown starts with the focus.
  const [menu, setMenu] = useState<{ byKeyboard: boolean } | null>(null);

  // A press anywhere else, or Escape, closes it. Escape is caught on the
  // way down, so it shuts the list rather than also reaching the editor.
  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      // The button toggles it, on its click.
      if (target?.closest?.(".canvas-view-menu, .canvas-view-button")) return;
      setMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMenu(null);
      if (document.activeElement?.closest(".canvas-view-menu")) buttonRef.current?.focus();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [menu]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`status-cell status-button status-dropdown canvas-view-button${view === "color" ? "" : " status-latched"}`}
        title={`Choose how the canvas is shown. Press ${accelLabel("Shift+G")} for the next view.`}
        aria-label={`Canvas view: ${label}`}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={(event) => {
          setMenu(menu ? null : { byKeyboard: event.detail === 0 });
        }}
      >
        {/* Every name laid over the others, so the cell is as wide as the longest. */}
        <span className="status-switch-value">
          <span>{label}</span>
          {CANVAS_VIEWS.filter((each) => each !== view).map((each) => (
            <span key={each} aria-hidden="true">
              {CANVAS_VIEW_LABELS[each]}
            </span>
          ))}
        </span>
        <span className="status-dropdown-arrow" aria-hidden="true" />
      </button>
      {menu && buttonRef.current ? (
        <CanvasViewMenu
          anchor={buttonRef.current}
          view={view}
          byKeyboard={menu.byKeyboard}
          onChoose={(next) => {
            setMenu(null);
            store.setCanvasView(next);
            buttonRef.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

/** The list of views, in the menu bar's own dress, above the cell and level with its right edge. */
function CanvasViewMenu({
  anchor,
  view,
  byKeyboard,
  onChoose,
}: {
  anchor: HTMLElement;
  view: CanvasView;
  byKeyboard: boolean;
  onChoose: (view: CanvasView) => void;
}): React.ReactElement {
  const menuRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  // Placed once it can be measured, and given the focus: on the view shown
  // when the keyboard opened it, and on the menu itself when the pointer
  // did, so nothing is lit until something is chosen.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const cell = anchor.getBoundingClientRect();
    setPlace({
      left: Math.max(0, cell.right - menu.offsetWidth),
      top: Math.max(0, cell.top - menu.offsetHeight - 1),
    });
    if (byKeyboard) menu.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    else menu.focus();
  }, [anchor, byKeyboard]);

  return (
    <div
      ref={menuRef}
      className="menu canvas-view-menu"
      role="menu"
      aria-label="Canvas view"
      tabIndex={-1}
      style={{ position: "fixed", ...(place ?? { left: 0, top: 0, visibility: "hidden" }) }}
      onKeyDown={menuArrows}
    >
      {CANVAS_VIEWS.map((each) => (
        <button
          key={each}
          type="button"
          className="menu-item"
          role="menuitemradio"
          aria-checked={each === view}
          data-checked={each === view}
          onClick={() => {
            onChoose(each);
          }}
        >
          <span>{CANVAS_VIEW_LABELS[each]}</span>
        </button>
      ))}
    </div>
  );
}
