import { useEffect, useRef, useState } from "react";
import { cropChangesCanvas } from "@/core/crop";
import { PNG_SCALES } from "@/render/png";
import { useEditor, useStore } from "@/ui/hooks";

export interface MenuActions {
  newDocument: () => void;
  open: () => void;
  save: () => void;
  saveAs: () => void;
  exportText: (format: "txt" | "ans") => void;
  exportPng: (scale: number) => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  applyCrop: () => void;
  showShortcuts: () => void;
}

interface Item {
  label: string;
  shortcut?: string | undefined;
  run?: (() => void) | undefined;
  disabled?: boolean | undefined;
  separator?: boolean | undefined;
}

/** Paste strategies, in the order they appear under Edit. */
const PASTE_MODES = [
  { id: "transparent", label: "transparent (skip blanks)" },
  { id: "over", label: "over (blanks included)" },
  { id: "under", label: "underneath (fill gaps only)" },
] as const;

const ACCEL = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform) ? "Cmd" : "Ctrl";

export function MenuBar({ actions }: { actions: MenuActions }): React.ReactElement {
  const state = useEditor();
  const store = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  /**
   * The menu that hovering just opened.
   *
   * Moving onto another title while a menu is open opens that one, and the
   * click that carried the pointer there arrives immediately after. Without
   * knowing the hover did it, that click reads as a second click on an open
   * menu and shuts it again -- so clicking straight from File to Edit would
   * leave nothing open.
   */
  const openedByHover = useRef<string | null>(null);

  // A click anywhere else, or Escape, closes the open menu.
  useEffect(() => {
    if (open === null) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && barRef.current?.contains(event.target)) return;
      setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        openedByHover.current = null;
        setOpen(null);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const menus: Array<{ name: string; items: Item[] }> = [
    {
      name: "File",
      items: [
        { label: "New", shortcut: `${ACCEL}+N`, run: actions.newDocument },
        { label: "Open…", shortcut: `${ACCEL}+O`, run: actions.open },
        { label: "Save", shortcut: `${ACCEL}+S`, run: actions.save },
        { label: "Save As…", shortcut: `${ACCEL}+Shift+S`, run: actions.saveAs },
        { separator: true, label: "" },
        {
          label: "Export Text…",
          run: () => {
            actions.exportText("txt");
          },
        },
        {
          label: "Export ANSI…",
          run: () => {
            actions.exportText("ans");
          },
        },
        ...PNG_SCALES.map((scale) => ({
          label: `Export PNG ${scale}×…`,
          shortcut: scale === 2 ? `${ACCEL}+E` : undefined,
          run: () => {
            actions.exportPng(scale);
          },
        })),
      ],
    },
    {
      name: "Edit",
      items: [
        {
          label: "Undo",
          shortcut: `${ACCEL}+Z`,
          disabled: !store.canUndo,
          run: () => {
            store.undo();
          },
        },
        {
          label: "Redo",
          shortcut: `${ACCEL}+Shift+Z`,
          disabled: !store.canRedo,
          run: () => {
            store.redo();
          },
        },
        { separator: true, label: "" },
        { label: "Cut", shortcut: `${ACCEL}+X`, run: actions.cut },
        { label: "Copy", shortcut: `${ACCEL}+C`, run: actions.copy },
        { label: "Paste", shortcut: `${ACCEL}+V`, run: actions.paste },
        ...PASTE_MODES.map((mode) => ({
          label: `  Paste ${mode.label}`,
          // A bullet marks the active mode, in place of a radio control.
          shortcut: state.prefs.pasteMode === mode.id ? "•" : undefined,
          run: () => {
            store.setPasteMode(mode.id);
          },
        })),
        {
          label: "Delete",
          shortcut: "Del",
          run: () => {
            store.deleteSelection();
          },
        },
        { separator: true, label: "" },
        {
          label: "Select All",
          shortcut: `${ACCEL}+A`,
          run: () => {
            store.selectAll();
          },
        },
        {
          label: "Deselect",
          shortcut: `${ACCEL}+D`,
          disabled: state.selection === null,
          run: () => {
            store.clearSelection();
          },
        },
      ],
    },
    {
      name: "Plate",
      items: [
        {
          label: "Crop to Selection",
          disabled: state.selection === null,
          run: () => {
            if (state.selection) store.crop(state.selection.bounds);
          },
        },
        {
          label: "Crop to Border",
          run: () => {
            store.cropToBorder();
          },
        },
        {
          label: "Apply Crop",
          shortcut: "Enter",
          disabled:
            state.crop === null ||
            !cropChangesCanvas(state.crop, state.plate.width, state.plate.height),
          run: actions.applyCrop,
        },
        { separator: true, label: "" },
        {
          label: "Toggle Border",
          run: () => {
            store.setBorder({ enabled: !state.plate.border.enabled });
          },
        },
        {
          label: "Invert Canvas Colors",
          run: () => {
            store.invertDefaults();
          },
        },
      ],
    },
    {
      name: "Layer",
      items: [
        {
          label: "New Layer",
          run: () => {
            store.addLayer();
          },
        },
        {
          label: "Duplicate Layer",
          run: () => {
            store.duplicateLayer(state.plate.activeLayerId);
          },
        },
        {
          label: "Delete Layer",
          disabled: state.plate.layers.length <= 1,
          run: () => {
            store.removeLayer(state.plate.activeLayerId);
          },
        },
        {
          label: "Merge Down",
          run: () => {
            store.mergeLayerDown(state.plate.activeLayerId);
          },
        },
      ],
    },
    {
      name: "View",
      items: [
        {
          label: "Zoom In",
          shortcut: `${ACCEL}++`,
          run: () => {
            store.setViewport({ ...state.viewport, zoom: state.viewport.zoom * 1.25 });
          },
        },
        {
          label: "Zoom Out",
          shortcut: `${ACCEL}+-`,
          run: () => {
            store.setViewport({ ...state.viewport, zoom: state.viewport.zoom / 1.25 });
          },
        },
        {
          label: "Actual Size",
          shortcut: `${ACCEL}+0`,
          run: () => {
            store.setViewport({ ...state.viewport, zoom: 1 });
          },
        },
        {
          label: "Fit to Window",
          shortcut: `${ACCEL}+9`,
          run: () => {
            store.requestFit();
          },
        },
        { separator: true, label: "" },
        {
          label: state.prefs.showGrid ? "Hide Grid" : "Show Grid",
          run: () => {
            store.toggleGrid();
          },
        },
        {
          label: state.prefs.showGuides ? "Hide Guides" : "Show Guides",
          run: () => {
            store.toggleGuides();
          },
        },
        {
          label: state.prefs.showSplines ? "Hide Splines" : "Show Splines",
          run: () => {
            store.toggleSplines();
          },
        },
      ],
    },
    {
      name: "Help",
      items: [{ label: "Keyboard Shortcuts", run: actions.showShortcuts }],
    },
  ];

  return (
    <div className="menubar" ref={barRef}>
      {menus.map((menu) => (
        <div key={menu.name} className="menubar-item">
          <button
            type="button"
            className="menubar-button"
            aria-expanded={open === menu.name}
            aria-haspopup="menu"
            onClick={() => {
              if (openedByHover.current === menu.name) {
                openedByHover.current = null;
                return;
              }
              setOpen((current) => (current === menu.name ? null : menu.name));
            }}
            onPointerEnter={() => {
              // Once a menu is open, hovering moves between them.
              setOpen((current) => {
                if (current === null || current === menu.name) return current;
                openedByHover.current = menu.name;
                return menu.name;
              });
            }}
            onPointerLeave={() => {
              if (openedByHover.current === menu.name) openedByHover.current = null;
            }}
          >
            {menu.name}
          </button>

          {open === menu.name ? (
            <div className="menu" role="menu">
              {menu.items.map((item, index) =>
                item.separator ? (
                  // Separators carry no label, so position is their identity.
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above
                  <div key={`sep-${index}`} className="menu-separator" />
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    className="menu-item"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      setOpen(null);
                      item.run?.();
                    }}
                  >
                    <span>{item.label}</span>
                    {item.shortcut ? <span className="menu-shortcut">{item.shortcut}</span> : null}
                  </button>
                ),
              )}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
