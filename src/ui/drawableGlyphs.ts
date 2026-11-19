/**
 * Which characters some font on this machine can draw at all.
 *
 * The plate's own font says what it has from its character map, which is
 * exact and immediate (see `fontCoverage`). What the rest of the machine
 * can draw is a different question with no file to read: the browser picks
 * a fallback font per character, from any installed font that has it, and
 * a character none of them has comes out as the empty "tofu" box. That is
 * only found out by drawing, which `createGlyphProbe` does.
 *
 * The answer hardly depends on the plate's font -- it is the machine's
 * fonts -- so the catalogue is measured once, in the background, a slice
 * at a time between frames, and the characters nothing draws are kept in
 * local storage under the installed font list they were measured against.
 * Until the measuring is done every character counts as drawable: a box
 * shown for a second is better than a picker that makes you wait.
 */

import { createGlyphProbe, type GlyphProbe } from "@/render/glyphs";
import { DEFAULT_FAMILY } from "@/render/metrics";

const STORAGE_KEY = "ascii-plates.cache.undrawable.v1";

/**
 * How long one slice of measuring may hold the main thread, in
 * milliseconds. Short of a frame, so the pointer keeps up.
 */
const SLICE_MS = 12;

/**
 * Hand the thread back and run `fn` as soon as the browser is done.
 *
 * Not `setTimeout(fn, 0)`: a timer set from inside a timer is clamped to
 * four milliseconds once it has nested a few deep, and a hundred slices
 * of that is half a second of waiting for nothing. A message to oneself
 * has no clamp and still lets paint and input through.
 */
export function yieldThen(fn: () => void): () => void {
  if (typeof MessageChannel === "undefined") {
    const timer = setTimeout(fn, 0);
    return () => {
      clearTimeout(timer);
    };
  }
  const channel = new MessageChannel();
  let cancelled = false;
  channel.port1.onmessage = () => {
    channel.port1.close();
    if (!cancelled) fn();
  };
  channel.port2.postMessage(null);
  return () => {
    cancelled = true;
  };
}

interface Stored {
  key: string;
  undrawable: string[];
}

function load(key: string): Set<string> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const stored = JSON.parse(raw) as Stored;
    return stored.key === key && Array.isArray(stored.undrawable)
      ? new Set(stored.undrawable)
      : null;
  } catch {
    return null;
  }
}

function save(key: string, undrawable: Set<string>): void {
  try {
    const stored: Stored = { key, undrawable: [...undrawable] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Measured again next launch; nothing is lost but a second.
  }
}

type Listener = () => void;

class DrawableGlyphs {
  /** Undefined until first needed; null where drawing cannot tell. */
  private probe: GlyphProbe | null | undefined;
  private key = "";
  private chars = new Set<string>();
  /** The catalogue characters nothing draws, or null while still measuring. */
  private undrawable: Set<string> | null = null;
  private cancel: (() => void) | null = null;
  private readonly listeners = new Set<Listener>();
  /** Bumped whenever an answer changes, for `useSyncExternalStore`. */
  version = 0;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  private getProbe(): GlyphProbe | null {
    if (this.probe === undefined) this.probe = createGlyphProbe(DEFAULT_FAMILY);
    return this.probe;
  }

  /**
   * Know about `chars`, measured against the fonts `key` describes.
   *
   * The same key and characters as last time is nothing to do. A key
   * stored from an earlier launch is taken as it is; otherwise the
   * characters are measured in the background and stored when done.
   */
  measure(key: string, chars: readonly string[]): void {
    if (key === this.key && chars.length === this.chars.size) return;
    this.cancel?.();
    this.cancel = null;
    this.key = key;
    this.chars = new Set(chars);

    const stored = load(key);
    if (stored) {
      this.undrawable = stored;
      this.emit();
      return;
    }

    const probe = this.getProbe();
    if (!probe) {
      // Drawing cannot tell here, so nothing is ruled out.
      this.undrawable = new Set();
      this.emit();
      return;
    }

    this.undrawable = null;
    this.emit();
    const queue = [...this.chars];
    const found = new Set<string>();
    let index = 0;
    const step = () => {
      const start = performance.now();
      while (index < queue.length && performance.now() - start < SLICE_MS) {
        const char = queue[index++]!;
        if (!probe.draws(char)) found.add(char);
      }
      if (index < queue.length) {
        this.cancel = yieldThen(step);
        return;
      }
      this.cancel = null;
      this.undrawable = found;
      save(key, found);
      this.emit();
    };
    this.cancel = yieldThen(step);
  }

  /** Whether the measuring has finished. */
  get ready(): boolean {
    return this.undrawable !== null;
  }

  /**
   * Whether any font on the machine draws `char`.
   *
   * A catalogue character is answered from the measurement. Anything else
   * -- a recent character, one typed in by code point -- is drawn there and
   * then: there are only ever a handful, and the probe remembers them.
   */
  draws(char: string): boolean {
    if (this.chars.has(char)) return this.undrawable === null || !this.undrawable.has(char);
    return this.getProbe()?.draws(char) ?? true;
  }

  /** Forget what was measured, kept and in memory, and measure the same characters again. */
  clear(): void {
    const { key, chars } = this;
    this.reset();
    if (key) this.measure(key, [...chars]);
    else this.emit();
  }

  /** Forget everything, for a test that installs a different machine. */
  reset(): void {
    this.cancel?.();
    this.cancel = null;
    this.probe = undefined;
    this.key = "";
    this.chars = new Set();
    this.undrawable = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing stored.
    }
  }
}

export const drawableGlyphs = new DrawableGlyphs();
