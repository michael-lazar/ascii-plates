import { useEffect, useRef, useState } from "react";
import { PNG_SCALES } from "@/render/png";
import { PASTE_MODE_KEYS } from "@/state/types";
import { APP_NAME_PLAIN, newIssueUrl, openLink, RELEASES_URL } from "@/ui/brand";
import { clearCachedData } from "@/ui/caches";
import { ACCEL, DELETE_KEY } from "@/ui/dom";
import { useEditor, useStore } from "@/ui/hooks";
import { ZOOM_LEVELS } from "../../electron/menu";

export interface MenuActions {
  newDocument: () => void;
  open: () => void;
  /** Open in Current Window. Desktop only: in the browser, Open already does it. */
  openHere: () => void;
  openReference: () => void;
  save: () => void;
  saveAs: () => void;
  revert: () => void;
  exportText: (format: "txt" | "ans" | "ans24") => void;
  exportPng: (scale: number) => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  showCanvasSize: () => void;
  showSettings: () => void;
  showAbout: () => void;
}

interface Item {
  label: string;
  shortcut?: string | undefined;
  run?: (() => void) | undefined;
  disabled?: boolean | undefined;
  separator?: boolean | undefined;
  /**
   * For a switch: whether it is on. Drawn as a tick in the margin, the
   * way a menu shows a setting, rather than as a label that changes
   * between Show and Hide -- a label that says what the click will do
   * has to be read; a tick is seen.
   */
  checked?: boolean | undefined;
}

/**
 * Paste strategies, in the order they appear under Edit.
 *
 * The native menu has them as a Paste Mode submenu of radio items. This
 * bar has no submenus, so they are three checked items in a group of
 * their own, each named as the way a paste will land.
 */
const PASTE_MODES = [
  { id: "transparent", label: "Paste Transparent" },
  { id: "over", label: "Paste Over" },
  { id: "under", label: "Paste Under" },
] as const;

/**
 * The Text tool's cursors, in the order they appear under View.
 *
 * A Text Cursor submenu in the native menu; here, as with the paste
 * modes, checked items in a group of their own.
 */
const CURSOR_STYLES = [
  { id: "underline", label: "Underline Cursor" },
  { id: "blinking-underline", label: "Blinking Underline Cursor" },
  { id: "block", label: "Blinking Block Cursor" },
  { id: "outline", label: "Dotted Outline Cursor" },
] as const;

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

  const { plate } = state;
  const activeIndex = plate.layers.findIndex((l) => l.id === plate.activeLayerId);
  const active = plate.layers[activeIndex];

  const menus: Array<{ name: string; items: Item[] }> = [
    {
      name: "File",
      items: [
        { label: "New", shortcut: `${ACCEL}+N`, run: actions.newDocument },
        { label: "Open…", shortcut: `${ACCEL}+O`, run: actions.open },
        { label: "Open Reference Image…", run: actions.openReference },
        {
          label: "Remove Reference Image",
          disabled: plate.reference === null,
          run: () => {
            store.removeReference();
          },
        },
        { separator: true, label: "" },
        { label: "Save", shortcut: `${ACCEL}+S`, run: actions.save },
        { label: "Save As…", shortcut: `${ACCEL}+Shift+S`, run: actions.saveAs },
        {
          label: "Revert to Saved",
          // A file on disk, with changes since it was saved. The browser
          // build never has a path, so it is never offered there.
          disabled: state.filePath === null || !state.dirty,
          run: actions.revert,
        },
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
        {
          // Every colour spelled out, the palette's and the default colours too,
          // so the file does not depend on the terminal that shows it.
          label: "Export ANSI (all colors as RGB)…",
          run: () => {
            actions.exportText("ans24");
          },
        },
        ...PNG_SCALES.map((scale) => ({
          label: `Export PNG ${scale}×…`,
          shortcut: scale === 2 ? `${ACCEL}+Shift+E` : undefined,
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
          // Named for the step, as a Mac menu does: the step to be taken
          // back may be nowhere on screen.
          label: store.undoLabel ? `Undo ${store.undoLabel}` : "Undo",
          shortcut: `${ACCEL}+Z`,
          disabled: !store.canUndo,
          run: () => {
            store.undo();
          },
        },
        {
          label: store.redoLabel ? `Redo ${store.redoLabel}` : "Redo",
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
          label: mode.label,
          shortcut: PASTE_MODE_KEYS[mode.id],
          checked: state.prefs.pasteMode === mode.id,
          run: () => {
            store.setPasteMode(mode.id);
          },
        })),
        {
          label: "Delete",
          shortcut: DELETE_KEY,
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
        {
          label: "Invert Selection",
          shortcut: `${ACCEL}+Shift+I`,
          run: () => {
            store.invertSelection();
          },
        },
        { separator: true, label: "" },
        { label: "Settings…", shortcut: `${ACCEL}+,`, run: actions.showSettings },
      ],
    },
    {
      // Named for the panel it pairs with: what is in here is what is in
      // there and in the Frame panel, the whole sheet.
      name: "Document",
      items: [
        { label: "Canvas Size…", run: actions.showCanvasSize },
        { separator: true, label: "" },
        {
          label: "Crop to Selection",
          disabled: state.selection === null,
          run: () => {
            if (state.selection) store.crop(state.selection.bounds);
          },
        },
        { separator: true, label: "" },
        // The Frame panel's two switches, worded as the panel has them.
        {
          label: "Use Frame",
          checked: plate.frame.enabled,
          run: () => {
            store.setFrameEnabled(!plate.frame.enabled);
          },
        },
        {
          label: "Mask the Frame",
          checked: plate.frame.masked,
          disabled: !plate.frame.enabled,
          run: () => {
            store.setFrameMasked(!plate.frame.masked);
          },
        },
      ],
    },
    {
      name: "Layer",
      items: [
        {
          label: "New Layer",
          shortcut: `${ACCEL}+Shift+N`,
          run: () => {
            store.addLayer();
          },
        },
        {
          label: "Duplicate Layer",
          shortcut: `${ACCEL}+J`,
          run: () => {
            store.duplicateLayer(plate.activeLayerId);
          },
        },
        {
          label: "Delete Layer",
          disabled: plate.layers.length <= 1,
          run: () => {
            store.removeLayer(plate.activeLayerId);
          },
        },
        { separator: true, label: "" },
        {
          label: "Move Layer Up",
          shortcut: `${ACCEL}+]`,
          disabled: activeIndex >= plate.layers.length - 1,
          run: () => {
            store.moveLayer(plate.activeLayerId, activeIndex + 1);
          },
        },
        {
          label: "Move Layer Down",
          shortcut: `${ACCEL}+[`,
          disabled: activeIndex <= 0,
          run: () => {
            store.moveLayer(plate.activeLayerId, activeIndex - 1);
          },
        },
        {
          label: "Merge Down",
          shortcut: `${ACCEL}+E`,
          disabled: activeIndex <= 0,
          run: () => {
            store.mergeLayerDown(plate.activeLayerId);
          },
        },
        { separator: true, label: "" },
        {
          label: "Mask from Selection",
          disabled: state.selection === null,
          run: () => {
            store.maskFromSelection(plate.activeLayerId);
          },
        },
        {
          label: "Mask to Selection",
          disabled: !active?.mask,
          run: () => {
            store.selectLayerMask(plate.activeLayerId);
          },
        },
        {
          label: "Invert Mask",
          disabled: !active?.mask,
          run: () => {
            store.invertLayerMask(plate.activeLayerId);
          },
        },
        {
          label: "Clear Mask",
          disabled: !active?.mask,
          run: () => {
            store.clearLayerMask(plate.activeLayerId);
          },
        },
        { separator: true, label: "" },
        {
          // The Background's eye, which is also the transparency view.
          label: "Show Background",
          checked: plate.backgroundVisible,
          run: () => {
            store.setBackgroundVisible(!plate.backgroundVisible);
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
        // The native menu's Zoom Level submenu, as a group of its own. Here
        // the level can be ticked, since the bar draws from the state.
        ...ZOOM_LEVELS.map((level) => ({
          label: `${level}%`,
          checked: Math.round(state.viewport.zoom * 100) === level,
          run: () => {
            store.setZoom(level / 100);
          },
        })),
        { separator: true, label: "" },
        // The tool column's four switches, then Splines, which the Spline
        // tool shows in any case.
        {
          label: "Grid",
          shortcut: `${ACCEL}+'`,
          checked: state.prefs.showGrid,
          run: () => {
            store.toggleGrid();
          },
        },
        {
          label: "Guides",
          shortcut: `${ACCEL}+;`,
          checked: state.prefs.showGuides,
          run: () => {
            store.toggleGuides();
          },
        },
        {
          label: "Reference Image",
          checked: state.prefs.showReference,
          run: () => {
            store.toggleReference();
          },
        },
        {
          label: "Preview",
          shortcut: `${ACCEL}+Shift+P`,
          checked: state.prefs.showPreview,
          run: () => {
            store.togglePreview();
          },
        },
        {
          label: "Character Lookup",
          checked: state.prefs.showLookup,
          run: () => {
            store.toggleLookup();
          },
        },
        {
          label: "Splines",
          checked: state.prefs.showSplines,
          run: () => {
            store.toggleSplines();
          },
        },
        {
          label: "Layer Mask",
          shortcut: `${ACCEL}+\\`,
          checked: state.prefs.showMask,
          run: () => {
            store.toggleMask();
          },
        },
        { separator: true, label: "" },
        ...CURSOR_STYLES.map((style) => ({
          label: style.label,
          checked: state.prefs.cursorStyle === style.id,
          run: () => {
            store.setCursorStyle(style.id);
          },
        })),
        {
          label: "Animate Blinking",
          checked: state.prefs.animateBlink,
          run: () => {
            store.toggleBlinkAnimation();
          },
        },
      ],
    },
    {
      name: "Help",
      items: [
        { label: "Report an Issue", run: () => openLink(newIssueUrl()) },
        { label: "Release Notes", run: () => openLink(RELEASES_URL) },
        { separator: true, label: "" },
        {
          label: "Clear Cached Data",
          run: () => {
            void clearCachedData().then(() => {
              store.setMessage("Cleared cached data");
            });
          },
        },
        { separator: true, label: "" },
        // Last in Help, where Windows and Linux programs keep it.
        { label: `About ${APP_NAME_PLAIN}`, run: actions.showAbout },
      ],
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
                    // A switch is a checkbox item and says whether it is
                    // on; everything else is a plain item.
                    {...(item.checked === undefined
                      ? { role: "menuitem" }
                      : {
                          role: "menuitemcheckbox",
                          "aria-checked": item.checked,
                          "data-checked": item.checked,
                        })}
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
