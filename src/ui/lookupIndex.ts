/**
 * Character Lookup's index: every catalog character this machine can draw,
 * measured for the search, built once and kept.
 *
 * Nothing happens until Character Lookup is first opened. Then the index
 * is read back whole if it was kept under the same key -- the installed
 * fonts, the Unicode version and the index's own format -- and built
 * otherwise, which takes seconds: every character drawn and measured, in
 * a worker, the window showing how far along it is and searching what has
 * arrived so far. Built, it is kept, and is not built again until one of
 * those changes or the cached data is cleared from the Help menu.
 *
 * Each document window has its own copy in memory. A lock keeps two
 * windows opened together from building it twice: the second waits, then
 * reads what the first kept.
 */

import { type LookupGlyph, unpackChunk } from "@/core/lookup";
import { clearIndex } from "@/ui/lookupCache";
import type { IndexReply, IndexRequest } from "@/workers/lookupIndex.worker";

/** Bump when what the index holds or how it is measured changes, so a kept one is built again. */
const INDEX_FORMAT = 3;

const LOCK_NAME = "ascii-plates.lookup";

/** Where the index is: not asked for yet, being read back or built, ready, or not to be had here. */
export type IndexPhase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "building"; done: number; total: number }
  | { kind: "ready" }
  | { kind: "unavailable" };

type Chars = ReadonlyArray<readonly [string, 1 | 2]>;

/** Run `fn` holding the lock where the browser has locks, and straight away where not. */
function withLock(fn: () => Promise<void>): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? locks.request(LOCK_NAME, fn) : fn();
}

type Listener = () => void;

class LookupIndex {
  private key = "";
  private glyphList: LookupGlyph[] = [];
  /** Ends the worker at work, if one is, and lets go of the lock. */
  private cancel: (() => void) | null = null;
  private readonly listeners = new Set<Listener>();
  phase: IndexPhase = { kind: "idle" };
  /** Bumped whenever the index changes, for `useSyncExternalStore`. */
  version = 0;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private set(phase: IndexPhase): void {
    this.phase = phase;
    this.version++;
    for (const listener of this.listeners) listener();
  }

  /** Everything indexed so far. */
  get glyphs(): readonly LookupGlyph[] {
    return this.glyphList;
  }

  /**
   * Have the index for `chars`, the catalog's characters, measured against
   * the fonts and catalog `key` describes. The same key again is nothing
   * to do.
   */
  open(key: string, chars: Chars): void {
    const kept = `${INDEX_FORMAT}:${key}`;
    if (kept === this.key) return;
    this.stop();
    this.key = kept;
    this.glyphList = [];
    this.set({ kind: "loading" });
    void withLock(() => this.fetch(kept, chars));
  }

  /** Forget the index, kept and in memory; the window builds it again when it next wants it. */
  async clear(): Promise<void> {
    this.stop();
    this.key = "";
    this.glyphList = [];
    await clearIndex();
    this.set({ kind: "idle" });
  }

  private stop(): void {
    this.cancel?.();
  }

  /** Read or build the index under `key` in the worker, until it is done or no longer wanted. */
  private fetch(key: string, chars: Chars): Promise<void> {
    if (this.key !== key) return Promise.resolve();
    let worker: Worker;
    try {
      worker = new Worker(new URL("../workers/lookupIndex.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      this.set({ kind: "unavailable" });
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const end = (phase: IndexPhase | null) => {
        worker.terminate();
        if (this.cancel === cancel) this.cancel = null;
        if (phase && this.key === key) this.set(phase);
        resolve();
      };
      const cancel = () => {
        end(null);
      };
      this.cancel = cancel;
      worker.onmessage = (event: MessageEvent<IndexReply>) => {
        const reply = event.data;
        if (this.key !== key) {
          end(null);
        } else if (reply.kind === "chunk") {
          for (const glyph of unpackChunk(reply.chunk)) this.glyphList.push(glyph);
          this.set(
            reply.built
              ? { kind: "building", done: reply.done, total: reply.total }
              : { kind: "loading" },
          );
        } else {
          end(reply.kind === "finished" ? { kind: "ready" } : { kind: "unavailable" });
        }
      };
      worker.onerror = () => {
        end({ kind: "unavailable" });
      };
      const request: IndexRequest = { key, chars: chars.map(([char, width]) => [char, width]) };
      worker.postMessage(request);
    });
  }
}

export const lookupIndex = new LookupIndex();
