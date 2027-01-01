/**
 * Electron main process.
 *
 * The renderer is the same build the browser gets. Everything the desktop
 * adds -- real file dialogs, a native menu, Finder integration, the
 * proxy icon and the unsaved-changes alert -- lives here and reaches the
 * renderer only through the narrow bridge in preload.ts.
 *
 * Each document has a window of its own. Every window is its own renderer
 * with its own store, so what a document is lives there; what lives here
 * is which window is which, and the questions that belong to a window
 * rather than a page: closing it, quitting, and where a file opens.
 */

import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import {
  app,
  type BaseWindow,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  nativeTheme,
  shell,
  systemPreferences,
} from "electron";
import {
  CUT_DETAIL,
  type CutSize,
  cutQuestion,
  DOCUMENT_EXTENSION,
  IMAGE_EXTENSIONS,
  isImagePath,
  opensAsDocument,
  TEXT_EXTENSIONS,
  withoutBom,
} from "../src/core/formats";
import { type AgentServer, startAgentServer } from "./agentServer";
import { type AgentEnvelope, type AgentTarget, agentSocketPath, ENABLE_ENV } from "./agentSocket";
import { writeFileAtomic } from "./atomicWrite";
import { CHANNELS, MAC_TITLE_BAR_HEIGHT, UNTITLED_ARG } from "./channels";
import { DEFAULT_MENU_STATE, type MenuNode, type MenuState, menuTemplate } from "./menu";
import {
  leftoverRecoveries,
  type Recovered,
  RecoveryCopies,
  type RecoveryEntry,
  readRecovery,
  recoveryFolder,
} from "./recovery";
import { keepReference, readReference, referencesFolder, typeForName } from "./references";
import { type AppearanceSetting, asAppearanceSetting, readSession, writeSession } from "./session";
import { loadWindowState, trackWindowState } from "./windowState";

const isMac = process.platform === "darwin";
const devServerUrl = process.env.VITE_DEV_SERVER_URL;

/**
 * A file the page will read as text: a document, a text file or a theme.
 * Every such read goes through here, so none keeps a byte order mark.
 */
async function readTextFile(filePath: string): Promise<string> {
  return withoutBom(await readFile(filePath, "utf8"));
}

/** The plain name, which macOS shows in the menu bar and the Dock. The same as src/ui/brand.ts. */
const APP_NAME_PLAIN = "Ascii Plates";

/**
 * Run without putting a window on screen.
 *
 * Electron has no real headless mode, so the end-to-end suite would
 * otherwise open, raise and close a window for every test, taking over
 * the screen of whoever is running them. The window still exists and
 * still renders; it is simply never shown.
 */
const headless = process.env.ASCII_PLATES_HEADLESS === "1";

/**
 * The data folder, by a name that does not change with the product name.
 *
 * Electron would otherwise name it after the app, so renaming the app
 * would leave every setting behind. Set before anything reads it. Not
 * when a folder is given on the command line, which is how each
 * end-to-end run gets a throwaway one: pinned over that, a test run would
 * write into the real one.
 */
if (!app.commandLine.hasSwitch("user-data-dir")) {
  app.setPath("userData", path.join(app.getPath("appData"), "ascii-plates"));
}

/** Every window's recovery copy: written as it changes, deleted once nothing is unsaved. */
const copies = new RecoveryCopies(recoveryFolder(app.getPath("userData")));

const PLATE_FILTER = { name: "Ascii Plates Documents", extensions: [DOCUMENT_EXTENSION] };
const TEXT_FILTERS = [{ name: "Text and ANSI Files", extensions: [...TEXT_EXTENSIONS] }];
/** The file type a theme is imported from and exported to. */
const THEME_FILTER = { name: "Color Scheme Files", extensions: ["json"] };
/** The Open dialog's last filter: anything, read as text. See `openDocument`. */
const ALL_FILES_FILTER = { name: "All Files", extensions: ["*"] };

/** How far each new window sits down and right of the one before it. */
const CASCADE = 22;

/** What a renderer last told us about its document. */
interface DocumentState {
  fileName: string;
  filePath: string | null;
  dirty: boolean;
}

/** A file read from disk, on its way to a window. */
interface OpenedFile {
  path: string;
  contents: string;
  /**
   * Set when the page has already asked about its unsaved changes, as
   * Open in Current Window does before its dialog, so it does not ask again.
   */
  asked?: boolean;
}

/** Unsaved changes brought back from a recovery copy, on their way to a window. */
interface RecoveredDocument {
  fileName: string;
  filePath: string | null;
  /** The plate, as a save would write it. */
  contents: string;
  /** True when it is this window's own page that crashed, rather than the app. */
  crashed: boolean;
}

/**
 * How soon after one crash a second one counts as the page crashing over
 * and over, when reloading it again would only loop.
 */
const CRASH_LOOP_MS = 10_000;

/** One window, and what the main process has to know about it. */
interface DocumentWindow {
  window: BrowserWindow;
  /**
   * The document as the renderer last reported it. Until it has, what it
   * was opened with: its Untitled name, or the file handed to it.
   */
  document: DocumentState;
  /**
   * True while the window holds the empty document it opened with: never
   * edited, saved or given a file. Open puts a file in a window like this
   * rather than leaving it empty beside a new one.
   */
  blank: boolean;
  /** A file to hand over once the page has loaded. */
  pending: OpenedFile | null;
  /** The menu's switches as this window has them. */
  menuState: MenuState;
  /** Set once the unsaved-changes alert has been answered Don't Save. */
  forceClose: boolean;
  /** Set when the alert's Save was chosen and the close is waiting on it. */
  closeAfterSave: boolean;
  /** The name of this window's recovery copy. A restored window keeps its copy's. */
  recoveryId: string;
  /** Unsaved changes to hand over once the page has loaded. */
  recovering: RecoveredDocument | null;
  /**
   * Set for a window opened from a recovery copy, until its page has the
   * changes. The copy is the only place they are until then, so an early
   * report of a clean document from the page must not delete it.
   */
  keepCopyUntilDirty: boolean;
  /** When this window's page last crashed, to tell one crash from a loop. */
  lastCrash: number;
}

/** Every open window, by its page's id, which is what IPC arrives with. */
const windows = new Map<number, DocumentWindow>();

/**
 * The window last in front. Commands and Open go to it.
 *
 * Kept rather than asked for: `BrowserWindow.getFocusedWindow()` is null
 * whenever the app is not frontmost -- a Finder double-click, a drop on
 * the Dock icon -- and always under the headless test run.
 */
let current: DocumentWindow | null = null;

/**
 * Set while a quit is under way. A window's unsaved-changes alert stops
 * the quit Electron started, so once that window has closed, the quit is
 * started again for the rest; Cancel anywhere ends it.
 */
let quitting = false;

/**
 * The files of the windows this quit has closed so far, for the next
 * launch to reopen. Emptied when a quit is cancelled, since the windows
 * it closed before then are closed for good.
 */
let closingDocuments: string[] = [];

/** Reopen documents from last session, as Settings has it. Read at launch. */
let reopenDocuments = true;
/** Appearance, as the page last said; read from the session at launch. */
let appearance: AppearanceSetting = "system";

/**
 * The window's colour before its page draws: the chrome's frame in either
 * appearance (`--chrome` in light, `--surface-frame` in dark), so a new
 * window does not flash the other one.
 */
function windowBackground(): string {
  return nativeTheme.shouldUseDarkColors ? "#171c23" : "#d4d4d4";
}

/**
 * Put the native menus, title bars and context menus in the appearance.
 * It also sets what the pages' prefers-color-scheme reports, which is
 * what a page set to the system's appearance follows.
 */
function applyAppearance(setting: AppearanceSetting): void {
  appearance = setting;
  nativeTheme.themeSource = setting;
  for (const window of BrowserWindow.getAllWindows()) {
    window.setBackgroundColor(windowBackground());
  }
}

/** A quit stopped by Cancel, in an alert or a save dialog. */
function stopQuitting(): void {
  quitting = false;
  closingDocuments = [];
}

/**
 * The last thing copied in any window, as the window's own clipboard holds
 * it: cells with their colours and attributes. The system clipboard only has
 * the text, so this is what lets a copy in one window paste whole in
 * another. Given to each new window as it loads.
 */
let sharedClipboard: unknown = null;

/** Files handed to us before the app was ready to open windows. */
const queuedFiles: string[] = [];
let ready = false;

// ---------------------------------------------------------------- window

/** The record for a page, if it is one of ours. */
function recordFor(contents: Electron.WebContents): DocumentWindow | null {
  return windows.get(contents.id) ?? null;
}

/** The record for whatever window a menu click came with. */
function recordForWindow(window: BaseWindow | undefined): DocumentWindow | null {
  if (!window) return current;
  for (const record of windows.values()) if (record.window === window) return record;
  return current;
}

/**
 * The name for a new Untitled document: Untitled, then Untitled 2, 3 and
 * on, taking the lowest one no open window is using, as macOS does. Two
 * windows that are both just "Untitled" cannot be told apart in the
 * Window menu.
 */
function untitledName(): string {
  const taken = new Set(
    [...windows.values()]
      .filter((r) => r.document.filePath === null)
      .map((r) => r.document.fileName),
  );
  if (!taken.has("Untitled")) return "Untitled";
  let n = 2;
  while (taken.has(`Untitled ${n}`)) n++;
  return `Untitled ${n}`;
}

/**
 * The smallest the page in a window can be. `.app` in styles.css is held
 * to 620 high, and to 744 wide for an iPad held upright; the desktop
 * window stops a little wider than that. On macOS the page also draws the
 * title bar, so it is taller by that.
 */
const MIN_PAGE = { width: 780, height: 620 + (isMac ? MAC_TITLE_BAR_HEIGHT : 0) } as const;

/** Where a new window goes: down and right of the current one, or where the last one was. */
function newBounds(): { bounds: Electron.Rectangle; maximized: boolean } {
  if (current && !current.window.isDestroyed()) {
    const from = current.window.getNormalBounds();
    return { bounds: { ...from, x: from.x + CASCADE, y: from.y + CASCADE }, maximized: false };
  }
  return loadWindowState();
}

/**
 * Open a window, empty, with a file in it, or with the unsaved changes a
 * crash left in a recovery copy.
 *
 * The file is read before the window is made, by the caller, so that a
 * file that cannot be read leaves no empty window behind it.
 */
function createDocumentWindow(
  file: OpenedFile | null = null,
  recovered: Recovered | null = null,
): DocumentWindow {
  const { bounds, maximized } = newBounds();
  const recoveredPath = recovered?.filePath ?? null;
  // A recovered Untitled document takes the next free name, as a new
  // window does: the one it had may be in use by now.
  const name = file
    ? path.basename(file.path)
    : recoveredPath
      ? path.basename(recoveredPath)
      : untitledName();
  const named = file !== null || recoveredPath !== null;

  const window = new BrowserWindow({
    ...bounds,
    show: !headless,
    minWidth: MIN_PAGE.width,
    minHeight: MIN_PAGE.height,
    backgroundColor: windowBackground(),
    title: name,
    // A native title bar on macOS cannot be given a colour. Hidden, it
    // leaves its buttons over the page, which draws the bar: the chrome's
    // colour in dark, the native look in light (src/ui/TitleBar.tsx). Hidden
    // in both, since it cannot be changed once the window is made.
    ...(isMac ? { titleBarStyle: "hidden" as const } : {}),
    // The canvas is sized in CSS pixels and drawn at the device ratio.
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      // The page names its empty document with this. A file brings its
      // own name, so it is only needed for an empty one.
      additionalArguments: [`${UNTITLED_ARG}${named ? "Untitled" : name}`],
    },
  });

  // The minimum above is the whole window's, title bar and all, so the page
  // was left short of the height its layout is held to and scrolled. The
  // frame is added to it here, rather than with `useContentSize`, because
  // the bounds saved and restored are the window's outer ones.
  const [outerWidth = 0, outerHeight = 0] = window.getSize();
  const [innerWidth = 0, innerHeight = 0] = window.getContentSize();
  window.setMinimumSize(
    MIN_PAGE.width + outerWidth - innerWidth,
    MIN_PAGE.height + outerHeight - innerHeight,
  );

  const record: DocumentWindow = {
    window,
    document: {
      fileName: name,
      filePath: file && isPlatePath(file.path) ? file.path : recoveredPath,
      dirty: recovered !== null,
    },
    blank: file === null && recovered === null,
    pending: file,
    menuState: DEFAULT_MENU_STATE,
    forceClose: false,
    closeAfterSave: false,
    recoveryId: recovered?.id ?? randomUUID(),
    recovering: recovered
      ? { fileName: name, filePath: recoveredPath, contents: recovered.plate, crashed: false }
      : null,
    keepCopyUntilDirty: recovered !== null,
    lastCrash: 0,
  };
  // Captured now: a destroyed window's page can no longer be asked its id.
  const id = window.webContents.id;
  windows.set(id, record);
  current = record;

  if (maximized && !headless) window.maximize();
  trackWindowState(window);

  if (devServerUrl) void window.loadURL(devServerUrl);
  else void window.loadFile(path.join(__dirname, "../dist/index.html"));

  // A page never opens a window of its own or navigates away. Links go
  // to the browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (devServerUrl && url.startsWith(devServerUrl)) return;
    event.preventDefault();
  });

  const sayFullScreen = () => {
    window.webContents.send(CHANNELS.fullScreen, window.isFullScreen());
  };
  window.on("enter-full-screen", sayFullScreen);
  window.on("leave-full-screen", sayFullScreen);

  window.on("focus", () => {
    current = record;
    buildMenu(record.menuState);
  });
  window.on("close", (event) => {
    onWindowClose(record, event);
  });
  window.on("closed", () => {
    // Reached only once any unsaved-changes alert is answered: the changes
    // are saved, or thrown away on purpose. A crash never gets here, and
    // that is what leaves a copy behind.
    copies.delete(record.recoveryId);
    // What the next launch reopens: every document a quit closes, and on
    // Windows and Linux the last window's, since closing it quits.
    const { filePath } = record.document;
    if (filePath && (quitting || (!isMac && windows.size === 1))) closingDocuments.push(filePath);
    windows.delete(id);
    if (current === record) current = [...windows.values()].at(-1) ?? null;
    buildMenu(current?.menuState ?? DEFAULT_MENU_STATE);
    // This window's alert stopped the quit. With it answered and the
    // window gone, the quit goes on to the next.
    if (quitting) app.quit();
  });

  // Every load, the first and any after a crash: the page starts empty.
  window.webContents.on("did-finish-load", () => {
    sayFullScreen();
    if (sharedClipboard !== null) window.webContents.send(CHANNELS.clipboard, sharedClipboard);
    if (record.pending) handOver(record, record.pending);
    else if (record.recovering) handOverRecovered(record, record.recovering);
  });

  window.webContents.on("render-process-gone", (_event, details) => {
    if (details.reason === "clean-exit") return;
    void recoverCrashedPage(record);
  });

  return record;
}

/** Hand a window's page the unsaved changes it is to show. */
function handOverRecovered(record: DocumentWindow, document: RecoveredDocument): void {
  record.recovering = null;
  record.window.webContents.send(CHANNELS.recover, document);
}

/**
 * A window whose page crashed while the app went on.
 *
 * The page is loaded again and handed its recovery copy, or failing that
 * its file, so the window comes back with what it had. A page that
 * crashes again straight away would only crash again, so the second time
 * the window is closed instead, and its copy is left for the next launch.
 */
async function recoverCrashedPage(record: DocumentWindow): Promise<void> {
  const { window } = record;
  if (window.isDestroyed()) return;
  const now = Date.now();
  const again = now - record.lastCrash < CRASH_LOOP_MS;
  record.lastCrash = now;

  if (again) {
    const { fileName } = record.document;
    // The copy now belongs to no window, so closing this one leaves it.
    record.recoveryId = randomUUID();
    record.keepCopyUntilDirty = false;
    show(record);
    await dialog.showMessageBox(window, {
      type: "warning",
      message: `“${fileName}” stopped responding again.`,
      detail: "Its unsaved changes are kept and will reopen the next time you start the app.",
    });
    record.forceClose = true;
    if (!window.isDestroyed()) window.close();
    return;
  }

  const copy = await readRecovery(recoveryFolder(app.getPath("userData")), record.recoveryId);
  const { filePath, fileName } = record.document;
  if (copy) {
    record.recovering = {
      fileName,
      filePath,
      contents: copy.plate,
      crashed: true,
    };
    record.keepCopyUntilDirty = true;
  } else if (filePath) {
    try {
      record.pending = { path: filePath, contents: await readTextFile(filePath) };
    } catch {
      // Gone from the disk: the window comes back empty.
    }
  }
  if (!window.isDestroyed()) window.webContents.reload();
}

/** Bring a window to the front. */
function show(record: DocumentWindow): void {
  if (record.window.isMinimized()) record.window.restore();
  if (!headless) record.window.show();
  record.window.focus();
  current = record;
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
function onWindowClose(record: DocumentWindow, event: Electron.Event): void {
  if (record.forceClose || !record.document.dirty) return;
  event.preventDefault();

  // In front, so it is plain which document the alert is about.
  show(record);
  const choice = dialog.showMessageBoxSync(
    record.window,
    saveAlert(record.document.fileName, record.document.filePath !== null),
  );

  if (choice === 1) {
    // Cancel: stay open, and stop a quit that was waiting on this.
    stopQuitting();
    return;
  }
  if (choice === 2) {
    record.forceClose = true;
    record.window.close();
    return;
  }
  // Save: let the renderer write the file, then close once it reports clean.
  record.closeAfterSave = true;
  send(record, "save");
}

/** The save a close was waiting on did not happen, so neither does the close. */
function abandonClose(record: DocumentWindow | null): void {
  if (record) record.closeAfterSave = false;
  stopQuitting();
}

/** Ask a window's renderer to run one of its own commands. */
function send(record: DocumentWindow | null, command: string): void {
  record?.window.webContents.send(CHANNELS.menu, command);
}

// ------------------------------------------------------------ open files

function isPlatePath(filePath: string): boolean {
  return filePath.toLowerCase().endsWith(".plate");
}

/** The window that already has this file open, if one does. */
function windowWithFile(filePath: string): DocumentWindow | null {
  for (const record of windows.values()) {
    if (record.document.filePath === filePath) return record;
  }
  return null;
}

/** Hand a file to a window's renderer and record that it holds it now. */
function handOver(record: DocumentWindow, file: OpenedFile): void {
  record.pending = null;
  record.blank = false;
  record.window.webContents.send(CHANNELS.openFile, file);
}

async function isFolder(filePath: string): Promise<boolean> {
  try {
    return (await stat(filePath)).isDirectory();
  } catch {
    // Gone, or unreadable: the read that follows says so.
    return false;
  }
}

/**
 * Put a file in a window in place of what it holds, and record that it
 * holds it now. Its page may still be loading, and takes it once it has.
 */
function putInto(record: DocumentWindow, file: OpenedFile): void {
  record.document = {
    fileName: path.basename(file.path),
    filePath: isPlatePath(file.path) ? file.path : null,
    dirty: false,
  };
  // What it held was let go of before this was read; nothing of it is kept.
  record.keepCopyUntilDirty = false;
  if (record.window.webContents.isLoading()) {
    record.pending = file;
    record.blank = false;
  } else {
    handOver(record, file);
  }
  show(record);
}

/**
 * Open a file the way a document-based app does.
 *
 * A file that is already open brings its window to the front. Otherwise
 * it goes into `into` -- the window Open was chosen in, or the current
 * one -- when that holds nothing but an empty, untouched document, and
 * into a new window when it holds anything else.
 *
 * With `replace` it goes into `into` whatever that holds: Open in This
 * Window, and a drop with Option held. The page has asked about its
 * unsaved changes by then. A file open in another window still brings
 * that one forward rather than being open twice; opened over itself, it
 * is read again.
 */
async function openDocument(
  filePath: string,
  into: DocumentWindow | null = current,
  { anyKind = false, replace = false }: { anyKind?: boolean; replace?: boolean } = {},
): Promise<void> {
  const open = windowWithFile(filePath);
  if (open && !(replace && open === into)) {
    show(open);
    return;
  }

  // Every way in comes through here -- Open, Finder, the Dock, Open
  // With, a drop, the command line -- so this is the one place that
  // turns away a kind of file Ascii Plates does not open, before it is
  // read. A file picked in Open, or reopened from last session, is the
  // exception: picked by hand, with All Files, it is read as text,
  // whatever it is called. Never an image, which becomes the reference
  // image rather than a document, and never a folder -- an .app is one,
  // and the Mac's Open dialog will offer it.
  const refuse = (detail: string) => {
    const options: Electron.MessageBoxOptions = {
      type: "error",
      message: `Could not open “${path.basename(filePath)}”`,
      detail,
    };
    if (into) void dialog.showMessageBox(into.window, options);
    else void dialog.showMessageBox(options);
  };
  if (isImagePath(filePath) || (!anyKind && !opensAsDocument(filePath))) {
    refuse("Ascii Plates does not open this kind of file.");
    return;
  }
  if (anyKind && (await isFolder(filePath))) {
    refuse("It is a folder.");
    return;
  }

  let file: OpenedFile;
  try {
    file = { path: filePath, contents: await readTextFile(filePath) };
  } catch (error) {
    const options: Electron.MessageBoxOptions = {
      type: "error",
      message: `Could not open “${path.basename(filePath)}”`,
      detail: error instanceof Error ? error.message : String(error),
    };
    if (into) void dialog.showMessageBox(into.window, options);
    else void dialog.showMessageBox(options);
    return;
  }
  app.addRecentDocument(filePath);

  if (replace && into && !into.window.isDestroyed()) {
    putInto(into, { ...file, asked: true });
    return;
  }
  // Read while it was blank, and checked again: a file may have gone into
  // it while this one was being read.
  if (into?.blank && !into.pending) {
    putInto(into, file);
    return;
  }
  createDocumentWindow(file);
}

/**
 * Show the Open dialog over a window, and open what is chosen. With
 * `replace`, one file, in that window in place of its document.
 */
async function chooseAndOpen(
  into: DocumentWindow | null,
  { replace = false }: { replace?: boolean } = {},
): Promise<void> {
  const options: Electron.OpenDialogOptions = {
    properties: replace ? ["openFile"] : ["openFile", "multiSelections"],
    filters: [PLATE_FILTER, ...TEXT_FILTERS, ALL_FILES_FILTER],
  };
  const result = into
    ? await dialog.showOpenDialog(into.window, options)
    : await dialog.showOpenDialog(options);
  if (result.canceled) return;
  // One at a time, so the first can take a blank window and the rest
  // find it taken.
  for (const filePath of result.filePaths) {
    await openDocument(filePath, into, { anyKind: true, replace });
  }
}

/** Open a file now, or once the app is ready to make windows. */
function queueOrOpen(filePath: string): void {
  if (ready) void openDocument(filePath);
  else queuedFiles.push(filePath);
}

/** Pick out a plate path from a command line, for Windows and Linux. */
function fileFromArgv(argv: readonly string[]): string | null {
  const candidate = argv.slice(1).find((arg) => !arg.startsWith("-") && opensAsDocument(arg));
  return candidate ?? null;
}

// ------------------------------------------------------------------ menu

/**
 * Run a menu command.
 *
 * New and Open belong to the app rather than to a page, since what they
 * make is a window. Everything else goes to the window it was chosen in.
 */
function runCommand(command: string, window: BaseWindow | undefined): void {
  const record = recordForWindow(window);
  if (command === "new") createDocumentWindow();
  else if (command === "open") void chooseAndOpen(record);
  else send(record, command);
}

/** Turn the template's commands into clicks and install the menu. */
function toElectronMenu(nodes: readonly MenuNode[]): MenuItemConstructorOptions[] {
  return nodes.map((node) => {
    const item: MenuItemConstructorOptions = {};
    if (node.label !== undefined) item.label = node.label;
    if (node.type !== undefined) item.type = node.type;
    if (node.checked !== undefined) item.checked = node.checked;
    if (node.enabled !== undefined) item.enabled = node.enabled;
    if (node.accelerator !== undefined) item.accelerator = node.accelerator;
    if (node.registerAccelerator !== undefined) item.registerAccelerator = node.registerAccelerator;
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
      const accelerator = node.accelerator;
      item.click = (_item, window, event) => {
        // Chosen by its keys, which the page never saw: say which, so a
        // button on the same keys can be shown pressed.
        if (event.triggeredByAccelerator && accelerator) {
          recordForWindow(window)?.window.webContents.send(CHANNELS.menuAccelerator, accelerator);
        }
        runCommand(command, window);
      };
    }
    return item;
  });
}

/**
 * Install the menu, picturing one window's switches.
 *
 * There is one menu for the whole app, so it shows the window in front,
 * and is built again whenever another comes to the front.
 */
function buildMenu(state: MenuState): void {
  const template = menuTemplate({
    appName: app.getName(),
    isMac,
    isDev: devServerUrl !== undefined,
    state,
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(toElectronMenu(template)));
}

// The menu is a picture taken when it is built, so it is built again
// whenever the window in front says one of its switches has changed. A
// window behind it keeps its picture for when it comes forward.
ipcMain.on(CHANNELS.menuState, (event, state: MenuState) => {
  const record = recordFor(event.sender);
  if (!record) return;
  record.menuState = state;
  if (record === current) buildMenu(state);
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
  let attached = protocols.get(contents);
  if (!attached) {
    attached = (async () => {
      const debug = contents.debugger;
      if (!debug.isAttached()) debug.attach("1.3");
      await debug.sendCommand("DOM.enable");
      await debug.sendCommand("CSS.enable");
      return debug;
    })();
    // A failed attachment is not remembered, so the next question tries again.
    attached.catch(() => protocols.delete(contents));
    protocols.set(contents, attached);
  }
  return attached;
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

/** Reopen documents from last session, for the General tab of Settings. */
ipcMain.handle(CHANNELS.getReopenDocuments, () => reopenDocuments);

ipcMain.on(CHANNELS.setReopenDocuments, (_event, on: unknown) => {
  reopenDocuments = on === true;
  writeSession(app.getPath("userData"), {
    reopen: reopenDocuments,
    documents: [],
    agent: agentBridge,
    appearance,
  });
});

/** Read a plate back from disk, for Revert to Saved. Null when it cannot. */
ipcMain.handle(CHANNELS.readPlate, async (_event, filePath: string) => {
  try {
    return { path: filePath, contents: await readTextFile(filePath) };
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
          createDocumentWindow();
        },
      },
    ]),
  );
}

// -------------------------------------------------------------------- ipc

/** Where the reference images are kept. */
function references(): string {
  return referencesFolder(app.getPath("userData"));
}

ipcMain.handle(CHANNELS.keepReference, (_event, bytes: Uint8Array, type: string) =>
  keepReference(references(), bytes, type),
);

ipcMain.handle(CHANNELS.chooseReference, async (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  const options: Electron.OpenDialogOptions = {
    properties: ["openFile"],
    filters: [{ name: "Images", extensions: [...IMAGE_EXTENSIONS] }],
  };
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options);
  const filePath = result.filePaths[0];
  if (result.canceled || !filePath) return null;
  const bytes = await readFile(filePath);
  return { bytes, type: typeForName(filePath.toLowerCase()), name: path.basename(filePath) };
});

ipcMain.handle(CHANNELS.readReference, async (_event, name: string) => {
  const bytes = await readReference(references(), name);
  return bytes ? { bytes, type: typeForName(name) } : null;
});

/** Show the folder in Finder, made first if no picture has been kept yet. */
ipcMain.on(CHANNELS.showReferences, () => {
  const folder = references();
  void mkdir(folder, { recursive: true }).then(() => shell.openPath(folder));
});

/**
 * Open the system's own place for adding and removing fonts: Font Book
 * on a Mac, the Fonts page of Settings on Windows, and elsewhere the
 * folder a person's own fonts are kept in, made first if it is not there.
 * The app installs nothing itself.
 */
ipcMain.on(CHANNELS.openFontManager, () => {
  if (process.platform === "darwin") {
    void shell.openPath("/System/Applications/Font Book.app");
  } else if (process.platform === "win32") {
    void shell.openExternal("ms-settings:fonts");
  } else {
    const folder = path.join(app.getPath("home"), ".local", "share", "fonts");
    void mkdir(folder, { recursive: true }).then(() => shell.openPath(folder));
  }
});

/** Sheet-style dialogs, attached to the window that asked. */
function saveDialog(contents: Electron.WebContents, options: Electron.SaveDialogOptions) {
  const window = BrowserWindow.fromWebContents(contents);
  return window ? dialog.showSaveDialog(window, options) : dialog.showSaveDialog(options);
}

function messageBox(contents: Electron.WebContents, options: Electron.MessageBoxOptions) {
  const window = BrowserWindow.fromWebContents(contents);
  return window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options);
}

/** A window's unsaved changes, kept on disk in case of a crash. */
ipcMain.on(CHANNELS.writeRecovery, (event, entry: RecoveryEntry) => {
  const record = recordFor(event.sender);
  if (record) copies.write(record.recoveryId, entry);
});

/**
 * A copy the page could not read. It is left on the disk for a later
 * version, and the window takes a fresh copy of its own.
 */
ipcMain.on(CHANNELS.abandonRecovery, (event) => {
  const record = recordFor(event.sender);
  if (!record) return;
  record.recoveryId = randomUUID();
  record.keepCopyUntilDirty = false;
});

/** A copy in one window, passed on to the rest. */
ipcMain.on(CHANNELS.shareClipboard, (event, grid: unknown) => {
  sharedClipboard = grid;
  for (const record of windows.values()) {
    if (record.window.webContents !== event.sender) {
      record.window.webContents.send(CHANNELS.clipboard, grid);
    }
  }
});

/** New, from the page: the keyboard shortcut, which reaches the page before the menu. */
ipcMain.on(CHANNELS.newWindow, () => {
  createDocumentWindow();
});

/**
 * Open, from the page. Wherever the file goes, it goes there from here.
 * With `replace`, Open in Current Window, which the page has asked about.
 */
ipcMain.handle(CHANNELS.openPlate, async (event, replace: unknown) => {
  await chooseAndOpen(recordFor(event.sender), { replace: replace === true });
});

/**
 * A file dropped on a page, by its path. It opens as though chosen in
 * Open in Current Window there, which the page has asked about.
 */
ipcMain.handle(CHANNELS.openPath, async (event, filePath: string) => {
  await openDocument(filePath, recordFor(event.sender), { replace: true });
});

ipcMain.handle(
  CHANNELS.savePlate,
  async (event, contents: string, suggestedName: string, currentPath: string | null) => {
    const record = recordFor(event.sender);
    let target = currentPath;
    if (!target) {
      const result = await saveDialog(event.sender, {
        defaultPath: suggestedName,
        filters: [PLATE_FILTER],
      });
      if (result.canceled || !result.filePath) {
        abandonClose(record);
        return null;
      }
      target = result.filePath;
    }
    try {
      await writeFileAtomic(target, contents);
    } catch (error) {
      // Left set, a close waiting on this save would close the window on
      // the next save that did work.
      abandonClose(record);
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
  const { response } = await messageBox(event.sender, saveAlert(fileName, hasFile));
  return SAVE_CHOICES[response] ?? "cancel";
});

/** Text bigger than a canvas, offered cut down to fit. */
ipcMain.handle(CHANNELS.confirmCut, async (event, fileName: string, size: CutSize) => {
  const { response } = await messageBox(event.sender, {
    type: "warning",
    buttons: ["Cut and Open", "Cancel"],
    defaultId: 0,
    cancelId: 1,
    message: cutQuestion(fileName, size),
    detail: CUT_DETAIL,
  });
  return response === 0;
});

/** Revert to Saved, confirmed in macOS's words for it. */
ipcMain.handle(CHANNELS.confirmRevert, async (event, fileName: string) => {
  const { response } = await messageBox(event.sender, {
    type: "warning",
    buttons: ["Revert", "Cancel"],
    defaultId: 0,
    cancelId: 1,
    message: `Do you want to revert to the most recently saved version of “${fileName}”?`,
    detail: "Your current changes will be lost.",
  });
  return response === 0;
});

ipcMain.handle(CHANNELS.saveText, async (event, contents: string, suggestedName: string) => {
  const result = await saveDialog(event.sender, {
    defaultPath: suggestedName,
    filters: TEXT_FILTERS,
  });
  if (result.canceled || !result.filePath) return null;
  await writeFileAtomic(result.filePath, contents);
  return result.filePath;
});

ipcMain.handle(CHANNELS.saveBinary, async (event, data: Uint8Array, suggestedName: string) => {
  const result = await saveDialog(event.sender, {
    defaultPath: suggestedName,
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (result.canceled || !result.filePath) return null;
  await writeFileAtomic(result.filePath, data);
  return result.filePath;
});

/** Larger than any theme file; anything bigger is not read. */
const MAX_THEME_FILE = 1024 * 1024;

ipcMain.handle(CHANNELS.chooseTheme, async (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  const options: Electron.OpenDialogOptions = {
    properties: ["openFile"],
    filters: [THEME_FILTER],
  };
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options);
  const filePath = result.filePaths[0];
  if (result.canceled || !filePath) return null;
  const name = path.basename(filePath);
  if ((await stat(filePath)).size > MAX_THEME_FILE) return { name, contents: null };
  return { name, contents: await readTextFile(filePath) };
});

ipcMain.handle(CHANNELS.saveTheme, async (event, contents: string, suggestedName: string) => {
  const result = await saveDialog(event.sender, {
    defaultPath: suggestedName,
    filters: [THEME_FILTER],
  });
  if (result.canceled || !result.filePath) return null;
  await writeFileAtomic(result.filePath, contents);
  return result.filePath;
});

/**
 * The renderer reports the open document so the window can carry its name
 * and the modified dot, the way a document-based app does. The title
 * carries an asterisk too, since the dot is easy to miss and is
 * macOS's alone.
 */
ipcMain.on(CHANNELS.documentState, (event, state: DocumentState) => {
  const record = recordFor(event.sender);
  if (!record) return;
  // A file on its way in is what the window holds, whatever the page
  // says while it is still loading.
  if (record.pending || record.recovering) return;
  record.document = state;
  // Nothing unsaved: the copy has nothing to keep.
  if (state.dirty) record.keepCopyUntilDirty = false;
  else if (!record.keepCopyUntilDirty) copies.delete(record.recoveryId);
  if (state.dirty || state.filePath !== null) record.blank = false;

  const { window } = record;
  window.setTitle(`${state.fileName}${state.dirty ? "*" : ""}`);
  window.setDocumentEdited(state.dirty);
  window.setRepresentedFilename(state.filePath ?? "");

  if (record.closeAfterSave && !state.dirty) {
    record.closeAfterSave = false;
    record.forceClose = true;
    window.close();
  }
});

// ----------------------------------------------------------- agent bridge

/**
 * The agent bridge: the `plates` command, and through it any program,
 * reading and changing the open documents. See docs/design/agent-bridge.md.
 *
 * What is here is which window a request is for, and the requests that
 * are about windows rather than a document. Everything else is handed to
 * the window's page, which answers it against its own store.
 */

/** Allow control from other programs, as Settings has it. Read at launch. */
let agentBridge = false;
let agentServer: AgentServer | null = null;

/** Whether the bridge should be listening: the setting, or a test run's say-so. */
function agentWanted(): boolean {
  return agentBridge || process.env[ENABLE_ENV] === "1";
}

/** Start or stop listening, to match the setting. */
function listenForAgent(): void {
  if (agentWanted() && !agentServer) {
    agentServer = startAgentServer(agentSocketPath(app.getPath("userData")), answerAgent);
  } else if (!agentWanted() && agentServer) {
    agentServer.close();
    agentServer = null;
  }
}

/** Appearance, sent by a page whenever its setting is applied. */
ipcMain.on(CHANNELS.setAppearance, (_event, setting: unknown) => {
  const next = asAppearanceSetting(setting);
  if (next === appearance && nativeTheme.themeSource === next) return;
  applyAppearance(next);
  writeSession(app.getPath("userData"), {
    reopen: reopenDocuments,
    documents: [],
    agent: agentBridge,
    appearance,
  });
});

ipcMain.handle(CHANNELS.getAgentBridge, () => agentWanted());

ipcMain.on(CHANNELS.setAgentBridge, (_event, on: unknown) => {
  agentBridge = on === true;
  writeSession(app.getPath("userData"), {
    reopen: reopenDocuments,
    documents: [],
    agent: agentBridge,
    appearance,
  });
  listenForAgent();
});

/** A request turned down, in the shape every reply has. */
function agentFailure(code: string, error: string): string {
  return JSON.stringify({ ok: false, code, error });
}

function agentSuccess(result: unknown): string {
  return JSON.stringify({ ok: true, result });
}

/** The open windows, as `plates windows` lists them. */
function agentWindows(): unknown[] {
  return [...windows.entries()].map(([id, record]) => ({
    id,
    fileName: record.document.fileName,
    filePath: record.document.filePath,
    dirty: record.document.dirty,
    front: record === current,
  }));
}

/** The window a request names, or the one last in front. An error to send back when there is none. */
function agentWindow(target: AgentTarget | undefined): DocumentWindow | string {
  if (target?.window !== undefined) {
    return windows.get(target.window) ?? `There is no window ${target.window}.`;
  }
  if (target?.file !== undefined) {
    const wanted = path.resolve(target.file);
    const byPath = [...windows.values()].filter((r) => r.document.filePath === wanted);
    if (byPath.length === 1) return byPath[0]!;
    const byName = [...windows.values()].filter((r) => r.document.fileName === target.file);
    if (byName.length === 1) return byName[0]!;
    return byName.length > 1
      ? `More than one open document is named "${target.file}". Name one by its window id.`
      : `"${target.file}" is not open in any window.`;
  }
  return current ?? "No document is open.";
}

/** Every command the menu can send, with the menu's own words for it. */
function agentCommands(record: DocumentWindow): { command: string; label: string }[] {
  const out: { command: string; label: string }[] = [];
  const walk = (nodes: readonly MenuNode[], trail: string) => {
    for (const node of nodes) {
      const label = node.label ? `${trail}${node.label}` : trail;
      if (node.command) out.push({ command: node.command, label });
      if (node.submenu) walk(node.submenu, `${label} ▸ `);
    }
  };
  walk(
    menuTemplate({
      appName: app.getName(),
      isMac,
      isDev: devServerUrl !== undefined,
      state: record.menuState,
    }),
    "",
  );
  return out;
}

const KEY_MODIFIERS: Record<string, "meta" | "control" | "alt" | "shift"> = {
  cmd: "meta",
  command: "meta",
  meta: "meta",
  ctrl: "control",
  control: "control",
  alt: "alt",
  option: "alt",
  shift: "shift",
  // The platform's own: Cmd on a Mac, Ctrl elsewhere.
  accel: isMac ? "meta" : "control",
  cmdorctrl: isMac ? "meta" : "control",
};

/** Press a key in a window, as the keyboard would: "Cmd+Shift+Z", "Escape", "b". */
function pressKey(record: DocumentWindow, keys: string): void {
  const parts = keys.split("+").map((part) => part.trim());
  const key = parts.pop() || "+";
  const modifiers = parts.map((part) => KEY_MODIFIERS[part.toLowerCase()]).filter((m) => !!m);
  const contents = record.window.webContents;
  contents.focus();
  contents.sendInputEvent({ type: "keyDown", keyCode: key, modifiers });
  // A bare character is typed as well as pressed, as a keyboard does it.
  const typed = modifiers.every((modifier) => modifier === "shift") && [...key].length === 1;
  if (typed) contents.sendInputEvent({ type: "char", keyCode: key, modifiers });
  contents.sendInputEvent({ type: "keyUp", keyCode: key, modifiers });
}

/** Answer one request from the socket. Never rejects: a failure is a reply that says so. */
async function answerAgent(input: unknown): Promise<string> {
  try {
    const envelope = input as Partial<AgentEnvelope> | null;
    const request = envelope?.request;
    if (!request || typeof request.cmd !== "string") {
      return agentFailure("bad-request", "The request names no command.");
    }

    // About the app rather than a window.
    if (request.cmd === "windows") return agentSuccess(agentWindows());
    if (request.cmd === "new") {
      createDocumentWindow();
      return agentSuccess(agentWindows());
    }
    if (request.cmd === "open") {
      const filePath = path.resolve(String(request.path ?? ""));
      // Asked first: a file that cannot be read is reported in an alert
      // nobody at a terminal would see.
      if (!existsSync(filePath) || !opensAsDocument(filePath)) {
        return agentFailure(
          "bad-request",
          `"${filePath}" is missing, or is not a file Ascii Plates opens.`,
        );
      }
      await openDocument(filePath);
      return agentSuccess(agentWindows());
    }

    const record = agentWindow(envelope?.target);
    if (typeof record === "string") return agentFailure("bad-request", record);
    const contents = record.window.webContents;

    // About a window rather than its document.
    if (request.cmd === "focus") {
      show(record);
      return agentSuccess(agentWindows());
    }
    if (request.cmd === "close") {
      if (record.document.dirty && request.allowDestructive !== true) {
        return agentFailure(
          "destructive",
          `"${record.document.fileName}" has unsaved changes. Closing it would lose them. ` +
            "Save it, or ask first and close it with --allow-destructive.",
        );
      }
      record.forceClose = true;
      record.window.close();
      return agentSuccess({ closed: record.document.fileName });
    }
    if (request.cmd === "commands") return agentSuccess(agentCommands(record));
    if (request.cmd === "command") {
      const name = String(request.name ?? "");
      if (!agentCommands(record).some((entry) => entry.command === name)) {
        return agentFailure(
          "bad-request",
          `There is no menu command "${name}". \`plates commands\` lists them.`,
        );
      }
      runCommand(name, record.window);
      return agentSuccess({ sent: name });
    }
    if (request.cmd === "key") {
      pressKey(record, String(request.keys ?? ""));
      return agentSuccess({ pressed: request.keys });
    }
    if (request.cmd === "screenshot") {
      const image = await contents.capturePage();
      const size = image.getSize();
      return agentSuccess({ base64: image.toPNG().toString("base64"), ...size });
    }

    // Everything else is the document's, and its page answers.
    if (contents.isLoading() || record.pending || record.recovering) {
      return agentFailure("busy", `"${record.document.fileName}" is still opening.`);
    }
    const reply: unknown = await contents.executeJavaScript(
      `window.__asciiPlatesAgent ? window.__asciiPlatesAgent.request(${JSON.stringify(
        JSON.stringify(request),
      )}) : null`,
      true,
    );
    if (typeof reply !== "string") {
      return agentFailure("busy", `"${record.document.fileName}" is still opening.`);
    }
    return reply;
  } catch (error) {
    return agentFailure("bad-request", error instanceof Error ? error.message : String(error));
  }
}

// ------------------------------------------------------------- lifecycle

// A second launch should reach the running app rather than start another.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const file = fileFromArgv(argv);
    if (file) queueOrOpen(file);
    else if (current) show(current);
    else if (ready) createDocumentWindow();
  });

  // Finder double-click and drops on the dock icon arrive here, sometimes
  // before the app is ready, so they are queued until a window can take them.
  app.on("open-file", (event, filePath) => {
    event.preventDefault();
    queueOrOpen(filePath);
  });

  app.on("before-quit", () => {
    quitting = true;
  });

  // A window closed on the way out deletes its copy, and the app must not
  // be gone before the delete is: a copy left behind would reopen changes
  // that were thrown away on purpose.
  app.on("will-quit", (event) => {
    writeSession(app.getPath("userData"), {
      reopen: reopenDocuments,
      documents: closingDocuments,
      agent: agentBridge,
      appearance,
    });
    agentServer?.close();
    agentServer = null;
    if (!copies.busy) return;
    event.preventDefault();
    void copies.settled().then(() => app.quit());
  });

  void app.whenReady().then(async () => {
    // Keep the dock icon out of the way too, so a test run does not steal
    // focus from whatever the person running it was actually doing.
    if (headless) app.dock?.hide();
    app.setName(APP_NAME_PLAIN);
    // Before any window, which takes its first colour from it.
    applyAppearance(readSession(app.getPath("userData")).appearance);

    // AppKit ends the Edit menu with a Start Dictation of its own, and
    // there is nothing here to dictate into; this default is its one off
    // switch. Emoji & Symbols, which AppKit also adds, is kept: it is how
    // most emoji reach the canvas. Writing Tools and AutoFill have no
    // switch and stay. Set before the menu is first built, which is when
    // AppKit looks.
    if (isMac) systemPreferences.setUserDefault("NSDisabledDictationMenuItem", "boolean", true);

    buildMenu(DEFAULT_MENU_STATE);
    buildDockMenu();
    ready = true;

    // What a crash left unsaved comes back first, so a file opened at
    // launch that has changes waiting finds their window and comes to the
    // front, rather than opening as it was last saved beside it.
    for (const copy of await leftoverRecoveries(recoveryFolder(app.getPath("userData")))) {
      createDocumentWindow(null, copy);
    }

    // The documents open when the app last quit, unless Settings says
    // not to. The list is emptied as soon as it is read, so a crash later
    // in this run does not bring back the last clean quit's documents
    // beside its own recovery copies. A file that has gone since is
    // skipped rather than reported: nothing asked for it this time.
    const userData = app.getPath("userData");
    const session = readSession(userData);
    reopenDocuments = session.reopen;
    agentBridge = session.agent;
    writeSession(userData, {
      reopen: session.reopen,
      documents: [],
      agent: session.agent,
      appearance,
    });
    listenForAgent();
    if (session.reopen) {
      for (const file of session.documents) {
        if (existsSync(file)) await openDocument(file, current, { anyKind: true });
      }
    }

    // Launched by opening files, the app opens those and no empty window
    // beside them -- unless none of them could be read.
    const argvFile = fileFromArgv(process.argv);
    const files = [...queuedFiles.splice(0), ...(argvFile ? [argvFile] : [])];
    for (const file of files) await openDocument(file);
    if (windows.size === 0) createDocumentWindow();

    app.on("activate", () => {
      if (windows.size === 0) createDocumentWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (!isMac) app.quit();
  });
}
