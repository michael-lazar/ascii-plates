/**
 * Native menu commands.
 *
 * Under Electron the menu lives in the OS menu bar and sends commands here,
 * so both menus drive exactly the same actions.
 */

import { useEffect } from "react";
import type { EditorStore } from "@/state/store";
import type { MenuActions } from "@/ui/MenuBar";

/** True when the desktop bridge is present. */
export function isDesktop(): boolean {
  return typeof window !== "undefined" && window.asciiPlates !== undefined;
}

export function useDesktopMenu(store: EditorStore, actions: MenuActions): void {
  useEffect(() => {
    const bridge = typeof window === "undefined" ? undefined : window.asciiPlates;
    if (!bridge) return;

    return bridge.onMenu((command) => {
      switch (command) {
        case "new":
          actions.newDocument();
          return;
        case "open":
          actions.open();
          return;
        case "save":
          actions.save();
          return;
        case "saveAs":
          actions.saveAs();
          return;
        case "exportTxt":
          actions.exportText("txt");
          return;
        case "exportAns":
          actions.exportText("ans");
          return;
        case "exportPng":
          actions.exportPng(2);
          return;
        case "undo":
          store.undo();
          return;
        case "redo":
          store.redo();
          return;
        case "selectAll":
          store.selectAll();
          return;
        case "deselect":
          store.clearSelection();
          return;
        case "zoomIn":
        case "zoomOut":
        case "zoomReset": {
          const { viewport } = store.getState();
          const zoom =
            command === "zoomReset"
              ? 1
              : command === "zoomIn"
                ? viewport.zoom * 1.25
                : viewport.zoom / 1.25;
          store.setViewport({ ...viewport, zoom });
          return;
        }
        case "toggleGrid":
          store.toggleGrid();
          return;
        case "toggleGuides":
          store.toggleGuides();
          return;
        default:
          return;
      }
    });
  }, [store, actions]);
}
