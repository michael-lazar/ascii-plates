/**
 * Desktop host integration.
 *
 * Under Electron the menu lives in the OS menu bar and sends commands
 * here, so both menus drive exactly the same actions. The host is also
 * told which document is open, which is what gives the window its title,
 * its proxy icon and its modified dot.
 */

import { useEffect } from "react";
import type { EditorStore } from "@/state/store";
import { focusInTextEntry, runFieldCommand } from "@/ui/dom";
import { openHostFile } from "@/ui/files";
import type { MenuActions } from "@/ui/MenuBar";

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
    exportTxt: () => actions.exportText("txt"),
    exportAns: () => actions.exportText("ans"),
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

    // plate
    cropSelection: () => {
      const { selection } = store.getState();
      if (selection) store.crop(selection.bounds);
    },
    cropBorder: () => store.cropToBorder(),
    applyCrop: actions.applyCrop,
    toggleBorder: () => store.setBorder({ enabled: !plate().border.enabled }),
    invertCanvas: () => store.invertDefaults(),

    // layer
    newLayer: () => store.addLayer(),
    duplicateLayer: () => store.duplicateLayer(plate().activeLayerId),
    deleteLayer: () => store.removeLayer(plate().activeLayerId),
    mergeDown: () => store.mergeLayerDown(plate().activeLayerId),

    // view
    zoomIn: () => store.zoomBy(1.25),
    zoomOut: () => store.zoomBy(1 / 1.25),
    zoomReset: () => store.setViewport({ ...store.getState().viewport, zoom: 1 }),
    zoomFit: () => store.requestFit(),
    toggleGrid: () => store.toggleGrid(),
    toggleGuides: () => store.toggleGuides(),
    toggleSplines: () => store.toggleSplines(),

    // help
    showShortcuts: actions.showShortcuts,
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
