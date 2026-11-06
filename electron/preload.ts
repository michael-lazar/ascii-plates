/**
 * The bridge between the renderer and the desktop.
 *
 * Deliberately narrow: four file operations, two event channels and one
 * report of document state. The renderer never sees Node, and the web
 * build simply finds no bridge and falls back to downloads and a file
 * input.
 */

import { contextBridge, ipcRenderer } from "electron";
import { CHANNELS } from "./channels";

function subscribe<T>(channel: string, handler: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T) => {
    handler(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.off(channel, listener);
  };
}

const bridge = {
  savePlate: (contents: string, suggestedName: string, currentPath: string | null) =>
    ipcRenderer.invoke(CHANNELS.savePlate, contents, suggestedName, currentPath) as Promise<
      string | null
    >,

  openPlate: () =>
    ipcRenderer.invoke(CHANNELS.openPlate) as Promise<{ path: string; contents: string } | null>,

  saveText: (contents: string, suggestedName: string) =>
    ipcRenderer.invoke(CHANNELS.saveText, contents, suggestedName) as Promise<string | null>,

  saveBinary: (data: Uint8Array, suggestedName: string) =>
    ipcRenderer.invoke(CHANNELS.saveBinary, data, suggestedName) as Promise<string | null>,

  /** Tell the window which document is open, for its title and proxy icon. */
  setDocumentState: (state: { fileName: string; filePath: string | null; dirty: boolean }) => {
    ipcRenderer.send(CHANNELS.documentState, state);
  },

  /** Native menu commands. Returns an unsubscribe function. */
  onMenu: (handler: (command: string) => void) => subscribe(CHANNELS.menu, handler),

  /** Files opened from Finder, the dock, or Open Recent. */
  onOpenFile: (handler: (file: { path: string; contents: string }) => void) =>
    subscribe(CHANNELS.openFile, handler),
};

/** The exact surface the renderer sees. Imported there as a type only. */
export type DesktopBridge = typeof bridge;

contextBridge.exposeInMainWorld("asciiPlates", bridge);
