/**
 * Character Lookup's index: every drawable catalog character, drawn once
 * and measured, kept between launches.
 *
 * Building it means drawing nine thousand characters and working out the
 * frames the shape search compares, which takes seconds, so the drawing is
 * done once per machine rather than once per launch: at the first launch,
 * after the picker has found out which characters the machine can draw at
 * all. The templates are kept (see lookupCache) under the same key that
 * answer is kept under -- the installed fonts -- and only a change to
 * those, or to how templates are drawn, draws them again. Every launch
 * still works out the frames, which are too big to keep; both happen in a
 * worker. Every document window shares the one copy, and a lock keeps two
 * windows opened together from drawing it twice.
 *
 * A lookup opened while that is going searches what has arrived so far,
 * and gets better as the rest does.
 */

import {
  type GlyphTemplate,
  type LookupGlyph,
  prepare,
  type ShadeScale,
  shadeScale,
} from "@/core/lookup";
import { createTemplater, documentSurface } from "@/render/glyphTemplates";
import { yieldThen } from "@/ui/drawableGlyphs";
import { loadTemplates, saveTemplates } from "@/ui/lookupCache";
import type { IndexReply, IndexRequest } from "@/workers/lookupIndex.worker";

/** Bump when templates are drawn or measured differently, so old ones are drawn again. */
const TEMPLATE_VERSION = 2;

const LOCK_NAME = "ascii-plates.lookup";

/** How long one slice of work on the main thread may hold it, in milliseconds. */
const SLICE_MS = 12;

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
  private scaleCache: ShadeScale | null = null;
  private working = false;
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

  /** Whether the index is still arriving. */
  get pending(): boolean {
    return this.working;
  }

  /** The shade field's axes, fitted to what is indexed so far. */
  get shadeScale(): ShadeScale {
    this.scaleCache ??= shadeScale(this.glyphList);
    return this.scaleCache;
  }

  /**
   * Index `chars`, the catalog characters the machine can draw, measured
   * against the fonts `key` describes. The same key as last time is
   * nothing to do.
   */
  prepare(key: string, chars: Chars): void {
    if (key === this.key) return;
    this.key = key;
    this.glyphList = [];
    this.working = true;
    this.emit();
    const kept = `${TEMPLATE_VERSION}:${key}`;
    void withLock(async () => {
      if (this.key !== key) return;
      const done = await this.inWorker(key, kept, chars);
      if (done === "unavailable" && this.key === key) await this.here(key, kept, chars);
      if (this.key === key) {
        this.working = false;
        this.emit();
      }
    });
  }

  private add(glyphs: readonly LookupGlyph[]): void {
    for (const glyph of glyphs) this.glyphList.push(glyph);
    this.emit();
  }

  private inWorker(key: string, kept: string, chars: Chars): Promise<"done" | "unavailable"> {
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
      const stop = (result: "done" | "unavailable") => {
        worker.terminate();
        resolve(result);
      };
      worker.onmessage = (event: MessageEvent<IndexReply>) => {
        const reply = event.data;
        if (this.key !== key) stop("done");
        else if (reply.kind === "batch") this.add(reply.glyphs);
        else if (reply.kind === "finished") stop("done");
        else stop("unavailable");
      };
      worker.onerror = () => {
        // Whatever arrived before it failed is thrown away and done again here.
        this.glyphList = [];
        stop("unavailable");
      };
      const request: IndexRequest = {
        key: kept,
        chars: chars.map(([char, width]) => [char, width]),
      };
      worker.postMessage(request);
    });
  }

  /**
   * The same work on the main thread, a slice at a time, for a browser
   * whose workers cannot draw text. Slow, and only ever the fallback.
   */
  private async here(key: string, kept: string, chars: Chars): Promise<void> {
    const loaded = await loadTemplates(kept);
    const templater = loaded ? null : createTemplater(documentSurface);
    if (!loaded && !templater) return;
    const built: GlyphTemplate[] = [];
    let index = 0;
    await new Promise<void>((resolve) => {
      const step = () => {
        if (this.key !== key) {
          resolve();
          return;
        }
        const start = performance.now();
        const batch: LookupGlyph[] = [];
        const total = loaded ? loaded.length : chars.length;
        while (index < total && performance.now() - start < SLICE_MS) {
          let template: GlyphTemplate | null;
          if (loaded) {
            template = loaded[index++]!;
          } else {
            const [char, width] = chars[index++]!;
            template = templater?.(char, width) ?? null;
            if (template) built.push(template);
          }
          if (template) batch.push(prepare(template));
        }
        this.add(batch);
        if (index < total) yieldThen(step);
        else resolve();
      };
      yieldThen(step);
    });
    if (!loaded && this.key === key) await saveTemplates(kept, built);
  }
}

export const lookupIndex = new LookupIndex();
