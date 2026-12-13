/**
 * The kinds of file Ascii Plates opens, by extension, in one place.
 *
 * Every way a file gets in asks here: the Open dialogs' filters, a drop,
 * a file handed over by the system or on the command line. Before this
 * each kept its own list, and they had drifted apart. The main process
 * imports this file too, so it imports nothing and touches no DOM.
 *
 * Judged by name rather than by content, so a file is turned away before
 * any of it is read. `electron-builder.yml` keeps its own copy for the
 * system's file associations; a test holds it to this one.
 */

/** Ascii Plates' own documents. */
export const DOCUMENT_EXTENSION = "plate";

/** Text and ANSI art, read into a new document by content. */
/**
 * `.utf8ans` rather than `.ans`: what the app reads and writes is UTF-8 with
 * a modern terminal's escapes, the name Moebius gave it and BBSes and
 * viewers took up. An `.ans` is CP437 bytes for ANSI.SYS, which the app
 * does not read, so it is not offered.
 */
export const TEXT_EXTENSIONS: readonly string[] = ["txt", "md", "utf8ans", "asc", "nfo", "diz"];

/** What opens as a document: the documents themselves and the text kinds. */
export const OPENABLE_EXTENSIONS: readonly string[] = [DOCUMENT_EXTENSION, ...TEXT_EXTENSIONS];

/** Pictures, which become the reference image rather than a document. */
export const IMAGE_EXTENSIONS: readonly string[] = ["png", "jpg", "jpeg", "gif", "webp"];

/** A file's extension, lowercased and without its dot, or "" for none. */
export function extensionOf(path: string): string {
  const name = path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

export function opensAsDocument(path: string): boolean {
  return OPENABLE_EXTENSIONS.includes(extensionOf(path));
}

export function isImagePath(path: string): boolean {
  return IMAGE_EXTENSIONS.includes(extensionOf(path));
}

/**
 * A file's text without the byte order mark some editors on Windows put
 * at its start. Node reads it in as U+FEFF, which JSON will not parse and
 * a text file would open as a character in its first cell; a browser's
 * File.text() drops it already.
 */
export function withoutBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * The largest canvas, in columns and rows, and in cells all told. Here
 * rather than beside the plate so the main process can say them; plate.ts
 * takes them from here.
 *
 * Either side can reach its limit, but not both at once: a canvas is at
 * most a million cells, so 1000 columns run to 1000 rows and a long scroll
 * of 200 columns to 5000. Drawing costs only the rows in view, but much
 * else walks every cell -- compositing, saving, filling, undo -- and past
 * a million cells a brush stroke no longer keeps up.
 */
export const MAX_WIDTH = 1000;
export const MAX_HEIGHT = 5000;
export const MAX_CELLS = 1_000_000;

/** The most rows a canvas this many columns wide can have. */
export function maxHeightFor(width: number): number {
  return Math.min(MAX_HEIGHT, Math.floor(MAX_CELLS / Math.max(1, width)));
}

/** The most columns a canvas this many rows tall can have. */
export function maxWidthFor(height: number): number {
  return Math.min(MAX_WIDTH, Math.floor(MAX_CELLS / Math.max(1, height)));
}

/** Text too big for a canvas: how big it is, and what it would be cut to. */
export interface CutSize {
  width: number;
  height: number;
  cutWidth: number;
  cutHeight: number;
}

/** The question asked before text too big for a canvas is cut to fit. */
export function cutQuestion(fileName: string, size: CutSize): string {
  return `Open “${fileName}” cut to ${size.cutWidth} × ${size.cutHeight}? It is ${size.width} × ${size.height}.`;
}

export const CUT_DETAIL = `The canvas limit is ${MAX_WIDTH} columns, ${MAX_HEIGHT} rows, and ${MAX_CELLS.toLocaleString("en-US")} cells.`;
