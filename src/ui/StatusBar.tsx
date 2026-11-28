import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type CharacterCatalog,
  characterNames,
  codePointLabel,
  loadCatalog,
} from "@/core/characters";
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
import { rectFromPoints, type Selection } from "@/core/selection";
import { colorName } from "@/core/themes";
import { graphemeWidth } from "@/core/unicode";
import {
  GLYPH_SEAT_AS_IS,
  type GlyphSeat,
  measureGlyph,
  seatGlyph,
} from "@/render/metrics";
import type { DragState, Point } from "@/state/types";
import { marqueeIsClick, PASTE_HINT, TOOLS } from "@/state/types";
import { TRANSPARENT_SWATCH } from "@/ui/checker";
import { ACCEL } from "@/ui/dom";
import { useBlinkAllowed, useBlinkLit, useEditor, useStore } from "@/ui/hooks";
import { describeAttrs, textAttrVars } from "@/ui/textAttrs";
import { useAgentBridge } from "@/ui/useDesktopMenu";

/**
 * Hold a readout to the width of the longest thing it will ever say.
 *
 * The cells are laid out left to right and sized to their contents, so a
 * coordinate ticking from 9 to 10 used to shove everything after it along.
 * Every readout that changes is pinned instead, in `ch` of the monospace
 * face it is set in.
 */
function pinned(characters: number): React.CSSProperties {
  return { minWidth: `${characters}ch` };
}

const digits = (value: number): number =>
  String(Math.max(0, Math.trunc(value))).length;

/** What a readout says when it has nothing to show: a dash, as a blank table cell does. */
const EMPTY_READOUT = "–";

/** Widest the zoom readout gets: 1200% at the top of the range. */
const ZOOM_WIDTH = 5;

/** Just the two numbers a readout says, whatever they were measured off. */
interface Size {
  width: number;
  height: number;
}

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
    setSeat(
      glyph && height > 0
        ? seatGlyph(glyph, size, height, CHAR_MARGIN)
        : GLYPH_SEAT_AS_IS,
    );
  }, [char, cellStyle]);

  return { ref, seat };
}

/**
 * What the selection readout is counting, or null when it is counting
 * nothing.
 *
 * A marquee or a lasso under way outranks whatever is already selected:
 * the gesture is on its way to replacing it, and the size of the shape
 * being dragged out is the thing being decided. Every other drag -- a
 * move, a shape, a pan -- leaves the standing selection to report itself.
 */
function selectionSize(
  drag: DragState | null,
  selection: Selection | null,
): Size | null {
  if (drag?.kind === "marquee")
    return marqueeIsClick(drag)
      ? null
      : rectFromPoints(drag.from.x, drag.from.y, drag.to.x, drag.to.y);
  if (drag?.kind === "lasso") return boundsOf(drag.points);
  return selection?.bounds ?? null;
}

/** The box a run of points covers, or null before there are any. */
function boundsOf(points: readonly Point[]): Size | null {
  const first = points[0];
  if (!first) return null;
  let minX = first.x;
  let maxX = first.x;
  let minY = first.y;
  let maxY = first.y;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  return { width: maxX - minX + 1, height: maxY - minY + 1 };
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
  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadCatalog().then(
      (loaded) => {
        if (!cancelled) setCatalog(loaded);
      },
      () => {
        // No names to give; the code point stands in.
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  const label = codePointLabel(char);
  const name = catalog ? characterNames(catalog).get(char) : undefined;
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
  const { plate, cursor, hover, selection, brush, viewport, message } = state;
  const theme = plateTheme(plate);
  const layer = activeLayer(plate);
  const point = hover ?? cursor;
  const tool = TOOLS.find((t) => t.id === state.tool);
  // Standing only while a mode waits on a key nobody would guess: Enter
  // to place a paste or make a crop, Esc to leave it. Otherwise a tool's
  // hint is said once, when the tool is taken up.
  const hint = state.floating?.pasted
    ? PASTE_HINT
    : state.crop
      ? tool?.hint
      : undefined;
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
  const lit = useBlinkLit(
    useBlinkAllowed() && (brush.attrs & ATTR_BLINK) !== 0,
  );
  /*
   * The crop frame outranks the selection in this cell, the way a marquee
   * being dragged outranks the selection it is on its way to replacing:
   * while the crop tool is in hand the size being decided is the frame's,
   * and it is the one readout that gesture has.
   */
  const frame = state.crop;
  const size = frame ?? selectionSize(state.drag, selection);
  const agentBridge = useAgentBridge();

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
      <div className="status-cell" title="Active layer">
        {layer.name}
      </div>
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
          style={{
            background: resolveColor(
              brush.fg,
              theme,
              "fg",
              plate.defaultColors,
            ),
          }}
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
       */}
      <div
        className="status-cell status-char-cell center mono"
        title={
          brush.char === ""
            ? "Current character: none"
            : `Current character: ${charName}${styled ? `, ${styled}` : ""}`
        }
        style={{ minWidth: "calc(2ch + 6px)", ...textAttrVars(brush.attrs) }}
      >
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
            <span
              ref={glyph.ref}
              className="status-char"
              style={{
                ...seatStyle(glyph.seat),
                visibility: lit ? undefined : "hidden",
              }}
            >
              {brush.char}
            </span>
          </span>
        )}
      </div>
      {/*
       * The selection's size, or the crop frame's while the crop tool is in
       * hand, bare: the tooltip says which. A dash when there is none.
       *
       * The size is shown while the marquee is still being dragged, which
       * is the moment it is worth most: it is the one dimension readout
       * for a gesture that is all about a size.
       */}
      <div
        className="status-cell mono"
        title={frame ? "Crop area" : "Selection"}
        // A selection as big as the plate it is on, or a crop frame, which
        // may reach past the plate's edges -- a column of headroom on each
        // of its numbers covers that, so the cell does not breathe while
        // the frame is dragged. It changes width when the crop tool is
        // picked up, and not after.
        style={pinned(
          digits(plate.width) + digits(plate.height) + (frame ? 5 : 3),
        )}
      >
        {size ? (
          `${size.width} × ${size.height}`
        ) : (
          <span className="muted">{EMPTY_READOUT}</span>
        )}
      </div>
      {/*
       * A click for Fit to Window. A button, as the canvas size is, so it
       * is drawn pressed while it is held; the View menu and the key cover
       * the keyboard.
       */}
      <button
        type="button"
        className="status-cell status-button mono"
        title={`Zoom: click to fit the canvas in the window (${ACCEL}+9)`}
        style={pinned(ZOOM_WIDTH)}
        onClick={() => store.requestFit()}
      >
        {Math.round(viewport.zoom * 100)}%
      </button>
      {/*
       * Grayscale, while it is on: a gray canvas left on looks like a broken
       * theme, so the bar says so. Drawn as the tool column draws a view
       * switch that is on, latched down, and a click lets it up. Gone when
       * it is off; the View menu turns it on.
       */}
      {state.prefs.grayscale ? (
        <button
          type="button"
          className="status-cell status-button status-latched"
          title="Turn off grayscale"
          aria-pressed="true"
          onClick={() => {
            store.toggleGrayscale();
          }}
        >
          Grayscale
        </button>
      ) : null}
      {/*
       * The agent bridge, while it is listening: something outside the
       * window can change the document, so the window says so. Gone when
       * it is off; Settings turns it on.
       */}
      {agentBridge ? (
        <div
          className="status-cell"
          title="Other programs can read and change the open documents through the plates command. Turn this off in Settings."
        >
          Automation
        </div>
      ) : null}
      {/*
       * The brush's attributes, in words. Last before the hint, because it
       * changes width as attributes are turned on and off, and there only
       * the hint moves for it.
       */}
      <div
        className="status-cell"
        title={styled ? `Attributes: ${styled}` : "Attributes: none"}
      >
        {styled ? (
          `${styled.charAt(0).toUpperCase()}${styled.slice(1)}`
        ) : (
          <span className="muted">{EMPTY_READOUT}</span>
        )}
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
    </section>
  );
}
