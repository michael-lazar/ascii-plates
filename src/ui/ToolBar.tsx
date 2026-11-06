import { TOOLS, type ToolId } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";

/** A glyph per tool, drawn from the same character world as the artwork. */
const TOOL_GLYPH: Record<ToolId, string> = {
  type: "I",
  brush: "/",
  line: "\\",
  fill: "▞",
  erase: "□",
  select: "⬚",
  lasso: "◌",
  dropper: "⊙",
  crop: "⌗",
};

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
            title={`${def.name} (${def.key.toUpperCase()} or Ctrl+${index + 1}) — ${def.hint}`}
            onClick={() => {
              store.setTool(def.id);
            }}
          >
            {TOOL_GLYPH[def.id]}
          </button>
        ))}
      </div>
    </div>
  );
}
