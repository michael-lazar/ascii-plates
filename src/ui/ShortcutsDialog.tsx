import { useEffect } from "react";
import { STYLES, TOOLS } from "@/state/types";
import { CLOSE_ICON } from "@/ui/icons";

const ACCEL = typeof navigator !== "undefined" && /Mac/i.test(navigator.userAgent) ? "Cmd" : "Ctrl";

interface Group {
  name: string;
  rows: Array<[string, string]>;
}

function groups(): Group[] {
  return [
    {
      name: "File",
      rows: [
        [`${ACCEL}+N`, "New plate"],
        [`${ACCEL}+O`, "Open"],
        [`${ACCEL}+S`, "Save"],
        [`${ACCEL}+Shift+S`, "Save as"],
        [`${ACCEL}+E`, "Export PNG at 2×"],
        [`${ACCEL}+/`, "This sheet"],
      ],
    },
    {
      name: "Layers",
      rows: [
        [`${ACCEL}+Shift+N`, "New layer"],
        [`${ACCEL}+] / ${ACCEL}+[`, "Move the layer up or down"],
        [`${ACCEL}+Shift+M`, "Merge down"],
      ],
    },
    {
      name: "Edit",
      rows: [
        [`${ACCEL}+Z`, "Undo"],
        [`${ACCEL}+Shift+Z`, "Redo"],
        [`${ACCEL}+X / C / V`, "Cut, copy, paste"],
        [`${ACCEL}+A`, "Select all"],
        [`${ACCEL}+D`, "Deselect"],
        ["Delete", "Clear the selection, or the cell"],
        ["Backspace", "Erase and step back"],
        ["Esc", "Cancel a drag, abandon a path, reset a crop, else deselect"],
      ],
    },
    {
      name: "Typing",
      rows: [
        ["Arrows", "Move the cursor"],
        ["Home / End", "Start or end of the row"],
        ["Tab / Shift+Tab", "Jump four columns"],
        ["Enter", "Next row, or apply a crop"],
        ["F1 – F12", "Type the active hotkey set's bindings"],
      ],
    },
    {
      name: "Format",
      rows: [
        ...STYLES.map(
          (def) =>
            [`${ACCEL}+${def.shift ? "Shift+" : ""}${def.key.toUpperCase()}`, def.name] as [
              string,
              string,
            ],
        ),
        ["", "With a selection, also sets the style on every selected cell"],
      ],
    },
    {
      name: "Tools",
      rows: [
        // Only the first nine have a number: the accelerator is one digit.
        ...TOOLS.map(
          (tool, index) =>
            [
              index < 9
                ? `${tool.key.toUpperCase()} or ${ACCEL}+${index + 1}`
                : tool.key.toUpperCase(),
              tool.name,
            ] as [string, string],
        ),
        ["[ / ]", "Narrower or wider stroke"],
        ["", "A bare letter or bracket works only outside the Type tool"],
      ],
    },
    {
      name: "Splines",
      rows: [
        ["Click", "Place a point; drag it before letting go to adjust it"],
        ["Alt+Click", "Remove a point, or add one on the curve"],
        ["Shift+Drag", "Hold the drag to a row or a column"],
        [`${ACCEL}+Click`, "Snap the point to the middle of a cell"],
        ["Double-click", "Finish the path; on a point, kink the curve there"],
        ["Enter", "Finish the path"],
        ["Esc", "Abandon the path"],
        ["Backspace / Delete", "Mid-path, take back the last point placed"],
        ["", "Otherwise remove the selected point, else the whole guide"],
      ],
    },
    {
      name: "Reference image",
      rows: [
        ["Drag", "Move the picture"],
        ["Drag a handle", "Resize it freely"],
        ["Shift+Drag a corner", "Resize it and keep its shape"],
        ["Alt+Drag a handle", "Resize it about its middle"],
        ["Arrows", "Nudge it a cell"],
        ["Alt+Arrows", "Nudge it a tenth of a cell"],
        ["", "Drop or paste a picture anywhere to set it"],
      ],
    },
    {
      name: "View",
      rows: [
        [`${ACCEL}+= / ${ACCEL}+-`, "Zoom in and out"],
        [`${ACCEL}+0`, "Actual size"],
        [`${ACCEL}+9`, "Fit to window"],
        [`${ACCEL}+Wheel / pinch`, "Zoom about the pointer"],
        ["Space-drag, middle-drag", "Pan"],
        [`${ACCEL}+' / ${ACCEL}+;`, "Grid, guides"],
        [`${ACCEL}+R`, "Rulers"],
        [`${ACCEL}+Shift+P`, "Preview"],
      ],
    },
    {
      name: "Hotkey bar",
      rows: [
        ["Click", "Type the binding"],
        ["Shift-click", "Bind to the current character"],
        ["Alt-click", "Clear the binding"],
      ],
    },
  ];
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    // Capture, so the canvas does not also act on the key.
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal panel" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="panel-title">
          <span>Keyboard Shortcuts</span>
          <button type="button" className="layer-toggle" aria-label="Close" onClick={onClose}>
            {CLOSE_ICON}
          </button>
        </div>
        <div className="panel-body modal-body">
          {groups().map((group) => (
            <fieldset key={group.name} className="shortcut-group">
              <legend>{group.name}</legend>
              <table className="shortcut-table">
                <tbody>
                  {group.rows.map(([keys, description]) => (
                    <tr key={`${group.name}-${keys}-${description}`}>
                      <td className="mono shortcut-keys">{keys}</td>
                      <td>{description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </fieldset>
          ))}
        </div>
      </div>
    </div>
  );
}
