/**
 * Keeping a copy of the open document as it changes.
 *
 * The desktop sends its copy to the host, which keeps it in case of a
 * crash; the browser keeps its own in IndexedDB, to reopen when the page
 * is next loaded. Both are written on the same schedule, from here.
 */

import { serializePlate, serializePlateInSteps } from "@/core/format";
import type { EditorStore } from "@/state/store";
import type { EditorState } from "@/state/types";

/** How long after the last change the copy is written. */
export const AUTOSAVE_IDLE_MS = 2_000;

/** The most the copy falls behind while changes keep coming. */
export const AUTOSAVE_MAX_MS = 30_000;

/** The longest one slice of writing the copy holds the editor up. */
export const AUTOSAVE_SLICE_MS = 8;

/** A copy of the document, as written. */
export interface DocumentCopy {
  fileName: string;
  filePath: string | null;
  dirty: boolean;
  /** The plate, as serialized for a save. */
  plate: string;
}

/** Where the copies go, and what is worth one. */
export interface CopyKeeper {
  /**
   * What a copy of the document as it stands would be of. A new key means
   * a new copy is due; null means there is nothing to keep.
   */
  keyOf(state: EditorState): string | null;
  write(copy: DocumentCopy): void;
  /** Called when there stops being anything to keep. */
  clear(): void;
  /**
   * Keep a copy that is due before this returns, when the page is being
   * left -- a reload, a closed tab -- since anything begun later is cut
   * off with the page. False when it could not be kept. Not for the
   * desktop, whose host deletes the copy as the window closes.
   */
  writeNow?(copy: DocumentCopy): boolean;
}

/** Copies being kept. */
export interface KeptCopies {
  stop(): void;
  /**
   * Keep a copy that is due now, for a page being left. False when one was
   * due and could not be kept.
   */
  leave(): boolean;
}

/**
 * Keep copies of the document until the returned function is called.
 *
 * Written a moment after editing stops, and while it does not stop, at
 * least every half minute, and only when the key has changed since the
 * last copy: a stroke still under way has not changed the document, so it
 * is not copied until it is finished.
 *
 * A block lifted and not yet set down is out of the plate, so the copy is
 * of the plate with the block landed where it is (`settledPlate`), and
 * carrying the block is a change worth a copy.
 *
 * A large plate takes the best part of a second to write, so the copy is
 * written a slice at a time, with the editor free in between. A change
 * part-way through drops it, since the text would be of no one moment,
 * and the next pause starts again. The half-minute copy is the exception:
 * editing that never pauses would never let a sliced one finish, so that
 * one is written in one go.
 */
export function keepCopies(store: EditorStore, keeper: CopyKeeper): KeptCopies {
  const keyOf = (state: EditorState): string | null => {
    const key = keeper.keyOf(state);
    const at = state.floating?.at;
    return key === null || !at ? key : `${key} @${at.x},${at.y}`;
  };
  let written: string | null = null;
  let kept = keyOf(store.getState()) !== null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let behindSince: number | null = null;
  let job: {
    key: string;
    fileName: string;
    filePath: string | null;
    dirty: boolean;
    steps: Generator<void, string>;
  } | null = null;

  const run = (budget: number) => {
    timer = undefined;
    const current = job;
    if (!current) return;
    const until = performance.now() + budget;
    let step = current.steps.next();
    while (!step.done && performance.now() < until) step = current.steps.next();
    if (!step.done) {
      timer = setTimeout(() => {
        run(AUTOSAVE_SLICE_MS);
      }, 0);
      return;
    }
    job = null;
    written = current.key;
    behindSince = null;
    keeper.write({
      fileName: current.fileName,
      filePath: current.filePath,
      dirty: current.dirty,
      plate: step.value,
    });
  };

  const write = (overdue: boolean) => {
    const state = store.getState();
    timer = undefined;
    const key = keyOf(state);
    if (key === null || key === written) return;
    const { fileName, filePath, dirty } = state;
    job = { key, fileName, filePath, dirty, steps: serializePlateInSteps(store.settledPlate()) };
    run(overdue ? Number.POSITIVE_INFINITY : AUTOSAVE_SLICE_MS);
  };

  const changed = () => {
    const key = keyOf(store.getState());
    if (key === null) {
      // Saved, reverted, or another document opened: nothing to copy,
      // and the next change starts the count afresh.
      clearTimeout(timer);
      timer = undefined;
      job = null;
      behindSince = null;
      written = null;
      if (kept) keeper.clear();
      kept = false;
      return;
    }
    kept = true;
    if (key === written || key === job?.key) return;
    // Changed under a copy being written: that copy is of nothing now.
    job = null;
    const now = Date.now();
    behindSince ??= now;
    clearTimeout(timer);
    const due = AUTOSAVE_MAX_MS - (now - behindSince);
    timer = setTimeout(
      () => {
        write(due <= AUTOSAVE_IDLE_MS);
      },
      Math.max(0, Math.min(AUTOSAVE_IDLE_MS, due)),
    );
  };
  const unsubscribe = store.subscribe(changed);
  // A change made before keeping began is due a copy as much as one after.
  if (kept) changed();

  const leave = (): boolean => {
    if (timer === undefined && !job) return true;
    const state = store.getState();
    const key = keyOf(state);
    if (key === null || key === written) return true;
    const { fileName, filePath, dirty } = state;
    const plate = serializePlate(store.settledPlate());
    if (!keeper.writeNow?.({ fileName, filePath, dirty, plate })) return false;
    clearTimeout(timer);
    timer = undefined;
    job = null;
    behindSince = null;
    written = key;
    return true;
  };
  const leaving = () => {
    leave();
  };
  if (keeper.writeNow) window.addEventListener("pagehide", leaving);

  return {
    stop: () => {
      unsubscribe();
      clearTimeout(timer);
      if (keeper.writeNow) window.removeEventListener("pagehide", leaving);
    },
    leave,
  };
}
