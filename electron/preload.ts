/**
 * The bridge between the renderer and the desktop.
 *
 * Deliberately narrow: the file operations, the folder reference images
 * are kept in, two event channels, two reports of state -- the
 * document's, for the window, and the menu's -- two questions put to the
 * person in the native alert, one question about fonts that only the
 * browser engine can answer, and the two settings the host keeps itself.
 * The agent bridge adds its switch here and nothing else: the host asks
 * the page, and the page never asks the host.
 * What opens a window, and which window a file goes to, is the main
 * process's.
 * The renderer never sees Node, and the web build simply finds no bridge
 * and falls back to downloads and a file input.
 */

import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { CutSize } from "../src/core/formats";
import type { Grid } from "../src/core/grid";
import { CHANNELS, MAC_TITLE_BAR_HEIGHT, UNTITLED_ARG } from "./channels";
import type { MenuState } from "./menu";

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

  /**
   * Show the Open dialog. What is chosen arrives through `onOpenFile` in
   * whichever window it opens in, which may be this one or a new one.
   * With `replace` it is always this one: Open in Current Window.
   */
  openPlate: (replace = false) => ipcRenderer.invoke(CHANNELS.openPlate, replace) as Promise<void>,

  /**
   * Open a dropped file in this window, as Open in Current Window does.
   * False when the file has no path on disk to open it by.
   */
  openDropped: async (file: File) => {
    const filePath = webUtils.getPathForFile(file);
    if (!filePath) return false;
    await ipcRenderer.invoke(CHANNELS.openPath, filePath);
    return true;
  },

  /** Open a new, empty window. */
  newWindow: () => {
    ipcRenderer.send(CHANNELS.newWindow);
  },

  /** What this window's empty document is called: Untitled, Untitled 2 and on. */
  untitledName:
    process.argv.find((arg) => arg.startsWith(UNTITLED_ARG))?.slice(UNTITLED_ARG.length) ??
    "Untitled",

  saveText: (contents: string, suggestedName: string) =>
    ipcRenderer.invoke(CHANNELS.saveText, contents, suggestedName) as Promise<string | null>,

  saveBinary: (data: Uint8Array, suggestedName: string) =>
    ipcRenderer.invoke(CHANNELS.saveBinary, data, suggestedName) as Promise<string | null>,

  /**
   * Choose a theme file to import. Its contents are null when it is too
   * large to be a theme.
   */
  chooseTheme: () =>
    ipcRenderer.invoke(CHANNELS.chooseTheme) as Promise<{
      name: string;
      contents: string | null;
    } | null>,

  saveTheme: (contents: string, suggestedName: string) =>
    ipcRenderer.invoke(CHANNELS.saveTheme, contents, suggestedName) as Promise<string | null>,

  /** Tell the window which document is open, for its title and modified dot. */
  setDocumentState: (state: { fileName: string; filePath: string | null; dirty: boolean }) => {
    ipcRenderer.send(CHANNELS.documentState, state);
  },

  /** The height of the title bar the page is to draw; 0 where the system draws it. */
  titleBarHeight: process.platform === "darwin" ? MAC_TITLE_BAR_HEIGHT : 0,

  /** Whether the window is full screen, on load and as it changes. Returns an unsubscribe function. */
  onFullScreen: (handler: (on: boolean) => void) => subscribe(CHANNELS.fullScreen, handler),

  /** Native menu commands. Returns an unsubscribe function. */
  onMenu: (handler: (command: string) => void) => subscribe(CHANNELS.menu, handler),

  /** The keys behind a menu command chosen by them. Returns an unsubscribe function. */
  onMenuAccelerator: (handler: (accelerator: string) => void) =>
    subscribe(CHANNELS.menuAccelerator, handler),

  /** Tell the menu which of its switches are on, so it can say so. */
  setMenuState: (state: MenuState) => {
    ipcRenderer.send(CHANNELS.menuState, state);
  },

  /** Read a plate back from disk, for Revert to Saved. */
  readPlate: (filePath: string) =>
    ipcRenderer.invoke(CHANNELS.readPlate, filePath) as Promise<{
      path: string;
      contents: string;
    } | null>,

  /**
   * Ask whether to save the changes to the open document before something
   * replaces it, in the same alert closing the window shows.
   */
  askToSave: (fileName: string, hasFile: boolean) =>
    ipcRenderer.invoke(CHANNELS.askToSave, fileName, hasFile) as Promise<
      "save" | "discard" | "cancel"
    >,

  /** Ask before opening text cut down to fit a canvas. True to go ahead. */
  confirmCut: (fileName: string, size: CutSize) =>
    ipcRenderer.invoke(CHANNELS.confirmCut, fileName, size) as Promise<boolean>,

  /** Ask before Revert to Saved throws the changes away. True to go ahead. */
  confirmRevert: (fileName: string) =>
    ipcRenderer.invoke(CHANNELS.confirmRevert, fileName) as Promise<boolean>,

  /**
   * Keep a reference image in the app's folder. Resolves to the name the
   * plate carries it by from then on.
   */
  keepReference: (bytes: Uint8Array, type: string) =>
    ipcRenderer.invoke(CHANNELS.keepReference, bytes, type) as Promise<string>,

  /**
   * Pick a reference image in the system's Open dialog, shown by the host:
   * a file input clicked from a menu command is not a user gesture, and
   * the page is not allowed to open its own picker from one.
   */
  chooseReference: () =>
    ipcRenderer.invoke(CHANNELS.chooseReference) as Promise<{
      bytes: Uint8Array<ArrayBuffer>;
      type: string;
      name: string;
    } | null>,

  /** A kept reference image, by its name. Null when it is not on this computer. */
  readReference: (name: string) =>
    ipcRenderer.invoke(CHANNELS.readReference, name) as Promise<{
      bytes: Uint8Array<ArrayBuffer>;
      type: string;
    } | null>,

  /** Show the folder the reference images are kept in. */
  showReferences: () => {
    ipcRenderer.send(CHANNELS.showReferences);
  },

  /** Open the system's own place for adding and removing fonts. */
  openFontManager: () => {
    ipcRenderer.send(CHANNELS.openFontManager);
  },

  /**
   * The fonts Chromium drew the first element matching `selector` with,
   * most glyphs first. Empty when there is no such element or it cannot
   * be asked.
   */
  renderedFonts: (selector: string) =>
    ipcRenderer.invoke(CHANNELS.renderedFonts, selector) as Promise<string[]>,

  /**
   * Tell the other windows what this one copied, so a paste there keeps
   * its colours and attributes rather than falling back to plain text.
   */
  shareClipboard: (grid: Grid) => {
    ipcRenderer.send(CHANNELS.shareClipboard, grid);
  },

  /** What another window copied. Returns an unsubscribe function. */
  onClipboard: (handler: (grid: Grid) => void) => subscribe(CHANNELS.clipboard, handler),

  /**
   * Keep this window's unsaved changes on disk, in case of a crash. Sent
   * a moment after each change; the host deletes the copy itself once
   * the document reports nothing unsaved.
   */
  writeRecovery: (entry: { fileName: string; filePath: string | null; plate: string }) => {
    ipcRenderer.send(CHANNELS.writeRecovery, entry);
  },

  /** Say that the recovered changes handed over could not be read. */
  abandonRecovery: () => {
    ipcRenderer.send(CHANNELS.abandonRecovery);
  },

  /** Unsaved changes a crash left behind, for this window to show. */
  onRecover: (
    handler: (document: {
      fileName: string;
      filePath: string | null;
      contents: string;
      crashed: boolean;
    }) => void,
  ) => subscribe(CHANNELS.recover, handler),

  /** Whether the next launch reopens the documents open at quit. */
  reopenDocuments: () => ipcRenderer.invoke(CHANNELS.getReopenDocuments) as Promise<boolean>,
  setReopenDocuments: (on: boolean) => {
    ipcRenderer.send(CHANNELS.setReopenDocuments, on);
  },
  /** Whether the agent bridge is listening for the `plates` command. */
  agentBridge: () => ipcRenderer.invoke(CHANNELS.getAgentBridge) as Promise<boolean>,
  setAgentBridge: (on: boolean) => {
    ipcRenderer.send(CHANNELS.setAgentBridge, on);
  },
  /** Appearance, for the native menus and title bar and the window's first colour. */
  setAppearance: (setting: "system" | "light" | "dark") => {
    ipcRenderer.send(CHANNELS.setAppearance, setting);
  },
  /** Files opened from Finder, the dock, or Open Recent. */
  onOpenFile: (handler: (file: { path: string; contents: string; asked?: boolean }) => void) =>
    subscribe(CHANNELS.openFile, handler),
};

/** The exact surface the renderer sees. Imported there as a type only. */
export type DesktopBridge = typeof bridge;

contextBridge.exposeInMainWorld("asciiPlates", bridge);
