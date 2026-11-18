/**
 * Character Lookup's index: every drawable catalog character, drawn once
 * and measured, kept between launches.
 *
 * Building it means drawing nine thousand characters, which takes a few
 * seconds, so it is done once per machine rather than once per launch:
 * at the first launch, in a worker, after the picker has found out which
 * characters the machine can draw at all. The result is kept in IndexedDB
 * under the same key that answer is kept under -- the installed fonts --
 * and only a change to those, or to how templates are drawn, builds it
 * again. Every document window shares the one copy, and a lock keeps two
 * windows opened together from building it twice.
 *
 * A lookup opened while the build is going searches what has been drawn
 * so far, and gets better as the rest arrives.
 */

import {
  CELL_COLUMNS,
  CELL_ROWS,
  type GlyphTemplate,
  type LookupGlyph,
  packBits,
  prepare,
  SHAPE_SIDE,
  type ShadeScale,
  shadeScale,
  unpackBits,
} from "@/core/lookup";
import { createTemplater, documentSurface } from "@/render/glyphTemplates";
import { yieldThen } from "@/ui/drawableGlyphs";
import type { BuildReply, BuildRequest } from "@/workers/lookupIndex.worker";

/** Bump when templates are drawn or measured differently, so old ones are rebuilt. */
const TEMPLATE_VERSION = 1;

const DB_NAME = "ascii-plates.lookup";
const DB_STORE = "index";
const DB_RECORD = "current";
const LOCK_NAME = "ascii-plates.lookup";

/** How long one slice of building on the main thread may hold it, in milliseconds. */
const SLICE_MS = 12;

/** A template as kept: the bitmaps packed eight cells to a byte. */
interface StoredTemplate extends Omit<GlyphTemplate, "cell" | "shape"> {
  cell: Uint8Array;
  shape: Uint8Array;
}

interface StoredIndex {
  key: string;
  templates: StoredTemplate[];
}

function pack(template: GlyphTemplate): StoredTemplate {
  return { ...template, cell: packBits(template.cell), shape: packBits(template.shape) };
}

function unpack(stored: StoredTemplate): GlyphTemplate {
  return {
    ...stored,
    cell: unpackBits(stored.cell, CELL_COLUMNS * stored.width * CELL_ROWS),
    shape: unpackBits(stored.shape, SHAPE_SIDE * SHAPE_SIDE),
  };
}

// ------------------------------------------------------------- the store

function openDatabase(): Promise<IDBDatabase | null> {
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

async function load(key: string): Promise<GlyphTemplate[] | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const request = db.transaction(DB_STORE).objectStore(DB_STORE).get(DB_RECORD);
      request.onsuccess = () => {
        const stored = request.result as StoredIndex | undefined;
        resolve(stored?.key === key ? stored.templates.map(unpack) : null);
        db.close();
      };
      request.onerror = () => {
        resolve(null);
        db.close();
      };
    } catch {
      resolve(null);
      db.close();
    }
  });
}

async function save(key: string, templates: readonly GlyphTemplate[]): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const record: StoredIndex = { key, templates: templates.map(pack) };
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

/** Run `fn` holding the build lock where the browser has locks, and straight away where not. */
function withLock(fn: () => Promise<void>): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? locks.request(LOCK_NAME, fn) : fn();
}

// ------------------------------------------------------------- the index

type Listener = () => void;

class LookupIndex {
  private key = "";
  private glyphList: LookupGlyph[] = [];
  private scaleCache: ShadeScale | null = null;
  private building = false;
  private readonly listeners = new Set<Listener>();
  /** Bumped whenever the index changes, for `useSyncExternalStore`. */
  version = 0;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    this.scaleCache = null;
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /** Everything indexed so far. */
  get glyphs(): readonly LookupGlyph[] {
    return this.glyphList;
  }

  /** Whether the index is still being drawn. */
  get pending(): boolean {
    return this.building;
  }

  /** The shade field's axes, fitted to what is indexed so far. */
  get shadeScale(): ShadeScale {
    this.scaleCache ??= shadeScale(this.glyphList);
    return this.scaleCache;
  }

  /**
   * Index `chars`, the catalog characters the machine can draw, measured
   * against the fonts `key` describes. The same key as last time is
   * nothing to do; one kept from an earlier launch is loaded as it is.
   */
  prepare(key: string, chars: ReadonlyArray<readonly [string, 1 | 2]>): void {
    if (key === this.key) return;
    this.key = key;
    this.glyphList = [];
    this.building = true;
    this.emit();
    const stored = `${TEMPLATE_VERSION}:${key}`;
    void withLock(async () => {
      if (this.key !== key) return;
      const kept = await load(stored);
      if (this.key !== key) return;
      if (kept) {
        this.add(kept);
      } else {
        const built = await this.build(key, chars);
        if (built && this.key === key) await save(stored, built);
      }
      if (this.key === key) {
        this.building = false;
        this.emit();
      }
    });
  }

  private add(templates: readonly GlyphTemplate[]): void {
    for (const template of templates) this.glyphList.push(prepare(template));
    this.emit();
  }

  /** Draw the index, in a worker where one can draw, here where not. */
  private build(
    key: string,
    chars: ReadonlyArray<readonly [string, 1 | 2]>,
  ): Promise<GlyphTemplate[] | null> {
    return this.buildInWorker(key, chars).then((built) =>
      built === "unavailable" ? this.buildHere(key, chars) : built,
    );
  }

  private buildInWorker(
    key: string,
    chars: ReadonlyArray<readonly [string, 1 | 2]>,
  ): Promise<GlyphTemplate[] | null | "unavailable"> {
    let worker: Worker;
    try {
      if (typeof Worker === "undefined") return Promise.resolve("unavailable");
      worker = new Worker(new URL("../workers/lookupIndex.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      return Promise.resolve("unavailable");
    }
    return new Promise((resolve) => {
      const built: GlyphTemplate[] = [];
      worker.onmessage = (event: MessageEvent<BuildReply>) => {
        const reply = event.data;
        if (this.key !== key) {
          worker.terminate();
          resolve(null);
          return;
        }
        if (reply.kind === "unavailable") {
          worker.terminate();
          resolve("unavailable");
        } else if (reply.kind === "batch") {
          built.push(...reply.templates);
          this.add(reply.templates);
        } else {
          worker.terminate();
          resolve(built);
        }
      };
      worker.onerror = () => {
        worker.terminate();
        this.glyphList = [];
        resolve("unavailable");
      };
      const request: BuildRequest = { chars: chars.map(([char, width]) => [char, width]) };
      worker.postMessage(request);
    });
  }

  private buildHere(
    key: string,
    chars: ReadonlyArray<readonly [string, 1 | 2]>,
  ): Promise<GlyphTemplate[] | null> {
    const templater = createTemplater(documentSurface);
    if (!templater) return Promise.resolve([]);
    return new Promise((resolve) => {
      const built: GlyphTemplate[] = [];
      let index = 0;
      const step = () => {
        if (this.key !== key) {
          resolve(null);
          return;
        }
        const start = performance.now();
        const batch: GlyphTemplate[] = [];
        while (index < chars.length && performance.now() - start < SLICE_MS) {
          const [char, width] = chars[index++]!;
          const template = templater(char, width);
          if (template) batch.push(template);
        }
        built.push(...batch);
        this.add(batch);
        if (index < chars.length) yieldThen(step);
        else resolve(built);
      };
      yieldThen(step);
    });
  }
}

export const lookupIndex = new LookupIndex();
