import { TOOLS, type ToolDef } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { TOOL_ICON, VIEW_ICON, type ViewToggle } from "@/ui/icons";

/**
 * What can be drawn over the plate or around it without being part of
 * it, as the switches at the foot of the column.
 * switches at the foot of the column.
 *
 * They were checkboxes in the View panel, which meant the one panel that
 * started folded held the things a drawing session reaches for most. A
 * toggle beside the tools is where every paint program keeps them. The
 * splines are not here: picking up the Spline tool shows them, and the
 * View menu has the switch for seeing them under the other tools.
 */
const VIEW_TOGGLES: ReadonlyArray<{ id: ViewToggle; name: string; hint: string }> = [
  { id: "grid", name: "Grid", hint: "Show the cell grid" },
  { id: "guides", name: "Guides", hint: "Show where the border sits while no rule is drawn" },
  { id: "rulers", name: "Rulers", hint: "Show cell rulers along the top and left of the canvas" },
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
  const { tool, prefs } = useEditor();
  const store = useStore();

  const shown: Record<ViewToggle, boolean> = {
    grid: prefs.showGrid,
    guides: prefs.showGuides,
    rulers: prefs.showRulers,
  };
  const toggle: Record<ViewToggle, () => void> = {
    grid: () => store.toggleGrid(),
    guides: () => store.toggleGuides(),
    rulers: () => store.toggleRulers(),
  };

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
      <div className="toolbar-separator" />
      {/* One column, centred: three switches under thirteen tools in two columns. */}
      <div className="toolbar-toggles">
        {VIEW_TOGGLES.map((def) => (
          <button
            key={def.id}
            type="button"
            className="tool-button view-toggle"
            aria-pressed={shown[def.id]}
            aria-label={def.name}
            title={`${def.name} — ${def.hint}`}
            onClick={toggle[def.id]}
          >
            {VIEW_ICON[def.id]}
          </button>
        ))}
      </div>
    </div>
  );
}
