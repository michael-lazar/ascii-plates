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
export const TEXT_EXTENSIONS: readonly string[] = ["txt", "md", "ans", "asc", "nfo", "diz"];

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
 * The largest canvas, in columns and rows. Here rather than beside the
 * plate so the main process can say them; plate.ts takes them from here.
 */
export const MAX_WIDTH = 1000;
export const MAX_HEIGHT = 5000;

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

export const CUT_DETAIL = `A canvas holds at most ${MAX_WIDTH} columns and ${MAX_HEIGHT} rows. The rest is left out.`;
