import { useLayoutEffect, useRef, useState } from "react";
import { COLOR_INHERIT, resolveColor } from "@/core/colors";
import { activeLayer } from "@/core/plate";
import { getTheme } from "@/core/themes";
import { GLYPH_SEAT_AS_IS, type GlyphSeat, measureGlyph, seatGlyph } from "@/render/metrics";
import { TOOLS } from "@/state/types";
import { useEditor } from "@/ui/hooks";
import { SELECTION_ICON } from "@/ui/icons";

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

const digits = (value: number): number => String(Math.max(0, Math.trunc(value))).length;

/**
 * What the selection readout says when nothing is selected.
 *
 * "none" on its own is an answer to a question the bar never asked out
 * loud: the cell is captioned only by the marquee beside it, and that
 * marquee is hidden in exactly this state, so the word has to carry the
 * whole readout by itself.
 */
const EMPTY_SELECTION = "no selection";

/** Widest the zoom readout gets: 1200% at the top of the range. */
const ZOOM_WIDTH = 5;

/** The two chips showing what the brush paints with. */
const CHIP: React.CSSProperties = {
  display: "inline-block",
  width: 12,
  height: 12,
  border: "1px solid #000",
};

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
 * when the character changes.
 */
function useGlyphSeat(char: string): {
  ref: React.RefObject<HTMLSpanElement | null>;
  seat: GlyphSeat;
} {
  const ref = useRef<HTMLSpanElement>(null);
  const [seat, setSeat] = useState<GlyphSeat>(GLYPH_SEAT_AS_IS);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      setSeat(GLYPH_SEAT_AS_IS);
      return;
    }
    const style = getComputedStyle(element);
    const size = Number.parseFloat(style.fontSize);
    const glyph = measureGlyph(char, size, style.fontFamily);
    const height = element.parentElement?.clientHeight ?? 0;
    // The span is set at `line-height: 1`, so its line box is the size.
    setSeat(glyph && height > 0 ? seatGlyph(glyph, size, height, CHAR_MARGIN) : GLYPH_SEAT_AS_IS);
  }, [char]);

  return { ref, seat };
}

/** The transform a seat asks for, or none where it asks for nothing. */
function seatStyle(seat: GlyphSeat): React.CSSProperties | undefined {
  if (seat.scale === 1 && seat.shift === 0) return undefined;
  return { transform: `translateY(${seat.shift}px) scale(${seat.scale})` };
}

export function StatusBar(): React.ReactElement {
  const state = useEditor();
  const { plate, cursor, hover, selection, brush, viewport, message } = state;
  const theme = getTheme(plate.themeId);
  const layer = activeLayer(plate);
  const point = hover ?? cursor;
  const tool = TOOLS.find((t) => t.id === state.tool);
  const glyph = useGlyphSeat(brush.char);

  return (
    <div className="statusbar">
      <div
        className="status-cell mono"
        title="Cursor position"
        // The bottom-right cell of the plate is as long as this ever gets.
        style={pinned(digits(plate.width - 1) + digits(plate.height - 1) + 2)}
      >
        {point.x}, {point.y}
      </div>
      <div
        className="status-cell mono"
        title="Canvas size"
        style={pinned(digits(plate.width) + digits(plate.height) + 3)}
      >
        {plate.width} × {plate.height}
      </div>
      <div className="status-cell" title="Active layer">
        {layer.name}
      </div>
      {/*
       * The two colours, and nothing else. They used to be captioned with
       * their slot names -- "default/none" -- which names the mechanism
       * rather than the colour, and the chips beside them already say what
       * the brush will paint.
       */}
      <div className="status-cell center" title="Foreground and background">
        <span style={{ ...CHIP, background: resolveColor(brush.fg, theme, "fg") }} />
        <span
          style={{
            ...CHIP,
            background:
              brush.bg === COLOR_INHERIT ? "transparent" : resolveColor(brush.bg, theme, "bg"),
          }}
        />
      </div>
      {/*
       * The character on white, rather than on the frame's grey.
       *
       * A great many of the things that get picked here are emoji, and an
       * emoji is a colour picture with its own idea of what it is standing
       * on -- most of them are drawn for a light page, and several are all
       * but invisible on mid grey. A white field is the one backdrop they
       * are all drawn to be legible against.
       */}
      <div className="status-cell center mono" title="Current character" style={pinned(4)}>
        {brush.char === "" ? (
          <span className="muted">none</span>
        ) : (
          <span className="status-char-field">
            <span ref={glyph.ref} className="status-char" style={seatStyle(glyph.seat)}>
              {brush.char}
            </span>
          </span>
        )}
      </div>
      {/*
       * The selection tool's own marquee, in place of the word "sel". It is
       * shown only when there is something selected -- a marquee drawn
       * around nothing is a picture of a selection that is not there -- but
       * its space is held either way, so the cell does not change width as
       * one comes and goes.
       */}
      <div className="status-cell" title="Selection">
        <span className="status-icon" style={selection ? undefined : { visibility: "hidden" }}>
          {SELECTION_ICON}
        </span>
        <span
          className="mono"
          // Whichever is longer: the words for having nothing selected, or
          // a selection as big as the plate it is on.
          style={pinned(
            Math.max(EMPTY_SELECTION.length, digits(plate.width) + digits(plate.height) + 3),
          )}
        >
          {selection ? (
            `${selection.bounds.width} × ${selection.bounds.height}`
          ) : (
            <span className="muted">{EMPTY_SELECTION}</span>
          )}
        </span>
      </div>
      <div className="status-cell mono" title="Zoom" style={pinned(ZOOM_WIDTH)}>
        {Math.round(viewport.zoom * 100)}%
      </div>
      <div className="status-cell grow" title={tool?.hint}>
        <span className="status-message">{message || tool?.hint || ""}</span>
      </div>
    </div>
  );
}
