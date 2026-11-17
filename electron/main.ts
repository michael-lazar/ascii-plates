/**
 * Electron main process.
 *
 * The renderer is the same build the browser gets. Everything the desktop
 * adds -- real file dialogs, a native menu, Finder integration, the
 * proxy icon and the unsaved-changes alert -- lives here and reaches the
 * renderer only through the narrow bridge in preload.ts.
 */

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  shell,
} from "electron";
import { CHANNELS } from "./channels";
import { DEFAULT_MENU_STATE, type MenuNode, type MenuState, menuTemplate } from "./menu";
import { loadWindowState, trackWindowState } from "./windowState";

const isMac = process.platform === "darwin";
const devServerUrl = process.env.VITE_DEV_SERVER_URL;

/** The same name the renderer's About shows. */
const APP_NAME = "『\u2009🎨\u2009Ascii Plates\u2009』";

/**
 * Run without putting a window on screen.
 *
 * Electron has no real headless mode, so the end-to-end suite would
 * otherwise open, raise and close a window for every test, taking over
 * the screen of whoever is running them. The window still exists and
 * still renders; it is simply never shown.
 */
const headless = process.env.ASCII_PLATES_HEADLESS === "1";

const PLATE_FILTER = { name: "Ascii Plate", extensions: ["plate"] };
const TEXT_FILTERS = [
  { name: "Text and ANSI Files", extensions: ["txt", "ans", "asc", "nfo", "diz"] },
  { name: "All Files", extensions: ["*"] },
];

/** What the renderer last told us about the open document. */
interface DocumentState {
  fileName: string;
  filePath: string | null;
  dirty: boolean;
}

let mainWindow: BrowserWindow | null = null;
let documentState: DocumentState = { fileName: "Untitled", filePath: null, dirty: false };

/** Set once the user has answered the unsaved-changes alert with Don't Save. */
let forceClose = false;
/** Set when the alert's Save button was chosen and the close is waiting on it. */
let closeAfterSave = false;

/** Files handed to us before a window existed to open them in. */
const queuedFiles: string[] = [];

// ---------------------------------------------------------------- window

function createWindow(): BrowserWindow {
  const state = loadWindowState();

  const window = new BrowserWindow({
    ...state.bounds,
    show: !headless,
    minWidth: 940,
    minHeight: 620,
    backgroundColor: "#c0c0c0",
    title: APP_NAME,
    // The canvas is sized in CSS pixels and drawn at the device ratio.
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  if (state.maximized && !headless) window.maximize();
  trackWindowState(window);

  if (devServerUrl) void window.loadURL(devServerUrl);
  else void window.loadFile(path.join(__dirname, "../dist/index.html"));

  // Nothing in this app opens a second window or navigates away.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (devServerUrl && url.startsWith(devServerUrl)) return;
    event.preventDefault();
  });

  window.on("close", onWindowClose);
  window.on("closed", () => {
    mainWindow = null;
  });

  window.webContents.once("did-finish-load", () => {
    flushQueuedFiles();
  });

  return window;
}

/**
 * The unsaved-changes alert, in macOS's own words.
 *
 * Buttons are in the order macOS expects for this alert: Save is the
 * default, Cancel is what Escape picks. Save carries an ellipsis only when
 * it will open the save dialog, which is when there is no file yet.
 */
function saveAlert(fileName: string, hasFile: boolean): Electron.MessageBoxOptions {
  return {
    type: "warning",
    buttons: [hasFile ? "Save" : "Save…", "Cancel", "Don't Save"],
    defaultId: 0,
    cancelId: 1,
    message: `Do you want to save the changes you made to “${fileName}”?`,
    detail: "Your changes will be lost if you don't save them.",
  };
}

/** The alert's answer, by the index of the button chosen. */
const SAVE_CHOICES = ["save", "cancel", "discard"] as const;

/** Ask before discarding unsaved work. */
function onWindowClose(event: Electron.Event): void {
  if (forceClose || !documentState.dirty || !mainWindow) return;
  event.preventDefault();

  const choice = dialog.showMessageBoxSync(
    mainWindow,
    saveAlert(documentState.fileName, documentState.filePath !== null),
  );

  if (choice === 1) return; // Cancel: stay open.
  if (choice === 2) {
    forceClose = true;
    mainWindow.close();
    return;
  }
  // Save: let the renderer write the file, then close once it reports clean.
  closeAfterSave = true;
  send("save");
}

function focusWindow(): BrowserWindow {
  if (!mainWindow) mainWindow = createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  return mainWindow;
}

/** Ask the renderer to run one of its own commands. */
function send(command: string): void {
  mainWindow?.webContents.send(CHANNELS.menu, command);
}

// ------------------------------------------------------------ open files

/** Hand a path to the renderer, reading it here where Node is available. */
async function openPath(filePath: string): Promise<void> {
  const window = focusWindow();
  try {
    const contents = await readFile(filePath, "utf8");
    window.webContents.send(CHANNELS.openFile, { path: filePath, contents });
    app.addRecentDocument(filePath);
  } catch (error) {
    dialog.showMessageBox(window, {
      type: "error",
      message: `Could not open “${path.basename(filePath)}”`,
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

function queueOrOpen(filePath: string): void {
  if (mainWindow?.webContents && !mainWindow.webContents.isLoading()) {
    void openPath(filePath);
  } else {
    queuedFiles.push(filePath);
  }
}

function flushQueuedFiles(): void {
  const files = queuedFiles.splice(0, queuedFiles.length);
  for (const file of files) void openPath(file);
}

/** Pick out a plate path from a command line, for Windows and Linux. */
function fileFromArgv(argv: readonly string[]): string | null {
  const candidate = argv
    .slice(1)
    .find((arg) => !arg.startsWith("-") && /\.(plate|txt|ans|asc|nfo|diz)$/i.test(arg));
  return candidate ?? null;
}

// ------------------------------------------------------------------ menu

/** Turn the template's commands into clicks and install the menu. */
function toElectronMenu(nodes: readonly MenuNode[]): MenuItemConstructorOptions[] {
  return nodes.map((node) => {
    const item: MenuItemConstructorOptions = {};
    if (node.label !== undefined) item.label = node.label;
    if (node.type !== undefined) item.type = node.type;
    if (node.checked !== undefined) item.checked = node.checked;
    if (node.enabled !== undefined) item.enabled = node.enabled;
    if (node.accelerator !== undefined) item.accelerator = node.accelerator;
    if (node.submenu) item.submenu = toElectronMenu(node.submenu);

    if (node.role === "emoji") {
      // Not an Electron role; the system panel is opened explicitly.
      item.click = () => app.showEmojiPanel();
    } else if (node.role !== undefined) {
      // The template keeps roles as plain strings so it stays testable
      // without Electron; they are its own role names.
      item.role = node.role as NonNullable<MenuItemConstructorOptions["role"]>;
    }
    if (node.command !== undefined) {
      const command = node.command;
      item.click = () => send(command);
    }
    return item;
  });
}

/** What the menu's switches show. The renderer sends a new one on change. */
let menuState: MenuState = DEFAULT_MENU_STATE;

function buildMenu(): void {
  const template = menuTemplate({
    appName: app.getName(),
    isMac,
    isDev: devServerUrl !== undefined,
    state: menuState,
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(toElectronMenu(template)));
}

// The menu is a picture taken when it is built, so it is built again
// whenever the renderer says one of its switches has changed.
ipcMain.on(CHANNELS.menuState, (_event, state: MenuState) => {
  menuState = state;
  buildMenu();
});

/**
 * Chromium's debugging protocol, attached once per page.
 *
 * It is the one place that says which font actually drew some text --
 * the "Rendered Fonts" DevTools shows -- and no web API does. Attaching
 * is asynchronous and must happen once, so the attachment is kept as a
 * promise the next question waits on.
 */
const protocols = new WeakMap<Electron.WebContents, Promise<Electron.Debugger>>();

function protocolFor(contents: Electron.WebContents): Promise<Electron.Debugger> {
  let ready = protocols.get(contents);
  if (!ready) {
    ready = (async () => {
      const debug = contents.debugger;
      if (!debug.isAttached()) debug.attach("1.3");
      await debug.sendCommand("DOM.enable");
      await debug.sendCommand("CSS.enable");
      return debug;
    })();
    // A failed attachment is not remembered, so the next question tries again.
    ready.catch(() => protocols.delete(contents));
    protocols.set(contents, ready);
  }
  return ready;
}

interface PlatformFont {
  familyName: string;
  glyphCount: number;
}

/**
 * The last question asked of each page, which the next one waits behind.
 *
 * One at a time: every question starts with DOM.getDocument, which throws
 * away the node ids handed out before it, so a second question asked
 * while the first is under way leaves the first holding a dead node and
 * coming back empty. At launch the default font's probe and the
 * character panel's ask together, and the probe lost.
 */
const fontQueues = new WeakMap<Electron.WebContents, Promise<unknown>>();

ipcMain.handle(CHANNELS.renderedFonts, (event, selector: string) => {
  const before = fontQueues.get(event.sender) ?? Promise.resolve();
  const answer = before.then(() => renderedFonts(event.sender, selector));
  fontQueues.set(event.sender, answer);
  return answer;
});

/** The fonts Chromium drew the element with, most glyphs first; [] on any failure. */
async function renderedFonts(contents: Electron.WebContents, selector: string): Promise<string[]> {
  try {
    const debug = await protocolFor(contents);
    const { root } = await debug.sendCommand("DOM.getDocument", { depth: 0 });
    const { nodeId } = await debug.sendCommand("DOM.querySelector", {
      nodeId: root.nodeId,
      selector,
    });
    if (!nodeId) return [];
    const { fonts } = (await debug.sendCommand("CSS.getPlatformFontsForNode", { nodeId })) as {
      fonts: PlatformFont[];
    };
    return [...fonts].sort((a, b) => b.glyphCount - a.glyphCount).map((f) => f.familyName);
  } catch {
    return [];
  }
}

/** Read a plate back from disk, for Revert to Saved. Null when it cannot. */
ipcMain.handle(CHANNELS.readPlate, async (_event, filePath: string) => {
  try {
    return { path: filePath, contents: await readFile(filePath, "utf8") };
  } catch {
    return null;
  }
});

function buildDockMenu(): void {
  if (!isMac) return;
  app.dock?.setMenu(
    Menu.buildFromTemplate([
      {
        label: "New Document",
        click: () => {
          focusWindow();
          send("new");
        },
      },
    ]),
  );
}

// -------------------------------------------------------------------- ipc

/** Sheet-style dialogs, attached to the window when there is one. */
function saveDialog(options: Electron.SaveDialogOptions) {
  return mainWindow ? dialog.showSaveDialog(mainWindow, options) : dialog.showSaveDialog(options);
}

function openDialog(options: Electron.OpenDialogOptions) {
  return mainWindow ? dialog.showOpenDialog(mainWindow, options) : dialog.showOpenDialog(options);
}

ipcMain.handle(
  CHANNELS.savePlate,
  async (_event, contents: string, suggestedName: string, currentPath: string | null) => {
    let target = currentPath;
    if (!target) {
      const result = await saveDialog({
        defaultPath: suggestedName,
        filters: [PLATE_FILTER],
      });
      if (result.canceled || !result.filePath) {
        // The save was abandoned, so a close waiting on it is abandoned too.
        closeAfterSave = false;
        return null;
      }
      target = result.filePath;
    }
    try {
      await writeFile(target, contents, "utf8");
    } catch (error) {
      // The close waiting on this save is abandoned with it. Left set, it
      // would close the window on the next save that did work.
      closeAfterSave = false;
      throw error;
    }
    app.addRecentDocument(target);
    return target;
  },
);

/**
 * The unsaved-changes alert, asked before something replaces the document
 * rather than before the window closes. The renderer does the saving.
 */
ipcMain.handle(CHANNELS.askToSave, async (event, fileName: string, hasFile: boolean) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  const options = saveAlert(fileName, hasFile);
  const { response } = window
    ? await dialog.showMessageBox(window, options)
    : await dialog.showMessageBox(options);
  return SAVE_CHOICES[response] ?? "cancel";
});

/** Revert to Saved, confirmed in macOS's words for it. */
ipcMain.handle(CHANNELS.confirmRevert, async (event, fileName: string) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  const options: Electron.MessageBoxOptions = {
    type: "warning",
    buttons: ["Revert", "Cancel"],
    defaultId: 0,
    cancelId: 1,
    message: `Do you want to revert to the most recently saved version of “${fileName}”?`,
    detail: "Your current changes will be lost.",
  };
  const { response } = window
    ? await dialog.showMessageBox(window, options)
    : await dialog.showMessageBox(options);
  return response === 0;
});

ipcMain.handle(CHANNELS.openPlate, async () => {
  const result = await openDialog({
    properties: ["openFile"],
    filters: [PLATE_FILTER, ...TEXT_FILTERS],
  });
  const target = result.filePaths[0];
  if (result.canceled || !target) return null;
  app.addRecentDocument(target);
  return { path: target, contents: await readFile(target, "utf8") };
});

ipcMain.handle(CHANNELS.saveText, async (_event, contents: string, suggestedName: string) => {
  const result = await saveDialog({
    defaultPath: suggestedName,
    filters: TEXT_FILTERS,
  });
  if (result.canceled || !result.filePath) return null;
  await writeFile(result.filePath, contents, "utf8");
  return result.filePath;
});

ipcMain.handle(CHANNELS.saveBinary, async (_event, data: Uint8Array, suggestedName: string) => {
  const result = await saveDialog({
    defaultPath: suggestedName,
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (result.canceled || !result.filePath) return null;
  await writeFile(result.filePath, Buffer.from(data));
  return result.filePath;
});

/**
 * The renderer reports the open document so the window can carry a proxy
 * icon and the modified dot, the way a document-based app does. The title
 * carries an asterisk too, since the dot is easy to miss and is
 * macOS's alone.
 */
ipcMain.on(CHANNELS.documentState, (_event, state: DocumentState) => {
  documentState = state;
  if (!mainWindow) return;

  mainWindow.setTitle(`${state.fileName}${state.dirty ? "*" : ""}`);
  mainWindow.setDocumentEdited(state.dirty);
  mainWindow.setRepresentedFilename(state.filePath ?? "");

  if (closeAfterSave && !state.dirty) {
    closeAfterSave = false;
    forceClose = true;
    mainWindow.close();
  }
});

// ------------------------------------------------------------- lifecycle

// A second launch should reach the running app rather than start another.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    focusWindow();
    const file = fileFromArgv(argv);
    if (file) queueOrOpen(file);
  });

  // Finder double-click and drops on the dock icon arrive here, sometimes
  // before the app is ready, so they are queued until a window can take them.
  app.on("open-file", (event, filePath) => {
    event.preventDefault();
    queueOrOpen(filePath);
  });

  void app.whenReady().then(() => {
    // Keep the dock icon out of the way too, so a test run does not steal
    // focus from whatever the person running it was actually doing.
    if (headless) app.dock?.hide();
    app.setName(APP_NAME);
    app.setAboutPanelOptions({
      applicationName: APP_NAME,
      applicationVersion: app.getVersion(),
      copyright: "An ASCII art editor.",
    });

    buildMenu();
    buildDockMenu();
    mainWindow = createWindow();

    const file = fileFromArgv(process.argv);
    if (file) queueOrOpen(file);

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (!isMac) app.quit();
  });
}
