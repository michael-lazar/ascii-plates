import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PNG_SCALES } from "@/render/png";
import { PASTE_MODE_KEYS } from "@/state/types";
import { APP_NAME_PLAIN, newIssueUrl, openLink, RELEASES_URL } from "@/ui/brand";
import { clearCachedData } from "@/ui/caches";
import { ACCEL, DELETE_KEY, focusCanvas } from "@/ui/dom";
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
  /** Rename Layer…, which asks for the active layer's new name. */
  renameLayer: () => void;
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
  /**
   * Whether the keyboard is working the menus, and so where the focus
   * goes when one closes: back to its title, for the next key. A menu the
   * pointer opened gives the keyboard back to the canvas instead.
   */
  const byKeyboard = useRef(false);
  /** Which item to focus once the menu just opened is drawn. */
  const focusOnOpen = useRef<"first" | "last" | null>(null);

  const titleOf = (name: string) =>
    barRef.current?.querySelector<HTMLElement>(`[data-menu="${name}"]`) ?? null;

  /** Open a menu from the keyboard, with the focus on its first or last item. */
  const openWithKeys = (name: string, at: "first" | "last" = "first") => {
    byKeyboard.current = true;
    focusOnOpen.current = at;
    openedByHover.current = null;
    setOpen(name);
  };

  /** Close the open menu, putting the focus back where the next key should go. */
  const close = () => {
    const was = open;
    openedByHover.current = null;
    setOpen(null);
    if (byKeyboard.current && was !== null) titleOf(was)?.focus();
    else if (barRef.current?.contains(document.activeElement)) focusCanvas();
    byKeyboard.current = false;
  };

  useLayoutEffect(() => {
    const at = focusOnOpen.current;
    if (open === null || at === null) return;
    focusOnOpen.current = null;
    const items = barRef.current?.querySelectorAll<HTMLElement>(".menu .menu-item:not(:disabled)");
    (at === "first" ? items?.[0] : items?.[items.length - 1])?.focus();
  }, [open]);

  // A click anywhere else, or Escape, closes the open menu. While one is
  // open its keys are the menu's, wherever the focus is: a menu opened by
  // the pointer answers the arrows too, as a system menu does.
  useEffect(() => {
    if (open === null) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && barRef.current?.contains(event.target)) return;
      byKeyboard.current = false;
      setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey) return;
      const names = menus.map((menu) => menu.name);
      const at = names.indexOf(open);
      const items = [
        ...(barRef.current?.querySelectorAll<HTMLElement>(".menu .menu-item:not(:disabled)") ?? []),
      ];
      const focused = items.indexOf(document.activeElement as HTMLElement);
      const take = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      switch (event.key) {
        case "Escape":
          take();
          close();
          return;
        case "ArrowDown":
        case "ArrowUp": {
          take();
          byKeyboard.current = true;
          const way = event.key === "ArrowDown" ? 1 : -1;
          const next =
            focused < 0
              ? way > 0
                ? 0
                : items.length - 1
              : (focused + way + items.length) % items.length;
          items[next]?.focus();
          return;
        }
        case "Home":
        case "End":
          take();
          byKeyboard.current = true;
          items[event.key === "Home" ? 0 : items.length - 1]?.focus();
          return;
        case "ArrowLeft":
        case "ArrowRight": {
          take();
          const next =
            names[(at + (event.key === "ArrowRight" ? 1 : -1) + names.length) % names.length]!;
          // Into the next menu's items if the keyboard was in this one's.
          if (focused >= 0) openWithKeys(next);
          else {
            openedByHover.current = null;
            setOpen(next);
            if (byKeyboard.current) titleOf(next)?.focus();
          }
          return;
        }
        case "Tab":
          // Leaves the menu, from its title, so Tab goes on along the bar
          // rather than starting again from the top of the window.
          if (focused >= 0) titleOf(open)?.focus();
          byKeyboard.current = false;
          setOpen(null);
          return;
        case "Enter":
        case " ":
          // An item with the focus is pressed by the key; with none, the
          // key is the menu's and does nothing, rather than reach the canvas.
          if (focused < 0) take();
          return;
        default:
          // A typed character does not go on to the canvas under an open menu.
          if ([...event.key].length === 1 && !event.altKey) take();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    // Capture, so the window's own handler never sees a key the menu took.
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", onKey, true);
    };
  });

  const { plate } = state;
  const activeIndex = plate.layers.findIndex((l) => l.id === plate.activeLayerId);
  const active = plate.layers[activeIndex];
  // Named for the file they will write, as the native menu's are.
  const blinks = store.compositedBlinks();
  const png = blinks && state.prefs.animateExport ? "Animated PNG" : "PNG";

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
          label: `Export ${png} ${scale}×…`,
          shortcut: scale === 2 ? `${ACCEL}+Shift+E` : undefined,
          run: () => {
            actions.exportPng(scale);
          },
        })),
        {
          // The native menu has it in the Export submenu, under the
          // scales; here it follows them. Greyed out with nothing that
          // blinks, so it is there to be found before it matters.
          label: "Animate Blinking in PNG",
          checked: state.prefs.animateExport,
          disabled: !blinks,
          run: () => {
            store.toggleExportAnimation();
          },
        },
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
        {
          label: "Font Browser…",
          run: () => {
            store.showFonts();
          },
        },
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
        { label: "Rename Layer…", run: actions.renameLayer },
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
        // The mask button on the layer's row.
        {
          label: "Use Mask",
          checked: Boolean(active?.mask) && Boolean(active?.maskEnabled),
          disabled: !active?.mask,
          run: () => {
            if (active?.mask) store.setLayerMaskEnabled(active.id, !active.maskEnabled);
          },
        },
        { separator: true, label: "" },
        {
          // The active layer's eye.
          label: "Show Layer",
          checked: active?.visible ?? true,
          run: () => {
            if (active) store.setLayerVisible(active.id, !active.visible);
          },
        },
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
      // Named for the panel it pairs with. The native menu also has a
      // Theme submenu, to choose one; this bar has no submenus, and the
      // themes are too many to list in the menu itself, so the window
      // does the choosing here.
      name: "Colors",
      items: [
        {
          label: "Themes…",
          run: () => {
            store.showThemes();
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
        {
          label: "Grayscale",
          checked: state.prefs.grayscale,
          run: () => {
            store.toggleGrayscale();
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
            data-menu={menu.name}
            aria-expanded={open === menu.name}
            aria-haspopup="menu"
            onClick={(event) => {
              if (openedByHover.current === menu.name) {
                openedByHover.current = null;
                return;
              }
              if (open === menu.name) {
                close();
                return;
              }
              // From Enter or Space, which give a click no count.
              if (event.detail === 0) openWithKeys(menu.name);
              else setOpen(menu.name);
            }}
            onKeyDown={(event) => {
              // With nothing open: Down and Up open the menu, Left and
              // Right go along the bar. Once one is open the menu's own
              // keys take over.
              if (open !== null || event.altKey || event.metaKey || event.ctrlKey) return;
              const names = menus.map((entry) => entry.name);
              const at = names.indexOf(menu.name);
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                event.stopPropagation();
                openWithKeys(menu.name, event.key === "ArrowDown" ? "first" : "last");
              } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                event.stopPropagation();
                const way = event.key === "ArrowRight" ? 1 : -1;
                titleOf(names[(at + way + names.length) % names.length]!)?.focus();
              }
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
                      close();
                      item.run?.();
                    }}
                    // With the keyboard in the menu, the pointer moves its
                    // highlight, so only ever one item is lit.
                    onPointerEnter={(event) => {
                      if (barRef.current?.querySelector(".menu-item:focus")) {
                        event.currentTarget.focus();
                      }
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
