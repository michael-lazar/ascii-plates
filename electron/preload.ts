/**
 * The bridge between the renderer and the desktop.
 *
 * Deliberately narrow: four file operations and one menu channel. The
 * renderer never sees Node, and the web build simply finds no bridge and
 * falls back to downloads and a file input.
 */

import { contextBridge, ipcRenderer } from "electron";

const bridge = {
  savePlate: (contents: string, suggestedName: string, currentPath: string | null) =>
    ipcRenderer.invoke("plate:save", contents, suggestedName, currentPath) as Promise<
      string | null
    >,

  openPlate: () =>
    ipcRenderer.invoke("plate:open") as Promise<{ path: string; contents: string } | null>,

  saveText: (contents: string, suggestedName: string) =>
    ipcRenderer.invoke("plate:saveText", contents, suggestedName) as Promise<string | null>,

  saveBinary: (data: Uint8Array, suggestedName: string) =>
    ipcRenderer.invoke("plate:saveBinary", data, suggestedName) as Promise<string | null>,

  /** Subscribe to native menu commands. Returns an unsubscribe function. */
  onMenu: (handler: (command: string) => void) => {
    const listener = (_event: unknown, command: string) => {
      handler(command);
    };
    ipcRenderer.on("menu", listener);
    return () => {
      ipcRenderer.off("menu", listener);
    };
  },
};

contextBridge.exposeInMainWorld("asciiPlates", bridge);
