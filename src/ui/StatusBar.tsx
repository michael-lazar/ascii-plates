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

export function StatusBar(): React.ReactElement {
  const state = useEditor();
  const { plate, cursor, hover, selection, brush, viewport, message } = state;
  const theme = getTheme(plate.themeId);
  const layer = activeLayer(plate);
  const point = hover ?? cursor;
  const tool = TOOLS.find((t) => t.id === state.tool);

  return (
    <div className="statusbar">
      <div className="status-cell mono" title="Cursor position">
        {point.x}, {point.y}
      </div>
      <div className="status-cell mono" title="Canvas size">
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
        <span className="muted mono">
          {colorName(brush.fg)}/{colorName(brush.bg)}
        </span>
      </div>
      <div className="status-cell mono" title="Current character">
        {brush.char === "" ? <span className="muted">none</span> : brush.char}
      </div>
      <div className="status-cell" title="Selection">
        {selection ? (
          `sel ${selection.bounds.width} × ${selection.bounds.height}`
        ) : (
          <span className="muted">no selection</span>
        )}
      </div>
      <div className="status-cell mono" title="Zoom">
        {Math.round(viewport.zoom * 100)}%
      </div>
      <div className="status-cell grow" title={tool?.hint}>
        {message || tool?.hint || ""}
      </div>
    </div>
  );
}
