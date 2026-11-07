import { COLOR_DEFAULT, COLOR_INHERIT, resolveColor } from "@/core/colors";
import { activeLayer } from "@/core/plate";
import { getTheme } from "@/core/themes";
import { TOOLS } from "@/state/types";
import { useEditor } from "@/ui/hooks";

function colorName(color: number): string {
  if (color === COLOR_DEFAULT) return "default";
  if (color === COLOR_INHERIT) return "none";
  return String(color);
}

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

/** Widest the zoom readout gets: 1200% at the top of the range. */
const ZOOM_WIDTH = 5;

export function StatusBar(): React.ReactElement {
  const state = useEditor();
  const { plate, cursor, hover, selection, brush, viewport, message } = state;
  const theme = getTheme(plate.themeId);
  const layer = activeLayer(plate);
  const point = hover ?? cursor;
  const tool = TOOLS.find((t) => t.id === state.tool);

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
      <div className="status-cell" title="Foreground and background">
        <span
          className="mono"
          style={{
            display: "inline-block",
            width: 12,
            height: 12,
            border: "1px solid #000",
            background: resolveColor(brush.fg, theme, "fg"),
          }}
        />
        <span
          style={{
            display: "inline-block",
            width: 12,
            height: 12,
            border: "1px solid #000",
            background:
              brush.bg === COLOR_INHERIT ? "transparent" : resolveColor(brush.bg, theme, "bg"),
          }}
        />
        {/* "default/default" is as long as this pair ever reads. */}
        <span className="muted mono" style={pinned(15)}>
          {colorName(brush.fg)}/{colorName(brush.bg)}
        </span>
      </div>
      <div className="status-cell mono" title="Current character" style={pinned(4)}>
        {brush.char === "" ? <span className="muted">none</span> : brush.char}
      </div>
      <div
        className="status-cell"
        title="Selection"
        // Whichever is longer: the empty state, or a selection as big as
        // the plate it is on.
        style={pinned(Math.max(12, 7 + digits(plate.width) + digits(plate.height)))}
      >
        {selection ? (
          `sel ${selection.bounds.width} × ${selection.bounds.height}`
        ) : (
          <span className="muted">no selection</span>
        )}
      </div>
      <div className="status-cell mono" title="Zoom" style={pinned(ZOOM_WIDTH)}>
        {Math.round(viewport.zoom * 100)}%
      </div>
      <div className="status-cell grow" title={tool?.hint}>
        {message || tool?.hint || ""}
      </div>
    </div>
  );
}
