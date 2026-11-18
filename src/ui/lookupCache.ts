/**
 * Where Character Lookup's templates are kept between launches.
 *
 * IndexedDB, which holds binary data without a size cap worth worrying
 * about, works the same in the browser and in Electron, and is shared by
 * every window -- and by the worker that builds the index, which is where
 * this is read and written from. One record, replaced whenever the key
 * changes, since only the current fonts' templates are any use.
 */

import {
  CELL_COLUMNS,
  CELL_ROWS,
  type GlyphTemplate,
  packLevels,
  SHAPE_SIDE,
  unpackLevels,
} from "@/core/lookup";

const DB_NAME = "ascii-plates.lookup";
const DB_STORE = "index";
const DB_RECORD = "current";

/** A template as kept: its levels packed two cells to a byte. */
interface StoredTemplate extends Omit<GlyphTemplate, "cell" | "shape"> {
  cell: Uint8Array;
  shape: Uint8Array;
}

interface StoredIndex {
  key: string;
  templates: StoredTemplate[];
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

/** The templates kept under `key`, or null when there are none for it. */
export async function loadTemplates(key: string): Promise<GlyphTemplate[] | null> {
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
  if (stored?.key !== key) return null;
  return stored.templates.map((t) => ({
    ...t,
    cell: unpackLevels(t.cell, CELL_COLUMNS * t.width * CELL_ROWS),
    shape: unpackLevels(t.shape, SHAPE_SIDE * SHAPE_SIDE),
  }));
}

/** Keep `templates` under `key`, in place of whatever was kept before. */
export async function saveTemplates(
  key: string,
  templates: readonly GlyphTemplate[],
): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const record: StoredIndex = {
        key,
        templates: templates.map((t) => ({
          ...t,
          cell: packLevels(t.cell),
          shape: packLevels(t.shape),
        })),
      };
      const transaction = db.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).put(record, DB_RECORD);
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onerror = () => {
        resolve();
      };
    } catch {
      // Built again next launch; nothing is lost but the seconds.
      resolve();
    }
  });
  db.close();
}

/** Forget what is kept, so the next launch builds it again. */
export async function clearTemplates(): Promise<void> {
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
