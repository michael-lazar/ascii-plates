import { MAX_TOOL_SIZE, MIN_TOOL_SIZE } from "@/core/nib";
import type { ShapeStyle } from "@/core/shapes";
import { shapeFor, TOOLS, type ToolDef, usesToolSize } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { MINUS_ICON, PLUS_ICON, SHAPE_STYLE_ICON, TOOL_ICON } from "@/ui/icons";

/**
 * The two shape styles.
 *
 * Named "Shape ..." rather than plainly: the Fill tool is in the same
 * column, and two controls called Fill is one too many to tell apart by
 * ear.
 */
const SHAPE_STYLES: ReadonlyArray<{ id: ShapeStyle; name: string; hint: string }> = [
  { id: "outline", name: "Shape outline", hint: "Draw the shape's edge only" },
  { id: "fill", name: "Shape fill", hint: "Draw every cell the shape covers" },
];

/**
 * The tooltip for a tool.
 *
 * Only the first nine get a number shortcut: the accelerator is a single
 * digit, so a tenth tool has no number to claim and must not advertise one.
 */
function accelHint(def: ToolDef, index: number): string {
  const keys = index < 9 ? `${def.key.toUpperCase()} or Ctrl+${index + 1}` : def.key.toUpperCase();
  return `${def.name} (${keys}) — ${def.hint}`;
}

export function ToolBar(): React.ReactElement {
  const { tool, shapeStyle, toolSize } = useEditor();
  const store = useStore();

  return (
    <div className="toolbar">
      <div className="toolbar-group">
        {TOOLS.map((def, index) => (
          <button
            key={def.id}
            type="button"
            className="tool-button"
            aria-pressed={tool === def.id}
            aria-label={def.name}
            title={accelHint(def, index)}
            onClick={() => {
              store.setTool(def.id);
            }}
          >
            {TOOL_ICON[def.id]}
          </button>
        ))}
      </div>

      {/* Only the box and ellipse tools have anything to choose here. */}
      {shapeFor(tool) ? (
        <>
          <div className="toolbar-separator" />
          <div className="toolbar-group">
            {SHAPE_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                className="tool-button"
                aria-pressed={shapeStyle === style.id}
                aria-label={style.name}
                title={`${style.name} — ${style.hint}`}
                onClick={() => {
                  store.setShapeStyle(style.id);
                }}
              >
                {SHAPE_STYLE_ICON[style.id]}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {/* The width of a stroke, for the tools that draw one. */}
      {usesToolSize(tool, shapeStyle) ? (
        <>
          <div className="toolbar-separator" />
          <div className="tool-size">
            <span className="tool-size-label" aria-hidden="true">
              Size
            </span>
            <output
              className="tool-size-value"
              aria-label="Tool size"
              title="Stroke width in cells"
            >
              {toolSize}
            </output>
            <div className="toolbar-group">
              <button
                type="button"
                className="tool-size-step"
                aria-label="Smaller"
                title="Smaller ([)"
                disabled={toolSize <= MIN_TOOL_SIZE}
                onClick={() => {
                  store.stepToolSize(-1);
                }}
              >
                {MINUS_ICON}
              </button>
              <button
                type="button"
                className="tool-size-step"
                aria-label="Larger"
                title="Larger (])"
                disabled={toolSize >= MAX_TOOL_SIZE}
                onClick={() => {
                  store.stepToolSize(1);
                }}
              >
                {PLUS_ICON}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
