/**
 * Opening, saving and exporting.
 *
 * Everything here works in a plain browser. When the Electron bridge is
 * present it is used instead, so the desktop build gets real file dialogs
 * and overwrite-in-place saving without the rest of the app knowing.
 */

import { deserializePlate, FILE_EXTENSION, PlateVersionError, serializePlate } from "@/core/format";
import type { Plate } from "@/core/plate";
import { withTheme } from "@/core/plate";
import { getTheme } from "@/core/themes";
import {
  ansiToGrid,
  gridToText,
  looksLikeAnsi,
  plateToAnsi,
  plateToText,
  textToGrid,
} from "@/core/transfer";
import type { FontSpec } from "@/render/metrics";
import { plateBlinks, plateToPngBlob } from "@/render/png";
import type { EditorStore } from "@/state/store";
import { pasteReferenceImage } from "@/ui/reference";
import { askInBrowser } from "@/ui/UnsavedDialog";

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

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, "");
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
    : await askInBrowser(fileName);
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
  store.setMessage("New document");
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

/**
 * Import text as a new plate, reading it as ANSI when it carries escapes.
 * Detection is by content, so a .txt full of escapes still comes in colored.
 */
export function loadTextAsPlate(store: EditorStore, contents: string, fileName: string): void {
  const ansi = looksLikeAnsi(contents);
  const grid = ansi ? ansiToGrid(contents) : textToGrid(contents);

  const fresh = store.newPlate({ width: grid.width, height: grid.height });
  // Imported ANSI assumes a dark terminal, which is what it was drawn for:
  // VGA's colours, and its light ink on dark paper with them.
  const plate = ansi ? withTheme(fresh, getTheme("vga")) : fresh;
  plate.frame.enabled = false;
  plate.layers[0]!.grid = grid;

  store.openPlate(plate, fileName, null);
  store.setMessage(`Imported ${fileName}${ansi ? " as ANSI" : ""}`);
}

/** Open a file the host handed us, choosing the reader by extension. */
export async function openHostFile(
  store: EditorStore,
  file: { path: string; contents: string },
): Promise<void> {
  if (!(await confirmDiscard(store))) return;
  const name = baseName(file.path);
  if (name.toLowerCase().endsWith(FILE_EXTENSION)) {
    loadPlateText(store, file.contents, name, file.path);
    return;
  }
  loadTextAsPlate(store, file.contents, name);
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
 * Only under the desktop, where there is a path to read: the browser
 * build never has one, and the menu item stays disabled there. Reading
 * is the host's, as every file operation is. It asks first, since the
 * history goes with the changes and there is no undoing it.
 */
export async function revertPlate(store: EditorStore): Promise<void> {
  const { filePath, fileName, dirty } = store.getState();
  const desktop = bridge();
  if (!filePath || !desktop) return;
  if (dirty && !(await desktop.confirmRevert(fileName))) return;
  const file = await desktop.readPlate(filePath);
  if (!file) {
    store.setMessage(`Could not revert. ${baseName(filePath)} is missing or cannot be read.`);
    return;
  }
  loadPlateText(store, file.contents, baseName(file.path), file.path);
  store.setMessage(`Reverted to the saved ${baseName(file.path)}`);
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

  const input = document.createElement("input");
  input.type = "file";
  input.accept = `${FILE_EXTENSION},.txt,.ans,.asc,application/json,text/plain`;
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void readPickedFile(store, file, false);
  });
  input.click();
}

/**
 * Open a file from a drop, choosing the reader by extension. On the
 * desktop it opens as though chosen in Open, so a drop on a window with
 * work in it opens a new window rather than asking to replace the work.
 */
export async function openDroppedFile(store: EditorStore, file: File): Promise<void> {
  if (!canOpen(file.name)) {
    store.setMessage(`Could not open ${file.name}. ${OPENS}`);
    return;
  }
  const desktop = bridge();
  if (desktop && (await desktop.openDropped(file))) return;
  await readPickedFile(store, file, true);
}

/**
 * The files a drop opens, by extension: the documents, and the text and
 * ANSI kinds the Open dialog lists. A folder -- an .app is one -- or
 * anything else is turned away by name before it is read.
 */
const OPENABLE = [FILE_EXTENSION, ".txt", ".ans", ".asc", ".nfo", ".diz"];

const OPENS = "Drop a .plate, .txt, .ans, .asc, .nfo or .diz file, or an image.";

export function canOpen(name: string): boolean {
  const lower = name.toLowerCase();
  return OPENABLE.some((extension) => lower.endsWith(extension));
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
async function readPickedFile(store: EditorStore, file: File, confirm: boolean): Promise<void> {
  const contents = await file.text();
  if (confirm && !(await confirmDiscard(store))) return;
  if (file.name.toLowerCase().endsWith(FILE_EXTENSION)) {
    loadPlateText(store, contents, file.name, null);
    return;
  }
  loadTextAsPlate(store, contents, file.name);
}

export async function savePlate(store: EditorStore, forceDialog: boolean): Promise<void> {
  // A block still in hand is part of the drawing: set it down first,
  // or what is written out has a hole where it was lifted from.
  store.commitFloating();
  const state = store.getState();
  const contents = serializePlate(state.plate);
  const suggested = `${stripExtension(state.fileName)}${FILE_EXTENSION}`;

  const desktop = bridge();
  if (desktop) {
    let path: string | null;
    try {
      path = await desktop.savePlate(contents, suggested, forceDialog ? null : state.filePath);
    } catch {
      store.setMessage(`Could not save ${suggested}. Use Save As to save it somewhere else.`);
      return;
    }
    if (path) store.markSaved(baseName(path), path);
    return;
  }

  downloadBlob(new Blob([contents], { type: "application/json" }), suggested);
  store.markSaved(suggested, null);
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
  const suggested = `${stripExtension(state.fileName)}.${format === "txt" ? "txt" : "ans"}`;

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
  const suggested = `${stripExtension(state.fileName)}.png`;

  let blob: Blob;
  try {
    blob = await plateToPngBlob(state.plate, font, { scale });
  } catch {
    store.setMessage("Could not export the PNG");
    return;
  }

  // Said, because the file's name does not: a PNG that blinks is animated.
  const animated = plateBlinks(state.plate) ? ", animated" : "";

  const desktop = bridge();
  if (desktop) {
    const path = await desktop.saveBinary(new Uint8Array(await blob.arrayBuffer()), suggested);
    if (path) store.setMessage(`Exported ${baseName(path)}${animated}`);
    return;
  }

  downloadBlob(blob, suggested);
  store.setMessage(`Exported ${suggested} at ${scale}x${animated}`);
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
    store.setMessage(cut ? "Cut (internal clipboard only)" : "Copied (internal clipboard only)");
  }
}

/**
 * Paste from the OS clipboard, preferring the richer internal copy.
 * Text from another application comes in as a grid of graphemes, and a
 * picture with no text alongside it becomes the reference image.
 */
export async function pasteFromSystem(store: EditorStore): Promise<void> {
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    text = "";
  }

  // A picture is never cells, so it can only mean one thing here. Asked
  // only when there is no text, which is what a copied image leaves.
  if (text === "" && (await pasteReferenceImage(store))) return;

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
