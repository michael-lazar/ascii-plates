/**
 * The browser's kept copy of the open document.
 *
 * The browser keeps a copy of the open document as it changes, in
 * IndexedDB, and the page reopens it when it is next loaded: after a
 * reload, a crash or a closed tab. Unlike the desktop's recovery copy it
 * is kept once the document is saved, and once the tab is closed, since a
 * page cannot tell Leave in the browser's warning from a crash, and coming
 * back to the work is the point. New and Open replace it. A new document
 * nothing has been done to is not kept.
 *
 * Each tab keeps its own copy, under an id held in sessionStorage, which
 * survives a reload of that tab. A Web Lock held for the page's life says
 * which copies are open in a tab now. A page with no copy of its own, or
 * one whose copy another tab holds (a duplicated tab), takes the newest
 * copy no tab holds, and starts empty when there is none.
 *
 * A change made in the moments before the page is left would be lost
 * with the page if it waited for IndexedDB, so that one copy goes into
 * localStorage, which is written at once, and the next load moves it
 * across.
 *
 * In Chromium the copy holds the file the document was opened from or
 * saved to as well, so Save still writes there after a reload.
 *
 * What the tab was in the middle of -- the tool, the view, what was shown
 * and hidden -- is kept beside the tab's id in sessionStorage, and put
 * back when the tab's own copy is: after a reload, and not in a tab that
 * took up a copy another left. See tabSession.ts.
 */

import { useEffect } from "react";
import { deserializePlate } from "@/core/format";
import type { Plate } from "@/core/plate";
import { randomId } from "@/core/randomId";
import type { EditorStore } from "@/state/store";
import { readSession, SESSION_KEY, sameSession, sessionOf } from "@/state/tabSession";
import { keepCopies } from "@/ui/autosave";
import { hasSavedFile, restoreSavedFile, savedFileHandle } from "@/ui/files";

/** A copy as it is kept. */
export interface KeptCopy {
  /** The tab it belongs to. */
  id: string;
  fileName: string;
  plate: string;
  dirty: boolean;
  keptAt: number;
  /** The file in Chromium, or null. */
  file: FileSystemFileHandle | null;
}

/** Where the copies are kept: IndexedDB in a browser, a map in a test. */
export interface CopyShelf {
  all(): Promise<KeptCopy[]>;
  /** Keep a copy. False when the browser would not. */
  put(copy: KeptCopy): Promise<boolean>;
  /** Keep a copy before returning, for a page being left. False when the browser would not. */
  putNow(copy: KeptCopy): boolean;
  remove(id: string): Promise<void>;
}

/** What the kept copy needs from the browser, given apart so a test can stand in. */
export interface CopyPlace {
  shelf: CopyShelf;
  /**
   * Hold a tab's copy for the page's life. False when another tab holds
   * it, or, where the browser cannot tell, when it is not the tab's `own`.
   */
  claim(id: string, own: boolean): Promise<boolean>;
  session: Pick<Storage, "getItem" | "setItem"> | null;
}

const DB_NAME = "ascii-plates.documents";
const DB_STORE = "copies";
const TAB_KEY = "ascii-plates.tab";
const LOCK_PREFIX = "ascii-plates.copy.";
const LEAVING_PREFIX = "ascii-plates.leaving.";

/** A copy written as the page was left: as kept, but with no file, which will not go into text. */
type LeavingCopy = Omit<KeptCopy, "file"> & { hasFile: boolean };

function openShelf(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(DB_STORE, { keyPath: "id" });
      };
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

/**
 * The copies in IndexedDB. A browser that will not keep them -- storage
 * turned off, or full -- loses only the copy, so every failure is quiet.
 *
 * Once the database is open, a request is made at once rather than a
 * promise later: one made as the page goes is then under way before the
 * page has gone. Made in order, they land in order, since IndexedDB runs
 * a store's writes in the order they were begun.
 *
 * A request counts once its transaction has committed, not when the
 * request itself succeeds: a full disk refuses a write only at the
 * commit, after the request has succeeded, and a copy counted as kept
 * then would let the page be left without the warning.
 *
 * Exported, with the database given, for the tests.
 */
export function indexedShelf(
  local: Storage | null,
  openDatabase: () => Promise<IDBDatabase | null> = openShelf,
): CopyShelf {
  let open: IDBDatabase | null = null;
  const ready = openDatabase().then((db) => {
    open = db;
    return db;
  });
  const request = <T>(
    mode: IDBTransactionMode,
    use: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T | undefined> => {
    const start = (db: IDBDatabase | null) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) {
          resolve(undefined);
          return;
        }
        try {
          const transaction = db.transaction(DB_STORE, mode);
          const made = use(transaction.objectStore(DB_STORE));
          transaction.oncomplete = () => {
            resolve(made.result);
          };
          // A failed request aborts its transaction, and so does a failed
          // commit: either way nothing was kept.
          transaction.onabort = () => {
            resolve(undefined);
          };
          transaction.onerror = () => {
            resolve(undefined);
          };
        } catch {
          resolve(undefined);
        }
      });
    return open ? start(open) : ready.then(start);
  };
  const put = async (copy: KeptCopy) => {
    if ((await request("readwrite", (store) => store.put(copy))) !== undefined) return true;
    // A file that will not go into storage leaves the rest of the copy.
    if (!copy.file) return false;
    return (
      (await request("readwrite", (store) => store.put({ ...copy, file: null }))) !== undefined
    );
  };
  return {
    all: async () => {
      const kept = ((await request("readonly", (store) => store.getAll())) ?? []) as KeptCopy[];
      const byId = new Map(kept.map((copy) => [copy.id, copy]));
      for (const copy of takeLeaving(local, kept)) {
        await put(copy);
        byId.set(copy.id, copy);
      }
      return [...byId.values()];
    },
    put,
    // IndexedDB is cut off with the page, so a page being left keeps its
    // copy in localStorage, which is written at once, for the next load to
    // move across. A plate too big for it is left to the last copy.
    putNow: (copy) => {
      const { file, ...rest } = copy;
      const leaving: LeavingCopy = { ...rest, hasFile: file !== null };
      if (!local) return false;
      try {
        local.setItem(`${LEAVING_PREFIX}${copy.id}`, JSON.stringify(leaving));
        return true;
      } catch {
        // Too big, or storage is off.
        return false;
      }
    },
    remove: async (id) => {
      local?.removeItem(`${LEAVING_PREFIX}${id}`);
      await request("readwrite", (store) => store.delete(id));
    },
  };
}

/**
 * Take the copies written as pages were left out of localStorage: those
 * newer than the copy they follow, each with that copy's file where it
 * still had one.
 */
function takeLeaving(local: Storage | null, kept: readonly KeptCopy[]): KeptCopy[] {
  if (!local) return [];
  const keys: string[] = [];
  for (let index = 0; index < local.length; index++) {
    const key = local.key(index);
    if (key?.startsWith(LEAVING_PREFIX)) keys.push(key);
  }
  const found: KeptCopy[] = [];
  for (const key of keys) {
    try {
      const { hasFile, ...leaving } = JSON.parse(local.getItem(key) ?? "") as LeavingCopy;
      const before = kept.find((copy) => copy.id === leaving.id);
      if (!before || before.keptAt <= leaving.keptAt) {
        found.push({ ...leaving, file: hasFile ? (before?.file ?? null) : null });
      }
    } catch {
      // Damaged: the copy before it stands.
    }
    local.removeItem(key);
  }
  return found;
}

/**
 * Hold a lock for the page's life, where the browser has Web Locks.
 *
 * Where it has none -- plain http, which is not a secure context -- there
 * is no telling which copies are open in other tabs. The tab's own copy,
 * named in its sessionStorage, is taken as its own, so a reload still
 * comes back to it; any other might be open in a tab, and taking it would
 * leave two tabs writing over one copy, so none is.
 */
function claimLock(id: string, own: boolean): Promise<boolean> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return Promise.resolve(own);
  return new Promise((resolve) => {
    locks
      .request(`${LOCK_PREFIX}${id}`, { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        // Never settled, so the lock is let go only when the page goes.
        return lock ? new Promise<void>(() => {}) : undefined;
      })
      .catch(() => {
        resolve(own);
      });
  });
}

function webStorage(kind: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return typeof window === "undefined" ? null : window[kind];
  } catch {
    return null;
  }
}

/** The browser's own places to keep the copy. */
export function browserPlace(): CopyPlace {
  return {
    shelf: indexedShelf(webStorage("localStorage")),
    claim: claimLock,
    session: webStorage("sessionStorage"),
  };
}

/**
 * Whether there is nothing worth keeping: a new document, untouched, and
 * never saved.
 */
function blank(store: EditorStore): boolean {
  const { fileName, dirty } = store.getState();
  return fileName === "Untitled" && !dirty && !store.canUndo && !hasSavedFile();
}

/**
 * Find this tab's copy, hold it, and reopen it. Returns the id this tab
 * keeps its copy under from now on.
 */
export async function reopenKeptCopy(store: EditorStore, place: CopyPlace): Promise<string> {
  const copies = await place.shelf.all().catch(() => [] as KeptCopy[]);
  const own = place.session?.getItem(TAB_KEY) ?? null;
  let id: string | null = null;
  let copy: KeptCopy | null = null;
  if (own && (await place.claim(own, true))) {
    id = own;
    copy = copies.find((kept) => kept.id === own) ?? null;
  } else {
    const newestFirst = [...copies].sort((a, b) => b.keptAt - a.keptAt);
    for (const kept of newestFirst) {
      if (kept.id !== own && (await place.claim(kept.id, false))) {
        id = kept.id;
        copy = kept;
        break;
      }
    }
  }
  if (!id) {
    id = randomId();
    await place.claim(id, true);
  }
  try {
    place.session?.setItem(TAB_KEY, id);
  } catch {
    // Without it a reload takes the newest copy no tab holds, which is this one.
  }
  // Work begun while the copy was being found is not thrown away for it.
  if (blank(store)) {
    if (copy) reopen(store, copy, place.shelf);
    // Only in the tab the session was kept in: a copy taken up from a
    // closed tab starts as a new window does.
    if (id === own) restoreSession(store, place.session);
  }
  return id;
}

/** Put back what this tab was in the middle of, when it kept anything. */
function restoreSession(store: EditorStore, storage: CopyPlace["session"]): void {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(SESSION_KEY) ?? null;
  } catch {
    // Storage is off: the tab starts over.
  }
  const session = readSession(raw, sessionOf(store.getState()));
  if (session) store.restoreSession(session);
}

/** How long after the last change the session is written. */
export const SESSION_IDLE_MS = 300;

/**
 * Keep what the tab is in the middle of until the returned function is
 * called: a moment after it changes, and as the page is left.
 */
export function keepSession(store: EditorStore, storage: CopyPlace["session"]): () => void {
  if (!storage) return () => {};
  let written = sessionOf(store.getState());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const write = () => {
    clearTimeout(timer);
    timer = undefined;
    const session = sessionOf(store.getState());
    if (sameSession(session, written)) return;
    written = session;
    try {
      storage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Storage is off or full: the next reload starts over.
    }
  };
  const unsubscribe = store.subscribe(() => {
    if (timer !== undefined || sameSession(sessionOf(store.getState()), written)) return;
    timer = setTimeout(write, SESSION_IDLE_MS);
  });
  window.addEventListener("pagehide", write);
  return () => {
    unsubscribe();
    clearTimeout(timer);
    window.removeEventListener("pagehide", write);
  };
}

function reopen(store: EditorStore, copy: KeptCopy, shelf: CopyShelf): void {
  let plate: Plate;
  try {
    plate = deserializePlate(copy.plate);
  } catch {
    void shelf.remove(copy.id);
    store.setMessage(
      `Could not reopen ${copy.fileName}. Its copy in browser storage is damaged or from a newer version.`,
    );
    return;
  }
  const message = `Reopened ${copy.fileName} from browser storage`;
  if (copy.dirty) {
    store.restorePlate(plate, copy.fileName, null, message);
  } else {
    store.openPlate(plate, copy.fileName, null);
    store.setMessage(message);
  }
  restoreSavedFile(copy.file);
}

/** Keep a copy now and say whether it is kept, while the document is being kept. */
let leaveKept: (() => boolean) | null = null;

/**
 * Keep the document in the browser under `id` until the returned function
 * is called.
 */
export function keepInBrowser(store: EditorStore, id: string, shelf: CopyShelf): () => void {
  // Whether the last copy written went into storage.
  let stored = true;
  const copyOf = (fileName: string, dirty: boolean, plate: string): KeptCopy => ({
    id,
    fileName,
    plate,
    dirty,
    keptAt: Date.now(),
    file: savedFileHandle(),
  });
  const copies = keepCopies(store, {
    keyOf: (state) => (blank(store) ? null : `${state.revision} ${state.dirty} ${state.fileName}`),
    write: ({ fileName, dirty, plate }) => {
      void shelf.put(copyOf(fileName, dirty, plate)).then((kept) => {
        stored = kept;
      });
    },
    writeNow: ({ fileName, dirty, plate }) => {
      stored = shelf.putNow(copyOf(fileName, dirty, plate));
      return stored;
    },
    clear: () => {
      void shelf.remove(id);
    },
  });
  const leave = () => copies.leave() && stored;
  leaveKept = leave;
  return () => {
    copies.stop();
    if (leaveKept === leave) leaveKept = null;
  };
}

/**
 * Keep what is due of the document, for a page being left, and say whether
 * the browser has all of it: false when the copy could not be written, or
 * the document is not being kept yet.
 */
export function keptBeforeLeaving(): boolean {
  return leaveKept?.() ?? false;
}

/** The page's copy, found once however many times the editor is mounted. */
let found: Promise<{ id: string; place: CopyPlace }> | null = null;

/** Reopen the browser's kept copy on load, and keep the document from then on. */
export function useKeptCopy(store: EditorStore): void {
  useEffect(() => {
    if (window.asciiPlates) return;
    found ??= (async () => {
      const place = browserPlace();
      return { id: await reopenKeptCopy(store, place), place };
    })();
    let stop: (() => void) | null = null;
    let unmounted = false;
    void found.then(({ id, place }) => {
      if (unmounted) return;
      const stopCopies = keepInBrowser(store, id, place.shelf);
      const stopSession = keepSession(store, place.session);
      stop = () => {
        stopCopies();
        stopSession();
      };
    });
    return () => {
      unmounted = true;
      stop?.();
    };
  }, [store]);
}
