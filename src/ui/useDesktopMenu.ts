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
import type { EditorStore } from "@/state/store";
import { type StyleId, styleDef } from "@/state/types";
import { focusInTextEntry, runFieldCommand } from "@/ui/dom";
import { openHostFile } from "@/ui/files";
import type { MenuActions } from "@/ui/MenuBar";
import type { MenuState } from "../../electron/menu";

/** True when the desktop bridge is present. */
export function isDesktop(): boolean {
  return typeof window !== "undefined" && window.asciiPlates !== undefined;
}

function bridge() {
  return typeof window === "undefined" ? undefined : window.asciiPlates;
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
  const { prefs, plate, filePath, dirty, brush } = store.getState();
  const styled = (id: StyleId) => (brush.style & styleDef(id).bit) !== 0;
  return {
    showGrid: prefs.showGrid,
    showGuides: prefs.showGuides,
    showSplines: prefs.showSplines,
    showReference: prefs.showReference,
    showPreview: prefs.showPreview,
    showRulers: prefs.showRulers,
    backgroundVisible: plate.backgroundVisible,
    pasteMode: prefs.pasteMode,
    bold: styled("bold"),
    italic: styled("italic"),
    underline: styled("underline"),
    strike: styled("strike"),
    canRevert: filePath !== null && dirty,
    undoLabel: store.undoLabel,
    redoLabel: store.redoLabel,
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
    return store.subscribe(push);
  }, [store]);
}

/** Open files handed over by Finder, the dock, or Open Recent. */
export function useHostFileOpen(store: EditorStore): void {
  useEffect(() => {
    return bridge()?.onOpenFile((file) => {
      openHostFile(store, file);
    });
  }, [store]);
}

export interface DesktopCommands extends MenuActions {
  showShortcuts: () => void;
}

/**
 * What each native menu command does.
 *
 * A plain map rather than a switch, so a test can check it covers every
 * command the menu is capable of sending.
 */
export function commandMap(
  store: EditorStore,
  actions: DesktopCommands,
): Record<string, () => void> {
  const plate = () => store.getState().plate;

  return {
    // file
    new: actions.newDocument,
    open: actions.open,
    save: actions.save,
    saveAs: actions.saveAs,
    revert: actions.revert,
    exportTxt: () => actions.exportText("txt"),
    exportAns: () => actions.exportText("ans"),
    exportAns24: () => actions.exportText("ans24"),
    exportPng1: () => actions.exportPng(1),
    exportPng2: () => actions.exportPng(2),
    exportPng3: () => actions.exportPng(3),
    exportPng4: () => actions.exportPng(4),

    // edit
    undo: () => {
      if (!runFieldCommand("undo")) store.undo();
    },
    redo: () => {
      if (!runFieldCommand("redo")) store.redo();
    },
    delete: () => {
      if (focusInTextEntry()) return;
      if (store.getState().selection) store.deleteSelection();
      else store.deleteAtCursor();
    },
    selectAll: () => {
      if (!runFieldCommand("selectAll")) store.selectAll();
    },
    deselect: () => store.clearSelection(),
    pasteTransparent: () => store.setPasteMode("transparent"),
    pasteOver: () => store.setPasteMode("over"),
    pasteUnder: () => store.setPasteMode("under"),

    // format
    toggleBold: () => store.toggleStyle(styleDef("bold")),
    toggleItalic: () => store.toggleStyle(styleDef("italic")),
    toggleUnderline: () => store.toggleStyle(styleDef("underline")),
    toggleStrike: () => store.toggleStyle(styleDef("strike")),

    // document
    canvasSize: actions.showCanvasSize,
    cropSelection: () => {
      const { selection } = store.getState();
      if (selection) store.crop(selection.bounds);
    },
    cropBorder: () => store.cropToBorder(),
    eraseMargin: () => store.clearMargin(),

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
    maskFromSelection: () => store.maskFromSelection(plate().activeLayerId),
    maskToSelection: () => store.selectLayerMask(plate().activeLayerId),
    invertMask: () => store.invertLayerMask(plate().activeLayerId),
    clearMask: () => store.clearLayerMask(plate().activeLayerId),
    toggleBackground: () => store.setBackgroundVisible(!plate().backgroundVisible),

    // view
    zoomIn: () => store.zoomBy(1.25),
    zoomOut: () => store.zoomBy(1 / 1.25),
    zoomReset: () => store.setViewport({ ...store.getState().viewport, zoom: 1 }),
    zoomFit: () => store.requestFit(),
    toggleGrid: () => store.toggleGrid(),
    toggleGuides: () => store.toggleGuides(),
    toggleSplines: () => store.toggleSplines(),
    toggleReference: () => store.toggleReference(),
    togglePreview: () => store.togglePreview(),
    toggleRulers: () => store.toggleRulers(),

    // help
    showShortcuts: actions.showShortcuts,
    showAbout: actions.showAbout,
  };
}

export function useDesktopMenu(store: EditorStore, actions: DesktopCommands): void {
  useEffect(() => {
    const commands = commandMap(store, actions);
    return bridge()?.onMenu((command) => {
      commands[command]?.();
    });
  }, [store, actions]);
}
