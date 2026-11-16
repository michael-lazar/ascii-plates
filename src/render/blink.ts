/**
 * The clock every blinking cell keeps time by.
 *
 * One clock, read off the wall rather than started by anything, so the
 * canvas, the preview window and any other window of the app all turn on
 * the same frame: two views of one plate never blink out of step. The
 * text cursor keeps a timer of its own at the same rate, restarted lit
 * whenever it moves. On the shared clock it would turn with the cells it
 * sits among and be lost in them, and restarting the shared clock instead
 * would hold every blinking cell lit for as long as you typed.
 */

/** How long each half of a blink is shown, in milliseconds: the caret's own rate. */
export const BLINK_HALF_MS = 530;

/** Whether blinking cells are lit at a moment, in milliseconds since the epoch. */
export function blinkLit(now: number): boolean {
  return Math.floor(now / BLINK_HALF_MS) % 2 === 0;
}

type Listener = (lit: boolean) => void;

const listeners = new Set<Listener>();
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Wait for the next turn of the clock, then tell everyone listening.
 *
 * Each wait is measured to the next boundary from the wall clock rather
 * than repeated at a fixed interval, so a late timer is caught up on the
 * next turn instead of carried forward, and the clock never drifts.
 */
function schedule(): void {
  const half = Math.floor(Date.now() / BLINK_HALF_MS) + 1;
  timer = setTimeout(
    () => {
      const lit = half % 2 === 0;
      for (const listener of listeners) listener(lit);
      schedule();
    },
    Math.max(0, half * BLINK_HALF_MS - Date.now()),
  );
}

/**
 * Be told at every turn of the clock, until the returned function is called.
 *
 * The clock only runs while someone is listening, so a plate with nothing
 * blinking costs no timer at all.
 */
export function onBlink(listener: Listener): () => void {
  listeners.add(listener);
  if (timer === null) schedule();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}
