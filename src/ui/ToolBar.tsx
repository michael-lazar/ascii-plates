import { useState } from "react";
import {
  ATTRS,
  type AttrDef,
  GUIDE_DIVISION_LABELS,
  GUIDE_MENU,
  NUMBERED_TOOLS,
  type PaintMode,
  TOOLS,
  type ToolDef,
  toolHint,
} from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { ATTR_ICON, TOOL_ICON, VIEW_ICON, type ViewToggle } from "@/ui/icons";
import { ModifierKeys } from "@/ui/ModifierKeys";
import { PopupMenu } from "@/ui/PopupMenu";
import { accelChord, accelLabel } from "@/ui/webKeys";

/**
 * What can be drawn over the plate without being part of it, as the
 * switches at the foot of the column.
 *
 * They were checkboxes in the View panel, which meant the one panel that
 * started folded held the things a drawing session reaches for most. A
 * toggle beside the tools is where every paint program keeps them. The
 * splines are not here: picking up the Spline tool shows them, and the
 * View menu has the switch for seeing them under the other tools.
 *
 * The reference image is here even though its tool shows it too, because
 * it is the one thing on the list that gets switched off and on again
 * while drawing: hidden to see the lines alone, back to check them. The
 * preview is here for the same reason: opened to check how the plate
 * reads at a glance, and shut again when it is in the way. The sidebar's
 * switch stood last here for a while; it ends the options bar, over the
 * sidebar it switches.
 *
 * The ruler marks, the splines and the layer mask's wash have switches in
 * View > Show, Layer and on the rulers' menu, and keys, but no button:
 * four is what the column holds without crowding the tools. A switch
 * listed here and left out of WITH_BUTTONS is ready to be given one.
 */
const VIEW_TOGGLES: ReadonlyArray<{
  id: ViewToggle;
  name: string;
  hint: string;
  /** After Accel, as the View menu binds it. */
  keys?: string;
  /** A menu on a right-click, marked in the button's corner. */
  menu?: boolean;
}> = [
  { id: "grid", name: "Cell grid", hint: "Show the cell grid", keys: "'" },
  {
    id: "guides",
    name: "Guides",
    hint: "Show composition guides. Right-click for options.",
    keys: ";",
    menu: true,
  },
  { id: "reference", name: "Reference image", hint: "Show the reference image", keys: "/" },
  { id: "preview", name: "Preview", hint: "Show a small preview of the canvas", keys: "Shift+P" },
  { id: "rulerMarks", name: "Ruler marks", hint: "Show the ruler marks", keys: "Shift+;" },
  { id: "splines", name: "Splines", hint: "Show the splines", keys: "Shift+'" },
  { id: "mask", name: "Layer mask", hint: "Show the layer mask", keys: "\\" },
];

/** The switches that have a button in the column, in VIEW_TOGGLES' order. */
const WITH_BUTTONS: ReadonlySet<ViewToggle> = new Set(["grid", "guides", "reference", "preview"]);

/**
 * The tooltip for a tool.
 *
 * Only the first few get a number shortcut (NUMBERED_TOOLS), and a tool
 * without one must not advertise one.
 */
function accelHint(def: ToolDef, index: number, mode: PaintMode): string {
  const hint = toolHint(def, mode);
  if (index >= NUMBERED_TOOLS) return `${def.name} — ${hint}`;
  return `${def.name} (${accelLabel(String(index + 1))}) — ${hint}`;
}

/** The tooltip for an attribute switch, with its accelerator. */
function attrHint(def: AttrDef): string {
  return `${def.name} (${accelLabel(attrKeys(def))}) — Turn ${def.name.toLowerCase()} on or off`;
}

/** An attribute switch's keys after Accel. */
function attrKeys(def: AttrDef): string {
  return `${def.shift ? "Shift+" : ""}${def.key.toUpperCase()}`;
}

/**
 * The tools, and nothing else.
 *
 * What a tool can be adjusted by lives on the options bar above the
 * canvas. This column used to carry the shape style and the nib as well,
 * which meant its contents shuffled as you worked: picking the Box pushed
 * the size control down by a group and a separator, and filling the shape
 * took it away altogether. A grid of fourteen buttons cannot do that.
 */
export function ToolBar(): React.ReactElement {
  const { tool, prefs, brush, paintMode } = useEditor();
  const store = useStore();
  /** The Guides button's menu, open at a point. */
  const [guidesMenu, setGuidesMenu] = useState<{ x: number; y: number } | null>(null);

  const shown: Record<ViewToggle, boolean> = {
    grid: prefs.showGrid,
    guides: prefs.showGuides,
    reference: prefs.showReference,
    preview: prefs.showPreview,
    rulerMarks: prefs.showRulerMarks,
    splines: prefs.showSplines,
    mask: prefs.showMask,
  };
  const toggle: Record<ViewToggle, () => void> = {
    grid: () => store.toggleGrid(),
    guides: () => store.toggleGuides(),
    reference: () => store.toggleReference(),
    preview: () => store.togglePreview(),
    rulerMarks: () => store.toggleRulerMarks(),
    splines: () => store.toggleSplines(),
    mask: () => store.toggleMask(),
  };

  return (
    <section className="toolbar" aria-label="Tools">
      <div className="toolbar-group">
        {TOOLS.map((def, index) => (
          <button
            key={def.id}
            type="button"
            className="tool-button"
            aria-pressed={tool === def.id}
            aria-label={def.name}
            title={accelHint(def, index, paintMode)}
            data-shortcut={index < NUMBERED_TOOLS ? accelChord(String(index + 1)) : undefined}
            onClick={() => {
              store.chooseTool(def.id);
            }}
            // A double-click on the Pan tool fits the canvas to the window,
            // as one on Photoshop's Hand tool does.
            onDoubleClick={
              def.id === "pan"
                ? () => {
                    store.requestFit();
                  }
                : undefined
            }
          >
            {TOOL_ICON[def.id]}
          </button>
        ))}
      </div>
      <div className="toolbar-separator" />
      {/*
       * The attributes the brush writes in. The same bevel as the tools, but
       * six independent switches rather than one choice among many, which is
       * what the grooves either side of them are there to say.
       */}
      <div className="toolbar-attrs">
        {ATTRS.map((def) => (
          <button
            key={def.id}
            type="button"
            className="tool-button attr-toggle"
            aria-pressed={(brush.attrs & def.bit) !== 0}
            aria-label={def.name}
            title={attrHint(def)}
            data-shortcut={accelChord(attrKeys(def))}
            onClick={() => {
              store.toggleAttr(def);
            }}
          >
            {ATTR_ICON[def.id]}
          </button>
        ))}
      </div>
      <div className="toolbar-separator" />
      {/* One column, centred: the switches under the tools in two columns. */}
      <div className="toolbar-toggles">
        {VIEW_TOGGLES.filter((def) => WITH_BUTTONS.has(def.id)).map((def) => (
          <button
            key={def.id}
            type="button"
            className={def.menu ? "tool-button view-toggle has-menu" : "tool-button view-toggle"}
            aria-pressed={shown[def.id]}
            aria-label={def.name}
            aria-haspopup={def.menu ? "menu" : undefined}
            title={
              def.keys
                ? `${def.name} (${accelLabel(def.keys)}) — ${def.hint}`
                : `${def.name} — ${def.hint}`
            }
            data-shortcut={def.keys ? accelChord(def.keys) : undefined}
            onClick={toggle[def.id]}
            onContextMenu={
              def.menu
                ? (event) => {
                    event.preventDefault();
                    setGuidesMenu({ x: event.clientX, y: event.clientY });
                  }
                : undefined
            }
          >
            {VIEW_ICON[def.id]}
          </button>
        ))}
      </div>
      {guidesMenu ? (
        <PopupMenu
          label="Guides menu"
          at={guidesMenu}
          onClose={() => {
            setGuidesMenu(null);
          }}
          // The switch first, so the menu says what it is for and the dot
          // below it is read against whether the guides are drawn at all.
          items={[
            {
              label: "Show Composition Guides",
              checkbox: true,
              checked: prefs.showGuides,
              onSelect: () => store.toggleGuides(),
            },
            "separator",
            ...GUIDE_MENU.map((each) =>
              each === "separator"
                ? each
                : {
                    label: GUIDE_DIVISION_LABELS[each],
                    checked: prefs.guideDivisions === each,
                    onSelect: () => store.setGuideDivisions(each),
                  },
            ),
          ]}
        />
      ) : null}
      <ModifierKeys />
    </section>
  );
}
