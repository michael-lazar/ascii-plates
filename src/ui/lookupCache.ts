/**
 * Where Character Lookup's index is kept between launches.
 *
 * IndexedDB, which holds binary data without a size cap worth worrying
 * about, works the same in the browser and in Electron, and is shared by
 * every window -- and by the worker that builds the index, which is where
 * it is read and written from. One record, the index as it was built,
 * replaced whenever the key changes, since only the current fonts' index
 * is any use.
 */

import type { IndexChunk } from "@/core/lookup";

const DB_NAME = "ascii-plates.cache.lookup";
const DB_STORE = "index";
const DB_RECORD = "current";

interface StoredIndex {
  key: string;
  chunks: IndexChunk[];
}

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(DB_STORE);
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

/** The index kept under `key`, or null when there is none for it. */
export async function loadIndex(key: string): Promise<IndexChunk[] | null> {
  const db = await open();
  if (!db) return null;
  const stored = await new Promise<StoredIndex | undefined>((resolve) => {
    try {
      const request = db.transaction(DB_STORE).objectStore(DB_STORE).get(DB_RECORD);
      request.onsuccess = () => {
        resolve(request.result as StoredIndex | undefined);
      };
      request.onerror = () => {
        resolve(undefined);
      };
    } catch {
      resolve(undefined);
    }
  });
  db.close();
  return stored?.key === key && Array.isArray(stored.chunks) ? stored.chunks : null;
}

/** Keep `chunks` under `key`, in place of whatever was kept before. */
export async function saveIndex(key: string, chunks: readonly IndexChunk[]): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const record: StoredIndex = { key, chunks: [...chunks] };
      const transaction = db.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).put(record, DB_RECORD);
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onerror = () => {
        resolve();
      };
    } catch {
      // Built again the next time it is wanted; nothing is lost but the seconds.
      resolve();
    }
  });
  db.close();
}

/** Forget what is kept, so the next lookup builds it again. */
export async function clearIndex(): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const transaction = db.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).delete(DB_RECORD);
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onerror = () => {
        resolve();
      };
    } catch {
      resolve();
    }
  });
  db.close();
}
