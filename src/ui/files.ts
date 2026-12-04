/**
 * Opening, saving and exporting.
 *
 * Everything here works in a plain browser. When the Electron bridge is
 * present it is used instead, so the desktop build gets real file dialogs
 * and overwrite-in-place saving without the rest of the app knowing.
 */

import { deserializePlate, FILE_EXTENSION, PlateVersionError, serializePlate } from "@/core/format";
import { isImagePath, MAX_WIDTH, maxHeightFor, opensAsDocument } from "@/core/formats";
import { type Grid, resizeGrid } from "@/core/grid";
import type { Plate } from "@/core/plate";
import { withTheme } from "@/core/plate";
import { themeFileName, windowsTerminalScheme } from "@/core/themeFiles";
import { getTheme, type ThemeColors, themeName } from "@/core/themes";
import {
  ansiToGrid,
  gridToText,
  looksLikeAnsi,
  plateToAnsi,
  plateToText,
  textToGrid,
} from "@/core/transfer";
import { withAmbiguousWidth } from "@/core/unicode";
import type { FontSpec } from "@/render/metrics";
import { plateBlinks, plateToPngBlob } from "@/render/png";
import type { EditorStore } from "@/state/store";
import { askToCutInBrowser } from "@/ui/CutDialog";
import { askInBrowser, askToRevertInBrowser } from "@/ui/UnsavedDialog";

/**
 * The surface the Electron preload script exposes, when there is one.
 *
 * Typed from the preload module itself -- a type-only import, so nothing
 * from Electron reaches the browser bundle -- which means the two cannot
 * describe different shapes.
 */
export type { DesktopBridge } from "../../electron/preload";

import type { DesktopBridge } from "../../electron/preload";

declare global {
  interface Window {
    asciiPlates?: DesktopBridge;
  }
}

function bridge(): DesktopBridge | null {
  return typeof window !== "undefined" && window.asciiPlates ? window.asciiPlates : null;
}

export function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

/**
 * The document's name without the extension of a file it came from, the
 * name Rename offers and the files it is saved or exported to are named
 * after. Only an extension Open reads is taken off: a name given with
 * Rename, as "harbor v1.2", keeps everything after its dot.
 */
export function documentNameOf(fileName: string): string {
  return opensAsDocument(fileName) ? fileName.replace(/\.[^.]+$/, "") : fileName;
}

/**
 * The file pickers of the File System Access API, where the browser has
 * them: Chromium's. Firefox and Safari have none, and save by download.
 */
interface FilePickers {
  showOpenFilePicker(): Promise<FileSystemFileHandle[]>;
  showSaveFilePicker(options: {
    suggestedName: string;
    types: Array<{ description: string; accept: Record<string, string[]> }>;
  }): Promise<FileSystemFileHandle>;
}

function filePickers(): FilePickers | null {
  if (typeof window === "undefined" || bridge()) return null;
  const found = window as unknown as Partial<FilePickers>;
  return typeof found.showOpenFilePicker === "function" &&
    typeof found.showSaveFilePicker === "function"
    ? (found as FilePickers)
    : null;
}

/**
 * Whether Save writes the file in place: on the desktop, and in a
 * browser with file pickers. Elsewhere it is a download.
 */
export function savesInPlace(): boolean {
  return bridge() !== null || filePickers() !== null;
}

/**
 * The file the browser's document was opened from or last saved to, for
 * Save to write and Revert to read. Kept for the page's life only: after
 * a reload, the first Save asks where again.
 */
let savedFile: FileSystemFileHandle | null = null;

/** Forget the browser's file, for a test that starts the page over. */
export function forgetSavedFile(): void {
  savedFile = null;
}

/** The browser's file, for the kept copy to remember across a reload. */
export function savedFileHandle(): FileSystemFileHandle | null {
  return savedFile;
}

/** Take back the file a kept copy remembered. */
export function restoreSavedFile(file: FileSystemFileHandle | null): void {
  savedFile = file;
}

/** Whether there is a file in the browser to save over and revert to. */
export function hasSavedFile(): boolean {
  return savedFile !== null;
}

type PermissionMode = "read" | "readwrite";

/** Permission on a file handle, which the DOM's types do not yet carry. */
interface PermissionHandle {
  queryPermission?: (options: { mode: PermissionMode }) => Promise<PermissionState>;
  requestPermission?: (options: { mode: PermissionMode }) => Promise<PermissionState>;
}

/**
 * Whether the file may be read or written, asking for leave where it has
 * not been given. A file chosen in Open was given for reading only, and
 * one taken back out of browser storage after a reload has lost even
 * that. A browser without the question gives leave with the file.
 */
async function permitted(file: FileSystemFileHandle, mode: PermissionMode): Promise<boolean> {
  const asked = file as unknown as PermissionHandle;
  if (!asked.queryPermission || (await asked.queryPermission({ mode })) === "granted") return true;
  return (await asked.requestPermission?.({ mode })) === "granted";
}

/** Write the file, asking for leave first. False when refused or failed. */
async function writeFile(file: FileSystemFileHandle, contents: string): Promise<boolean> {
  try {
    if (!(await permitted(file, "readwrite"))) return false;
    const writable = await file.createWritable();
    await writable.write(contents);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoke on the next turn, once the download has been handed off.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

/**
 * Whether the open document may be replaced: true when there is nothing
 * unsaved, or once the person has saved it or said to throw it away.
 *
 * Everything that puts another document in this window asks here first,
 * because a replaced document takes its undo history with it. Asked in the
 * native alert on the desktop and in the app's own dialog in the browser.
 */
export async function confirmDiscard(store: EditorStore): Promise<boolean> {
  const { dirty, fileName, filePath } = store.getState();
  if (!dirty) return true;
  const desktop = bridge();
  const choice = desktop
    ? await desktop.askToSave(fileName, filePath !== null)
    : await askInBrowser(fileName, savesInPlace() ? "Save" : "Download");
  if (choice === "cancel") return false;
  if (choice === "discard") return true;
  await savePlate(store, false);
  // A save dialog cancelled, or a write that failed, leaves it dirty.
  return !store.getState().dirty;
}

/**
 * Start a new document: in a new window on the desktop, where each
 * document has its own, and in place of this one in the browser.
 */
export async function newDocument(store: EditorStore): Promise<void> {
  const desktop = bridge();
  if (desktop) {
    desktop.newWindow();
    return;
  }
  if (!(await confirmDiscard(store))) return;
  const fresh = store.newPlate();
  store.openPlate(fresh, "Untitled", null);
  savedFile = null;
  store.setMessage("New document");
}

/**
 * Give the browser's document another name, the one a download or Save As
 * suggests. A file it was opened from or saved to keeps its own name, so
 * the document lets that file go, and the next Save asks where.
 */
export function renameDocument(store: EditorStore, name: string): void {
  const trimmed = name.trim();
  if (trimmed === "" || trimmed === documentNameOf(store.getState().fileName)) return;
  savedFile = null;
  store.set({ fileName: trimmed, message: `Renamed document to ${trimmed}` });
}

/** Read a .plate file's text into the editor, reporting a bad file plainly. */
export function loadPlateText(
  store: EditorStore,
  contents: string,
  fileName: string,
  filePath: string | null,
): boolean {
  let plate: Plate;
  try {
    plate = deserializePlate(contents);
  } catch (error) {
    // What went wrong inside the file is for a developer; the person
    // opening it can only act on whether a newer version would read it.
    const reason =
      error instanceof PlateVersionError
        ? "It was saved by a newer version of Ascii Plates."
        : "It is damaged or is not an Ascii Plates document.";
    store.setMessage(`Could not open ${fileName}. ${reason}`);
    return false;
  }
  store.openPlate(plate, fileName, filePath);
  return true;
}

/** Text read into a grid, ready to open, and how big it was if it was cut. */
interface ReadText {
  grid: Grid;
  ansi: boolean;
  cutFrom: { width: number; height: number } | null;
}

/**
 * Read text into a grid, reading it as ANSI when it carries escapes.
 * Detection is by content, so a .txt full of escapes still comes in colored.
 *
 * Text wider or taller than a canvas can be -- a minified page is one
 * line tens of thousands of columns long -- is offered cut down to fit,
 * and null comes back when that is turned down. Asked before anything
 * about unsaved work, so declining leaves everything as it was.
 *
 * It is laid out for the plate it will open in, which takes its font
 * from Settings, and not for the one on screen: a box drawn in ambiguous
 * characters read at the other width comes in doubled, with gaps, or
 * with half of it gone.
 */
async function readText(
  store: EditorStore,
  contents: string,
  fileName: string,
): Promise<ReadText | null> {
  const { ambiguousWidth } = store.newPlate().font;
  const ansi = looksLikeAnsi(contents);
  const grid = ansi
    ? ansiToGrid(contents, { ambiguousWidth, file: true })
    : withAmbiguousWidth(ambiguousWidth, () => textToGrid(contents));
  const cutWidth = Math.min(grid.width, MAX_WIDTH);
  const cutHeight = Math.min(grid.height, maxHeightFor(cutWidth));
  if (cutWidth === grid.width && cutHeight === grid.height) return { grid, ansi, cutFrom: null };

  const size = { width: grid.width, height: grid.height, cutWidth, cutHeight };
  const desktop = bridge();
  const cut = desktop
    ? await desktop.confirmCut(fileName, size)
    : await askToCutInBrowser(fileName, size);
  if (!cut) return null;
  return {
    // Cut at the same width, since whether a wide character fits at the
    // new edge depends on it.
    grid: withAmbiguousWidth(ambiguousWidth, () => resizeGrid(grid, size.cutWidth, size.cutHeight)),
    ansi,
    cutFrom: { width: grid.width, height: grid.height },
  };
}

/**
 * Turned down, the text is not opened. A window the desktop made for it,
 * which holds nothing else, goes again rather than staying empty.
 */
function declineText(store: EditorStore, fileName: string): void {
  const { dirty, filePath } = store.getState();
  if (bridge() && !dirty && filePath === null && !store.canUndo) {
    window.close();
    return;
  }
  store.setMessage(`Did not open ${fileName}`);
}

/** Import text as a new plate: read, asked about if too big, then opened. */
export async function loadTextAsPlate(
  store: EditorStore,
  contents: string,
  fileName: string,
): Promise<void> {
  const read = await readText(store, contents, fileName);
  if (!read) {
    declineText(store, fileName);
    return;
  }
  openText(store, read, fileName);
}

function openText(store: EditorStore, { grid, ansi, cutFrom }: ReadText, fileName: string): void {
  const fresh = store.newPlate({ width: grid.width, height: grid.height });
  // Imported ANSI assumes a dark terminal, which is what it was drawn for:
  // VGA's colours, and its light ink on dark paper with them.
  const plate = ansi ? withTheme(fresh, getTheme("vga")) : fresh;
  plate.frame.enabled = false;
  plate.layers[0]!.grid = grid;

  store.openPlate(plate, fileName, null);
  const cut = cutFrom
    ? `, cut to ${grid.width} × ${grid.height} from ${cutFrom.width} × ${cutFrom.height}`
    : "";
  store.setMessage(`Imported ${fileName}${ansi ? " as ANSI" : ""}${cut}`);
}

/**
 * Open a file the host handed us, choosing the reader by extension.
 * `asked` says this window has already asked about its unsaved changes.
 */
export async function openHostFile(
  store: EditorStore,
  file: { path: string; contents: string; asked?: boolean },
): Promise<void> {
  const name = baseName(file.path);
  const confirm = async () => file.asked === true || (await confirmDiscard(store));
  if (name.toLowerCase().endsWith(FILE_EXTENSION)) {
    if (!(await confirm())) return;
    loadPlateText(store, file.contents, name, file.path);
    return;
  }
  const read = await readText(store, file.contents, name);
  if (!read) {
    declineText(store, name);
    return;
  }
  if (!(await confirm())) return;
  openText(store, read, name);
}

/**
 * Show the unsaved changes a crash left behind, still unsaved.
 *
 * A copy this version cannot read is given back to the host, which leaves
 * it on the disk for a later version and gives the window a fresh one.
 */
export function restoreRecovered(
  store: EditorStore,
  document: { fileName: string; filePath: string | null; contents: string; crashed: boolean },
): void {
  const { fileName, filePath, contents, crashed } = document;
  let plate: Plate;
  try {
    plate = deserializePlate(contents);
  } catch {
    bridge()?.abandonRecovery();
    store.setMessage(
      `Could not recover ${fileName}. Its recovery copy is damaged or from a newer version.`,
    );
    return;
  }
  const recovered = `Recovered unsaved changes to ${fileName}`;
  store.restorePlate(
    plate,
    fileName,
    filePath,
    crashed ? `The window stopped responding and was reopened. ${recovered}` : recovered,
  );
}

/**
 * Go back to the file as it is on disk.
 *
 * On the desktop, from its path, read by the host; in a browser with
 * file pickers, from the file it was opened from or saved to. A browser
 * without them never has one, and does not offer it. It asks first,
 * since the history goes with the changes and there is no undoing it.
 */
export async function revertPlate(store: EditorStore): Promise<void> {
  const { filePath, fileName, dirty } = store.getState();
  const desktop = bridge();
  if (!desktop) {
    const file = savedFile;
    if (!file) return;
    if (dirty && !(await askToRevertInBrowser(fileName))) return;
    let contents: string | null;
    try {
      // After a reload the file has to be asked for again, as for Save.
      contents = (await permitted(file, "read")) ? await (await file.getFile()).text() : null;
    } catch {
      contents = null;
    }
    if (contents === null) {
      store.setMessage(`Could not revert. ${file.name} is missing or cannot be read.`);
      return;
    }
    if (loadPlateText(store, contents, file.name, null)) {
      store.setMessage(`Reverted to the saved ${file.name}`);
    }
    return;
  }
  if (!filePath) return;
  if (dirty && !(await desktop.confirmRevert(fileName))) return;
  const file = await desktop.readPlate(filePath);
  if (!file) {
    store.setMessage(`Could not revert. ${baseName(filePath)} is missing or cannot be read.`);
    return;
  }
  if (loadPlateText(store, file.contents, baseName(file.path), file.path)) {
    store.setMessage(`Reverted to the saved ${baseName(file.path)}`);
  }
}

/**
 * Open a file. On the desktop the host shows the dialog and decides where
 * the file goes -- a window that already has it, this one if it is empty,
 * or a new one -- and hands it over through `onOpenFile`.
 */
export async function openFile(store: EditorStore): Promise<void> {
  const desktop = bridge();
  if (desktop) {
    await desktop.openPlate();
    return;
  }

  // Before the file dialog, not after: the question is about this
  // document, and asking it once a file has been picked reads as being
  // about that one.
  if (!(await confirmDiscard(store))) return;

  // The system's own dialog, which hands back the file itself, so Save
  // can write it again.
  const pickers = filePickers();
  if (pickers) {
    let picked: FileSystemFileHandle | undefined;
    try {
      [picked] = await pickers.showOpenFilePicker();
    } catch {
      return; // Cancelled.
    }
    if (picked) await readPickedFile(store, await picked.getFile(), false, picked);
    return;
  }

  const input = document.createElement("input");
  input.type = "file";
  // No accept list: Open takes any file but an image, read as text, as
  // the desktop's All Files does.
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void readPickedFile(store, file, false);
  });
  input.click();
}

/**
 * Open a file in this window in place of its document, on the desktop,
 * where Open would give it a window of its own. Asked before the dialog,
 * as Open asks in the browser. In the browser this is Open.
 */
export async function openInCurrentWindow(store: EditorStore): Promise<void> {
  const desktop = bridge();
  if (!desktop) {
    await openFile(store);
    return;
  }
  if (!(await confirmDiscard(store))) return;
  await desktop.openPlate(true);
}

/**
 * Open a file from a drop, choosing the reader by extension. On the
 * desktop it opens as though chosen in Open, so a drop on a window with
 * work in it opens a new window rather than asking to replace the work.
 * With `replace` (Option held) it opens as Open in Current Window does.
 */
export async function openDroppedFile(
  store: EditorStore,
  file: File,
  replace = false,
  /** The file itself, where the browser hands it over with the drop. */
  dropped: Promise<FileSystemFileHandle | null> = Promise.resolve(null),
): Promise<void> {
  if (!opensAsDocument(file.name)) {
    store.setMessage(`Could not open ${file.name}`);
    return;
  }
  const desktop = bridge();
  if (desktop) {
    if (replace && !(await confirmDiscard(store))) return;
    if (await desktop.openDropped(file, replace)) return;
    // No path to open it by: read here, and since it has been asked
    // about already, not asked again.
    await readPickedFile(store, file, !replace);
    return;
  }
  await readPickedFile(store, file, true, await dropped);
}

/**
 * What letting go of a file held over the window would do: a picture
 * becomes the reference image, a document opens, and a kind that is
 * plainly neither is refused. Told from the MIME type, the one thing a
 * drag carries before the drop. The name only comes with the drop, so
 * one with no type, as a .plate or an .ans usually has, is let through
 * and judged by its extension then.
 */
export type DropKind = "image" | "document" | "refuse";

export function dropKind(type: string): DropKind {
  if (type.startsWith("image/")) return "image";
  if (
    type === "" ||
    type.startsWith("text/") ||
    type === "application/json" ||
    type === "application/octet-stream"
  ) {
    return "document";
  }
  return "refuse";
}

/**
 * Read a file the browser handed over and open it. A drop asks about
 * unsaved changes here; Open has already asked, before its file chooser.
 */
async function readPickedFile(
  store: EditorStore,
  file: File,
  dropped: boolean,
  /** Where the browser handed over the file itself, kept for Save. */
  handle: FileSystemFileHandle | null = null,
): Promise<void> {
  // Open is the drop's opposite: what is picked there by hand is read as
  // text whatever it is called, as the desktop's All Files does. Never an
  // image, which is the reference image's, not a document.
  if (isImagePath(file.name)) {
    store.setMessage(`Could not open ${file.name}`);
    return;
  }
  if (dropped && !opensAsDocument(file.name)) {
    store.setMessage(`Could not open ${file.name}`);
    return;
  }
  const contents = await file.text();
  if (file.name.toLowerCase().endsWith(FILE_EXTENSION)) {
    if (dropped && !(await confirmDiscard(store))) return;
    if (loadPlateText(store, contents, file.name, null)) savedFile = handle;
    return;
  }
  const read = await readText(store, contents, file.name);
  if (!read) {
    declineText(store, file.name);
    return;
  }
  if (dropped && !(await confirmDiscard(store))) return;
  openText(store, read, file.name);
  // Imported text is a new document: Save would write a plate over it.
  savedFile = null;
}

export async function savePlate(store: EditorStore, forceDialog: boolean): Promise<void> {
  // A block still in hand is part of the drawing: set it down first,
  // or what is written out has a hole where it was lifted from.
  store.commitFloating();
  const state = store.getState();
  const contents = serializePlate(state.plate);
  // Anything changed while the save is under way is not in the file.
  const point = store.savePoint();
  const suggested = `${documentNameOf(state.fileName)}${FILE_EXTENSION}`;

  const desktop = bridge();
  if (desktop) {
    let path: string | null;
    try {
      path = await desktop.savePlate(contents, suggested, forceDialog ? null : state.filePath);
    } catch {
      store.setMessage(`Could not save ${suggested}. Use Save As to save it somewhere else.`);
      return;
    }
    if (path) store.markSaved(baseName(path), path, point);
    return;
  }

  // In place, through the system's own save dialog the first time and
  // for Save As, as the desktop does.
  const pickers = filePickers();
  if (pickers) {
    let file = forceDialog ? null : savedFile;
    if (!file) {
      try {
        file = await pickers.showSaveFilePicker({
          suggestedName: suggested,
          types: [
            {
              description: "Ascii Plates document",
              accept: { "application/json": [FILE_EXTENSION] },
            },
          ],
        });
      } catch {
        return; // Cancelled.
      }
    }
    if (!(await writeFile(file, contents))) {
      store.setMessage(`Could not save ${file.name}. Use Save As to save it somewhere else.`);
      return;
    }
    savedFile = file;
    store.markSaved(file.name, null, point);
    return;
  }

  downloadBlob(new Blob([contents], { type: "application/json" }), suggested);
  store.markSaved(suggested, null, point);
}

/**
 * Export the flattened plate as text.
 *
 * `ans` leaves the sixteen slots and the default colours to the terminal that
 * reads the file. `ans24` writes every colour as 24-bit instead, so the
 * file looks the way the plate does wherever it is shown.
 */
export async function exportText(
  store: EditorStore,
  format: "txt" | "ans" | "ans24",
): Promise<void> {
  // A block still in hand is part of the drawing: set it down first,
  // or what is written out has a hole where it was lifted from.
  store.commitFloating();
  const state = store.getState();
  const contents =
    format === "txt"
      ? plateToText(state.plate)
      : plateToAnsi(state.plate, { truecolor: format === "ans24" });
  const suggested = `${documentNameOf(state.fileName)}.${format === "txt" ? "txt" : "ans"}`;

  const desktop = bridge();
  if (desktop) {
    const path = await desktop.saveText(contents, suggested);
    if (path) store.setMessage(`Exported ${baseName(path)}`);
    return;
  }

  downloadBlob(new Blob([contents], { type: "text/plain;charset=utf-8" }), suggested);
  store.setMessage(`Exported ${suggested}`);
}

export async function exportPng(store: EditorStore, font: FontSpec, scale: number): Promise<void> {
  // A block still in hand is part of the drawing: set it down first,
  // or what is written out has a hole where it was lifted from.
  store.commitFloating();
  const state = store.getState();
  const suggested = `${documentNameOf(state.fileName)}.png`;

  let blob: Blob;
  try {
    blob = await plateToPngBlob(state.plate, font, { scale });
  } catch {
    store.setMessage("Could not export the PNG");
    return;
  }

  // Said, because the file's name does not: a PNG that blinks is animated.
  const animated = plateBlinks(state.plate) ? "animated " : "";

  const desktop = bridge();
  if (desktop) {
    const path = await desktop.saveBinary(new Uint8Array(await blob.arrayBuffer()), suggested);
    if (path) store.setMessage(`Exported ${animated}${baseName(path)}`);
    return;
  }

  downloadBlob(blob, suggested);
  store.setMessage(`Exported ${animated}${suggested} at ${scale}x`);
}

/**
 * Export a theme as a Windows Terminal color scheme: the one given, in
 * the colours given, or else the document's palette named after its
 * theme. The colours as they stand, so unsaved changes go with them.
 */
export async function exportTheme(
  store: EditorStore,
  theme?: { name: string } & ThemeColors,
): Promise<void> {
  const { plate } = store.getState();
  const name = theme?.name ?? themeName(plate.themeId);
  const colors = theme ?? plate;
  const contents = windowsTerminalScheme(name, colors.palette, colors.defaultColors);
  const suggested = themeFileName(name);

  const desktop = bridge();
  if (desktop) {
    const path = await desktop.saveTheme(contents, suggested);
    if (path) store.setMessage(`Exported ${baseName(path)}`);
    return;
  }

  downloadBlob(new Blob([contents], { type: "application/json" }), suggested);
  store.setMessage(`Exported ${suggested}`);
}

/** Copy the selection to the OS clipboard as text, and keep a grid copy. */
export async function copyToSystem(store: EditorStore, cut: boolean): Promise<void> {
  // A block still in hand is part of the drawing: set it down first,
  // or what is written out has a hole where it was lifted from.
  store.commitFloating();
  const grid = cut ? store.cut() : store.copy();
  if (!grid) return;
  try {
    await navigator.clipboard.writeText(gridToText(grid, { trimTrailing: true }));
  } catch {
    // The internal clipboard still holds it, which is the useful half.
    store.setMessage(`${store.getState().message} (internal clipboard only)`);
  }
}

/**
 * Paste from the OS clipboard, from Edit ▸ Paste.
 *
 * A menu item is not a paste the browser can see, so the clipboard is
 * asked for, which in a browser may put up a prompt or a Paste button.
 * Cmd+V is a paste the browser sees, and comes to `pasteClipboardText`
 * from its paste event without either.
 */
export async function pasteFromSystem(store: EditorStore): Promise<void> {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    text = "";
  }
  pasteClipboardText(store, text);
}

/**
 * Paste what the OS clipboard holds, preferring the richer internal copy.
 * Text from another application comes in as a grid of graphemes.
 */
export function pasteClipboardText(store: EditorStore, text: string): void {
  const internal = store.getState().clipboard;
  // When the OS clipboard holds exactly what this editor last copied, use the
  // internal grid: it still carries the colours that plain text drops.
  if (internal && (text === "" || text === gridToText(internal, { trimTrailing: true }))) {
    store.paste();
    return;
  }
  if (text !== "") {
    store.pasteText(text);
    return;
  }
  store.setMessage("Clipboard is empty");
}
