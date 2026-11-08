import { TOOLS, type ToolDef } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { TOOL_ICON } from "@/ui/icons";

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

/**
 * The tools, and nothing else.
 *
 * What a tool can be adjusted by lives on the options bar above the
 * canvas. This column used to carry the shape style and the nib as well,
 * which meant its contents shuffled as you worked: picking the Box pushed
 * the size control down by a group and a separator, and filling the shape
 * took it away altogether. A grid of thirteen buttons cannot do that.
 */
export function ToolBar(): React.ReactElement {
  const { tool } = useEditor();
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
    </div>
  );
}
