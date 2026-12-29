/**
 * Desktop host integration.
 *
 * Under Electron the menu lives in the OS menu bar and sends commands
 * here, so both menus drive exactly the same actions. The host is also
 * told which document is open, which is what gives the window its title,
 * its proxy icon and its modified dot.
 */

import { useEffect } from "react";
import { layerIndex } from "@/core/plate";
import { isEmbeddedReference } from "@/core/reference";
import { THEMES, themeLabel, themeStatus } from "@/core/themes";
import { BACKDROPS } from "@/render/renderer";
import type { EditorStore } from "@/state/store";
import { APPEARANCE_SETTINGS, CANVAS_VIEWS, GUIDE_DIVISIONS, typesText } from "@/state/types";
import { currentAppearance } from "@/ui/appearanceChange";
import { keepCopies } from "@/ui/autosave";
import { newIssueUrl, openLink, RELEASES_URL } from "@/ui/brand";
import { clearCachedData } from "@/ui/caches";
import { dialogOpen, focusInTextEntry, runFieldCommand } from "@/ui/dom";
import { hasSavedFile, openHostFile, restoreRecovered } from "@/ui/files";
import { chordOfAccelerator, flashShortcut } from "@/ui/keyPress";
import type { MenuActions } from "@/ui/MenuBar";
import {
  appearanceCommand,
  backdropCommand,
  canvasViewCommand,
  guideDivisionsCommand,
  type MenuState,
  type MenuTheme,
  THEME_COMMAND,
  ZOOM_LEVELS,
} from "../../electron/menu";

/** True when the desktop bridge is present. */
export function isDesktop(): boolean {
  return typeof window !== "undefined" && window.asciiPlates !== undefined;
}

function bridge() {
  return typeof window === "undefined" ? undefined : window.asciiPlates;
}

/**
 * Whether the next launch reopens the documents open at quit. The host
 * keeps it, since it is wanted before any page has loaded. Null in the
 * browser, which has no session to reopen.
 */
export function hostReopenDocuments(): Promise<boolean> | null {
  return bridge()?.reopenDocuments() ?? null;
}

export function setHostReopenDocuments(on: boolean): void {
  bridge()?.setReopenDocuments(on);
}

/**
 * Whether the agent bridge is listening: Allow control from other programs,
 * in Settings. The host keeps it, as it keeps the other. Null in the
 * browser, which has no bridge.
 */
export function hostAgentBridge(): Promise<boolean> | null {
  return bridge()?.agentBridge() ?? null;
}

export function setHostAgentBridge(on: boolean): void {
  bridge()?.setAgentBridge(on);
}

/** Keep the host window in step with the open document. */
export function useDocumentState(fileName: string, filePath: string | null, dirty: boolean): void {
  useEffect(() => {
    bridge()?.setDocumentState({ fileName, filePath, dirty });
  }, [fileName, filePath, dirty]);
}

/**
 * The menu's switches, as the editor has them.
 *
 * Built from the store's state rather than kept apart from it, so the
 * menu cannot drift from the panels and the tool column that show the
 * same switches.
 */
export function menuStateOf(store: EditorStore): MenuState {
  const { prefs, plate, filePath, dirty, selection, lastSelection, sidebarCollapsed } =
    store.getState();
  const activeIndex = plate.layers.findIndex((layer) => layer.id === plate.activeLayerId);
  const active = plate.layers[activeIndex];
  // Labelled as the Colors panel's list labels them: the one in use marked
  // edited, and a theme this machine lacks on its own at the top.
  const { themeId, palette, defaultColors } = plate;
  const label = (id: string, name: string) =>
    id === themeId ? themeLabel(id, palette, defaultColors, prefs.themes) : name;
  const entry = (theme: { id: string; name: string }): MenuTheme => ({
    id: theme.id,
    label: label(theme.id, theme.name),
  });
  const missing = themeStatus(themeId, palette, defaultColors, prefs.themes) === "unsaved";
  return {
    showGrid: prefs.showGrid,
    showGuides: prefs.showGuides,
    guideDivisions: prefs.guideDivisions,
    showSplines: prefs.showSplines,
    showRulerMarks: prefs.showRulerMarks,
    showMask: prefs.showMask,
    canvasView: prefs.canvasView,
    appearance: prefs.appearance,
    backdrop: prefs.backdrop,
    showReference: prefs.showReference,
    showPreview: prefs.showPreview,
    showLookup: prefs.showLookup,
    showSidebar: !sidebarCollapsed,
    backgroundVisible: plate.backgroundVisible,
    layerVisible: active?.visible ?? true,
    layerHasMask: Boolean(active?.mask),
    maskEnabled: active?.maskEnabled ?? true,
    frameEnabled: plate.frame.enabled,
    pasteMode: prefs.pasteMode,
    blinks: store.compositedBlinks(),
    // A path on the desktop, or the file a browser opened or saved.
    canRevert: (filePath !== null || hasSavedFile()) && dirty,
    hasReference: plate.reference !== null,
    hasSelection: selection !== null,
    canReselect: lastSelection !== null,
    canUndo: store.canUndo || focusInTextEntry(),
    canRedo: store.canRedo || focusInTextEntry(),
    canDeleteLayer: plate.layers.length > 1,
    canMoveLayerUp: activeIndex >= 0 && activeIndex < plate.layers.length - 1,
    canMoveLayerDown: activeIndex > 0,
    undoLabel: store.undoLabel,
    redoLabel: store.redoLabel,
    builtInThemes: THEMES.map(entry),
    savedThemes: prefs.themes.map(entry),
    missingTheme: missing ? { id: themeId, label: label(themeId, themeId) } : null,
    themeId,
  };
}

/**
 * Keep the native menu's checkboxes and radios true to the editor.
 *
 * A native menu is a picture taken when it is built, so the host is told
 * whenever one of the things it pictures changes, and builds it again.
 * Sent only when something it shows has changed, not on every state
 * change: the editor changes state on every pointer move.
 */
export function useMenuState(store: EditorStore): void {
  useEffect(() => {
    const host = bridge();
    if (!host) return;
    let last = "";
    const push = () => {
      const state = menuStateOf(store);
      const key = JSON.stringify(state);
      if (key === last) return;
      last = key;
      host.setMenuState(state);
    };
    push();
    // Undo and Redo stay on while a text field has the focus, so the
    // menu is told when the focus moves as well.
    document.addEventListener("focusin", push);
    document.addEventListener("focusout", push);
    const unsubscribe = store.subscribe(push);
    return () => {
      document.removeEventListener("focusin", push);
      document.removeEventListener("focusout", push);
      unsubscribe();
    };
  }, [store]);
}

/**
 * Share the clipboard with the other windows.
 *
 * Each window's store holds what was last copied, with its colours and
 * attributes; the system clipboard has only the text. So whatever this window
 * puts on its clipboard -- a copy, a cut, text pasted in -- is passed to
 * the host for the others, and whatever another window copies is put on
 * this one's. Paste and every other use of the clipboard then work across
 * windows as they do within one.
 */
export function useSharedClipboard(store: EditorStore): void {
  useEffect(() => {
    const host = bridge();
    if (!host) return;
    // What this window last had, so what arrives from the host is not
    // sent straight back to it.
    let last = store.getState().clipboard;
    const unsubscribe = host.onClipboard((grid) => {
      last = grid;
      store.set({ clipboard: grid });
    });
    const unwatch = store.subscribe(() => {
      const { clipboard } = store.getState();
      if (clipboard === last) return;
      last = clipboard;
      if (clipboard) host.shareClipboard(clipboard);
    });
    return () => {
      unsubscribe();
      unwatch();
    };
  }, [store]);
}

/**
 * Keep each picture the plate carries whole in the app's own folder, and
 * carry it by name from then on.
 *
 * Covers every way a picture arrives: set from a file, a drop or a paste,
 * and a plate saved before pictures were kept, which comes in carrying
 * one. Taking the name is not an edit, so a plate just opened stays
 * clean. A picture that cannot be kept stays in the plate as it was,
 * which is how the browser keeps one anyway; it is not tried again.
 */
export function useKeptReference(store: EditorStore): void {
  useEffect(() => {
    const host = bridge();
    if (!host) return;
    // Only the last one, rather than every one: each is a whole picture.
    let tried: string | null = null;
    const keep = async (src: string) => {
      try {
        const blob = await (await fetch(src)).blob();
        const name = await host.keepReference(new Uint8Array(await blob.arrayBuffer()), blob.type);
        store.keptReference(src, name);
      } catch {
        // Left carried whole.
      }
    };
    const check = () => {
      const src = store.getState().plate.reference?.src;
      if (!src || !isEmbeddedReference(src) || src === tried) return;
      tried = src;
      void keep(src);
    };
    check();
    return store.subscribe(check);
  }, [store]);
}

/** Open files handed over by Finder, the dock, or Open Recent. */
export function useHostFileOpen(store: EditorStore): void {
  useEffect(() => {
    return bridge()?.onOpenFile((file) => {
      void openHostFile(store, file);
    });
  }, [store]);
}

/** Show the unsaved changes the host brings back from a recovery copy. */
export function useRecoveredDocument(store: EditorStore): void {
  useEffect(() => {
    return bridge()?.onRecover((document) => {
      restoreRecovered(store, document);
    });
  }, [store]);
}

/**
 * Keep a copy of the unsaved changes on disk, in case of a crash.
 *
 * Only a document with changes is copied. The host deletes the copy
 * itself once the document is saved or closed.
 */
export function useAutosave(store: EditorStore): void {
  useEffect(() => {
    const host = bridge();
    if (!host) return;
    return keepCopies(store, {
      keyOf: ({ dirty, revision }) => (dirty ? String(revision) : null),
      write: ({ fileName, filePath, plate }) => {
        host.writeRecovery({ fileName, filePath, plate });
      },
      clear: () => {},
    }).stop;
  }, [store]);
}

/**
 * What each native menu command does.
 *
 * A plain map rather than a switch, so a test can check it covers every
 * command the menu is capable of sending.
 */
export function commandMap(store: EditorStore, actions: MenuActions): Record<string, () => void> {
  const plate = () => store.getState().plate;

  return {
    // file
    new: actions.newDocument,
    open: actions.open,
    openHere: actions.openHere,
    openReference: actions.openReference,
    clearReference: () => store.clearReference(),
    save: actions.save,
    saveAs: actions.saveAs,
    revert: actions.revert,
    renameDocument: actions.renameDocument,
    exportTxt: () => actions.exportText("txt"),
    exportAns: () => actions.exportText("ans"),
    exportAns24: () => actions.exportText("ans24"),
    exportPng1: () => actions.exportPng(1),
    exportPng2: () => actions.exportPng(2),
    exportPng3: () => actions.exportPng(3),
    exportPng4: () => actions.exportPng(4),

    // edit
    // The clipboard, as the browser's bar sends it; the native menu has
    // the system's roles in their place.
    cut: actions.cut,
    copy: actions.copy,
    paste: actions.paste,
    // Not under a dialog: the Theme Editor shows colours an undo would
    // change behind it, and no dialog promises its steps can be undone
    // while it is open. A field in it still undoes its own typing.
    undo: () => {
      if (!runFieldCommand("undo") && !dialogOpen()) store.undo();
    },
    redo: () => {
      if (!runFieldCommand("redo") && !dialogOpen()) store.redo();
    },
    delete: () => {
      if (focusInTextEntry()) return;
      const { selection, floating, tool } = store.getState();
      if (selection || floating) store.deleteSelection();
      else if (typesText(tool)) store.deleteAtCursor();
    },
    selectAll: () => {
      if (!runFieldCommand("selectAll")) store.selectAll();
    },
    deselect: () => store.clearSelection(),
    reselect: () => store.reselect(),
    invertSelection: () => store.invertSelection(),
    pasteTransparent: () => store.setPasteMode("transparent"),
    pasteOver: () => store.setPasteMode("over"),
    pasteUnder: () => store.setPasteMode("under"),

    // document
    canvasSize: actions.showCanvasSize,
    showFonts: () => store.showFonts(),
    showHotkeys: () => store.showHotkeys(),
    cropSelection: () => {
      const { selection } = store.getState();
      if (selection) store.cropFramed(selection.bounds);
    },
    cropContent: () => store.cropToContent(),
    replaceDefaultColors: actions.showReplaceDefaults,
    removeColors: () => store.removeColors(),
    removeAttributes: () => store.removeAttributes(),
    clearCanvas: () => store.clearCanvas(),
    toggleFrame: () => store.setFrameEnabled(!plate().frame.enabled),

    // layer
    newLayer: () => store.addLayer(),
    duplicateLayer: () => store.duplicateLayer(plate().activeLayerId),
    deleteLayer: () => store.removeLayer(plate().activeLayerId),
    moveLayerUp: () => {
      const id = plate().activeLayerId;
      store.moveLayer(id, layerIndex(plate(), id) + 1);
    },
    moveLayerDown: () => {
      const id = plate().activeLayerId;
      store.moveLayer(id, layerIndex(plate(), id) - 1);
    },
    mergeDown: () => store.mergeLayerDown(plate().activeLayerId),
    renameLayer: actions.renameLayer,
    toggleLayerVisible: () => {
      const id = plate().activeLayerId;
      const layer = plate().layers[layerIndex(plate(), id)];
      if (layer) store.setLayerVisible(id, !layer.visible);
    },
    maskFromSelection: () => store.maskFromSelection(plate().activeLayerId),
    maskToSelection: () => store.selectLayerMask(plate().activeLayerId),
    invertMask: () => store.invertLayerMask(plate().activeLayerId),
    clearMask: () => store.clearLayerMask(plate().activeLayerId),
    toggleLayerMask: () => {
      const id = plate().activeLayerId;
      const layer = plate().layers[layerIndex(plate(), id)];
      if (layer?.mask) store.setLayerMaskEnabled(id, !layer.maskEnabled);
    },
    toggleBackground: () => store.setBackgroundVisible(!plate().backgroundVisible),

    // colors
    showThemes: () => store.showThemes(),

    // view
    zoomIn: () => store.zoomBy(1.25),
    zoomOut: () => store.zoomBy(1 / 1.25),
    zoomReset: () => store.setZoom(1),
    zoomFit: () => store.requestFit(),
    ...Object.fromEntries(
      ZOOM_LEVELS.map((level) => [`zoom${level}`, () => store.setZoom(level / 100)]),
    ),
    toggleGrid: () => store.toggleGrid(),
    toggleGuides: () => store.toggleGuides(),
    toggleSplines: () => store.toggleSplines(),
    ...Object.fromEntries(
      GUIDE_DIVISIONS.map((divisions) => [
        guideDivisionsCommand(divisions),
        () => store.setGuideDivisions(divisions),
      ]),
    ),
    toggleRulerMarks: () => store.toggleRulerMarks(),
    toggleMask: () => store.toggleMask(),
    nextCanvasView: () => store.nextCanvasView(),
    ...Object.fromEntries(
      CANVAS_VIEWS.map((view) => [canvasViewCommand(view), () => store.setCanvasView(view)]),
    ),
    toggleReference: () => store.toggleReference(),
    togglePreview: () => store.togglePreview(),
    toggleLookup: () => store.toggleLookup(),
    showTextStyles: () => store.showTextStyles(),
    toggleSidebar: () => store.toggleSidebar(),
    nextAppearance: () => store.nextAppearance(currentAppearance()),
    ...Object.fromEntries(
      APPEARANCE_SETTINGS.map((appearance) => [
        appearanceCommand(appearance),
        () => store.setAppearance(appearance),
      ]),
    ),
    ...Object.fromEntries(
      BACKDROPS.map((backdrop) => [backdropCommand(backdrop), () => store.setBackdrop(backdrop)]),
    ),

    settings: actions.showSettings,

    // help
    reportIssue: () => openLink(newIssueUrl()),
    releaseNotes: () => openLink(RELEASES_URL),
    showAbout: actions.showAbout,
    showReferenceImages: () => bridge()?.showReferences(),
    clearCachedData: () => {
      void clearCachedData().then(() => {
        store.setMessage("Cleared cached data");
      });
    },
  };
}

/**
 * Put a theme in the document, from Colors > Theme.
 *
 * Not under a dialog, as Undo is not: the Theme Editor shows the
 * document's colours, and would have them change behind it.
 */
export function chooseTheme(store: EditorStore, themeId: string): void {
  if (!dialogOpen()) store.setTheme(themeId);
}

export function useDesktopMenu(store: EditorStore, actions: MenuActions): void {
  useEffect(() => {
    const commands = commandMap(store, actions);
    return bridge()?.onMenu((command) => {
      if (command.startsWith(THEME_COMMAND))
        chooseTheme(store, command.slice(THEME_COMMAND.length));
      else commands[command]?.();
    });
  }, [store, actions]);

  // A menu command chosen by its keys, which the menu took before the page
  // could see them: shown on the button with the same keys.
  useEffect(
    () =>
      bridge()?.onMenuAccelerator((accelerator) => {
        flashShortcut(chordOfAccelerator(accelerator));
      }),
    [],
  );
}
