import { STYLES, type StyleDef, TOOLS, type ToolDef } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { STYLE_ICON, TOOL_ICON, VIEW_ICON, type ViewToggle } from "@/ui/icons";

/**
 * What can be drawn over the plate without being part of it, as the
 * switches at the foot of the column.
 *
 * They were checkboxes in the View panel, which meant the one panel that
 * started folded held the things a drawing session reaches for most. A
 * toggle beside the tools is where every paint program keeps them. The
 * splines are not here: picking up the Spline tool shows them, and the
 * View menu has the switch for seeing them under the other tools. Nor
 * are the rulers, which are set once and left: the View menu and Cmd+R
 * have them.
 *
 * The reference image is here even though its tool shows it too, because
 * it is the one thing on the list that gets switched off and on again
 * while drawing: hidden to see the lines alone, back to check them. The
 * preview is here for the same reason: opened to check how the plate
 * reads at a glance, and shut again when it is in the way.
 */
const VIEW_TOGGLES: ReadonlyArray<{ id: ViewToggle; name: string; hint: string }> = [
  { id: "grid", name: "Grid", hint: "Show the cell grid" },
  { id: "guides", name: "Guides", hint: "Show where the border sits while no rule is drawn" },
  { id: "reference", name: "Reference image", hint: "Show the picture being traced from" },
  { id: "preview", name: "Preview", hint: "Show the plate as it will export, small, in a corner" },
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

const ACCEL = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform) ? "Cmd" : "Ctrl";

/** The tooltip for a style switch, with its accelerator. */
function styleHint(def: StyleDef): string {
  const keys = `${ACCEL}+${def.shift ? "Shift+" : ""}${def.key.toUpperCase()}`;
  return `${def.name} (${keys}) — Write in ${def.name.toLowerCase()}; with a selection, set it there too`;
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
  const { tool, prefs, brush } = useEditor();
  const store = useStore();

  const shown: Record<ViewToggle, boolean> = {
    grid: prefs.showGrid,
    guides: prefs.showGuides,
    reference: prefs.showReference,
    preview: prefs.showPreview,
  };
  const toggle: Record<ViewToggle, () => void> = {
    grid: () => store.toggleGrid(),
    guides: () => store.toggleGuides(),
    reference: () => store.toggleReference(),
    preview: () => store.togglePreview(),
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
      {/*
       * The styles the brush writes in. The same bevel as the tools, but four
       * independent switches rather than one choice among many, which is
       * what the grooves either side of them are there to say.
       */}
      <div className="toolbar-styles">
        {STYLES.map((def) => (
          <button
            key={def.id}
            type="button"
            className="tool-button style-toggle"
            aria-pressed={(brush.style & def.bit) !== 0}
            aria-label={def.name}
            title={styleHint(def)}
            onClick={() => {
              store.toggleStyle(def);
            }}
          >
            {STYLE_ICON[def.id]}
          </button>
        ))}
      </div>
      <div className="toolbar-separator" />
      {/* One column, centred: the switches under the tools in two columns. */}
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
