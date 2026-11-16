/**
 * Opening, saving and exporting.
 *
 * Everything here works in a plain browser. When the Electron bridge is
 * present it is used instead, so the desktop build gets real file dialogs
 * and overwrite-in-place saving without the rest of the app knowing.
 */

import { deserializePlate, FILE_EXTENSION, PlateVersionError, serializePlate } from "@/core/format";
import type { Plate } from "@/core/plate";
import { createPlate, withTheme } from "@/core/plate";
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

export function newDocument(store: EditorStore): void {
  const fresh = createPlate(undefined, undefined, store.getState().defaultFont);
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

  const fresh = createPlate(grid.width, grid.height, store.getState().defaultFont);
  // Imported ANSI assumes a dark terminal, which is what it was drawn for:
  // VGA's colours, and its light ink on dark paper with them.
  const plate = ansi ? withTheme(fresh, getTheme("vga")) : fresh;
  plate.frame.enabled = false;
  plate.layers[0]!.grid = grid;

  store.openPlate(plate, fileName, null);
  store.setMessage(`Imported ${fileName}${ansi ? " as ANSI" : ""}`);
}

/** Open a file the host handed us, choosing the reader by extension. */
export function openHostFile(store: EditorStore, file: { path: string; contents: string }): void {
  const name = baseName(file.path);
  if (name.toLowerCase().endsWith(FILE_EXTENSION)) {
    loadPlateText(store, file.contents, name, file.path);
    return;
  }
  loadTextAsPlate(store, file.contents, name);
}

/**
 * Go back to the file as it is on disk.
 *
 * Only under the desktop, where there is a path to read: the browser
 * build never has one, and the menu item stays disabled there. Reading
 * is the host's, as every file operation is.
 */
export async function revertPlate(store: EditorStore): Promise<void> {
  const { filePath } = store.getState();
  const desktop = bridge();
  if (!filePath || !desktop) return;
  const file = await desktop.readPlate(filePath);
  if (!file) {
    store.setMessage(`Could not revert. ${baseName(filePath)} is missing or cannot be read.`);
    return;
  }
  loadPlateText(store, file.contents, baseName(file.path), file.path);
  store.setMessage(`Reverted to the saved ${baseName(file.path)}`);
}

export async function openFile(store: EditorStore): Promise<void> {
  const desktop = bridge();
  if (desktop) {
    const result = await desktop.openPlate();
    if (!result) return;
    loadPlateText(store, result.contents, baseName(result.path), result.path);
    return;
  }

  const input = document.createElement("input");
  input.type = "file";
  input.accept = `${FILE_EXTENSION},.txt,.ans,.asc,application/json,text/plain`;
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void openDroppedFile(store, file);
  });
  input.click();
}

/** Open a file from a drop or a picker, choosing the reader by extension. */
export async function openDroppedFile(store: EditorStore, file: File): Promise<void> {
  const contents = await file.text();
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
    const path = await desktop.savePlate(contents, suggested, forceDialog ? null : state.filePath);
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
