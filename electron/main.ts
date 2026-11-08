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
  systemPreferences,
} from "electron";
import { CHANNELS } from "./channels";
import { type MenuNode, menuTemplate } from "./menu";
import { loadWindowState, trackWindowState } from "./windowState";

const isMac = process.platform === "darwin";
const devServerUrl = process.env.VITE_DEV_SERVER_URL;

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
  { name: "Text and ANSI", extensions: ["txt", "ans", "asc", "nfo", "diz"] },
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
    title: "Ascii Plates",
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
 * Ask before discarding unsaved work.
 *
 * Buttons are in the order macOS expects for this alert: Save is the
 * default, Cancel is what Escape picks.
 */
function onWindowClose(event: Electron.Event): void {
  if (forceClose || !documentState.dirty || !mainWindow) return;
  event.preventDefault();

  const choice = dialog.showMessageBoxSync(mainWindow, {
    type: "warning",
    buttons: ["Save…", "Cancel", "Don't Save"],
    defaultId: 0,
    cancelId: 1,
    message: `Do you want to save the changes you made to “${documentState.fileName}”?`,
    detail: "Your changes will be lost if you don't save them.",
  });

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

/**
 * Stop AppKit from adding a full-screen item of its own.
 *
 * Any menu titled View gets an "Enter Full Screen" inserted into it by the
 * system, next to the one the template already puts there -- two rows that
 * do the same thing, worded differently. Electron used to switch the
 * insertion off and stopped; this is the same switch, thrown by hand, and
 * it has to be thrown before the menu is built. Dropping our own item
 * instead would leave the wording, the position and the shortcut to the
 * system, and on a recent macOS it can land in the Window menu rather than
 * in View.
 */
function suppressSystemFullScreenItem(): void {
  if (!isMac) return;
  try {
    systemPreferences.setUserDefault("NSFullScreenMenuItemEverywhere", "boolean", false);
  } catch {
    // An Electron that still sets this itself, or one that has dropped the
    // API: either way the menu is built the same.
  }
}

function buildMenu(): void {
  const template = menuTemplate({
    appName: app.getName(),
    isMac,
    isDev: devServerUrl !== undefined,
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(toElectronMenu(template)));
}

function buildDockMenu(): void {
  if (!isMac) return;
  app.dock?.setMenu(
    Menu.buildFromTemplate([
      {
        label: "New Plate",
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
    await writeFile(target, contents, "utf8");
    app.addRecentDocument(target);
    return target;
  },
);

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
 * icon and the modified dot, the way a document-based app does.
 */
ipcMain.on(CHANNELS.documentState, (_event, state: DocumentState) => {
  documentState = state;
  if (!mainWindow) return;

  mainWindow.setTitle(state.fileName);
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
    app.setName("Ascii Plates");
    app.setAboutPanelOptions({
      applicationName: "Ascii Plates",
      applicationVersion: app.getVersion(),
      copyright: "An editor for unicode text art plates.",
    });

    suppressSystemFullScreenItem();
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
