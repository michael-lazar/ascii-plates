/**
 * The last session: whether to reopen it, and which documents it had open.
 *
 * Kept by the main process, in the data folder beside the window's size,
 * because only the main process sees the app quit and start. The setting
 * is in Settings, on the General tab, as Reopen documents from last
 * session; the page asks for it and sends it back through the bridge.
 *
 * Only documents with a file are kept. One that was never saved has
 * nothing to reopen it from: quitting asked about it, and it was either
 * saved, and so has a file, or let go. Unsaved changes to a file are the
 * same: the question came first. A crash is the recovery copies' business,
 * not this file's, which is why the list is emptied once it is read.
 *
 * Read and written whole and synchronously: it is a few paths, and it is
 * written as the app goes, when there is no later to wait for.
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface Session {
  /** Whether the next launch reopens `documents`. */
  reopen: boolean;
  /** The files open when the app last quit, in the order their windows closed. */
  documents: string[];
  /**
   * Whether the agent bridge listens: Allow control from other programs, in
   * Settings. Kept here with the other setting the main process has to
   * know before any page has loaded. Off unless turned on.
   */
  agent: boolean;
}

const FILE = "session.json";

/** On unless turned off, as a Mac does with the windows an app had open. */
export const DEFAULT_SESSION: Session = { reopen: true, documents: [], agent: false };

function sessionPath(folder: string): string {
  return path.join(folder, FILE);
}

/** The session as last written. A missing or unreadable file is the default. */
export function readSession(folder: string): Session {
  try {
    const parsed: unknown = JSON.parse(readFileSync(sessionPath(folder), "utf8"));
    if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_SESSION };
    const obj = parsed as Record<string, unknown>;
    return {
      reopen: typeof obj.reopen === "boolean" ? obj.reopen : DEFAULT_SESSION.reopen,
      documents: Array.isArray(obj.documents)
        ? obj.documents.filter((entry): entry is string => typeof entry === "string")
        : [],
      agent: obj.agent === true,
    };
  } catch {
    return { ...DEFAULT_SESSION, documents: [] };
  }
}

export function writeSession(folder: string, session: Session): void {
  try {
    writeFileSync(sessionPath(folder), JSON.stringify(session));
  } catch {
    // A read-only or full disk should not stop the app quitting.
  }
}
