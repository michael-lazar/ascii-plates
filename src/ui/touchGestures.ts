/**
 * What fingers on the canvas mean, sorted out before the tools see them.
 *
 * The tools take one pointer at a time, and the canvas has
 * `touch-action: none`, so the browser does nothing with a second finger.
 * This tells a stroke from a pinch, a tap from a press and hold, and two
 * or three fingers tapped from either, and hands each on as what it is:
 * a press for the tools, a pan and a zoom for the view, an undo, a pick.
 *
 * A finger's press is held back a moment before the tools get it. A
 * second finger landing in that moment makes a pinch out of the pair with
 * nothing drawn and nothing to take back; one landing later, after the
 * first has been drawing a while, finishes that stroke rather than
 * throwing it away. A pen and a mouse do not come through here.
 */

/** What the gestures need of a pointer event. */
export interface TouchPoint {
  pointerId: number;
  clientX: number;
  clientY: number;
}

export interface TouchHandlers<E extends TouchPoint> {
  /** A press for the tools, a move of it, and its release. */
  down(event: E): void;
  move(event: E): void;
  up(event: E): void;
  /** Take back what the press handed on so far had started. */
  cancel(): void;
  /** A press and hold that stayed in place: pick up what is under it. */
  pick(event: E): void;
  /** A second tap close after the first, in the same place. */
  doubleTap(event: E): void;
  /** Move the view by this much, in pixels. */
  pan(dx: number, dy: number): void;
  /** Zoom the view by this factor about a point in client pixels. */
  zoom(factor: number, clientX: number, clientY: number): void;
  undo(): void;
  redo(): void;
  /** Whether a press and hold picks up, under the tool now in hand. */
  holdPicks(): boolean;
  /** Whether one finger pans, because a pen is what draws. */
  fingersPan(): boolean;
}

/** How far a finger may wander and still be holding still, in pixels. */
export const TOUCH_SLOP = 8;
/** How long a press is held back, for a second finger to make it a pinch. */
export const PRESS_DELAY_MS = 120;
/** How long a still press is held before it picks up. */
export const HOLD_MS = 500;
/** The longest a tap of two or three fingers lasts. */
export const TAP_MS = 350;
/** How soon a second tap makes a double tap, and how near the first. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_SLOP = 24;
/**
 * A stroke younger than this is taken back when a second finger lands;
 * an older one is finished where it is, since it was meant.
 */
export const LATE_FINGER_MS = 250;

type Phase<E> =
  | { kind: "idle" }
  /** One finger down, not yet handed on. */
  | { kind: "pending"; id: number; first: E; at: number; timer: ReturnType<typeof setTimeout> }
  /** One finger handed on to the tools. */
  | { kind: "drawing"; id: number; first: E; last: E; at: number; moved: boolean }
  /** A press and hold that picked up: the rest of it means nothing. */
  | { kind: "held"; id: number }
  /** Two fingers or more, or one panning; until every one is lifted. */
  | {
      kind: "gesture";
      points: Map<number, { x: number; y: number; x0: number; y0: number }>;
      at: number;
      most: number;
      moved: boolean;
      /** The pair's spread and middle at the last move, while two are down. */
      spread: number | null;
      middle: { x: number; y: number } | null;
    };

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class TouchGestures<E extends TouchPoint> {
  private phase: Phase<E> = { kind: "idle" };
  private lastTap: { at: number; x: number; y: number } | null = null;

  private readonly handlers: TouchHandlers<E>;
  private readonly now: () => number;

  constructor(handlers: TouchHandlers<E>, now: () => number = () => performance.now()) {
    this.handlers = handlers;
    this.now = now;
  }

  /** Whether anything is under way, for whoever wants to leave it alone. */
  get active(): boolean {
    return this.phase.kind !== "idle";
  }

  down(event: E): void {
    const phase = this.phase;
    const at = this.now();
    if (phase.kind === "idle") {
      if (this.handlers.fingersPan()) {
        this.phase = this.gesture(at, [event]);
        return;
      }
      const timer = setTimeout(
        () => this.wait(),
        this.handlers.holdPicks() ? HOLD_MS : PRESS_DELAY_MS,
      );
      this.phase = { kind: "pending", id: event.pointerId, first: event, at, timer };
      return;
    }
    if (phase.kind === "gesture") {
      phase.points.set(event.pointerId, point(event));
      phase.most = Math.max(phase.most, phase.points.size);
      this.settlePair(phase);
      return;
    }
    // A second finger: whatever the first was doing, this is a pinch now.
    const others: E[] = [];
    if (phase.kind === "pending") {
      clearTimeout(phase.timer);
      others.push(phase.first);
    } else if (phase.kind === "drawing") {
      if (at - phase.at < LATE_FINGER_MS) this.handlers.cancel();
      else this.handlers.up(phase.last);
      others.push(phase.last);
    }
    this.phase = this.gesture(phase.kind === "held" ? at : phase.at, [...others, event]);
  }

  move(event: E): void {
    const phase = this.phase;
    if (phase.kind === "pending" && phase.id === event.pointerId) {
      if (distance(point(phase.first), point(event)) <= TOUCH_SLOP) return;
      clearTimeout(phase.timer);
      this.handlers.down(phase.first);
      this.handlers.move(event);
      this.phase = { ...phase, kind: "drawing", last: event, moved: true };
      return;
    }
    if (phase.kind === "drawing" && phase.id === event.pointerId) {
      if (distance(point(phase.first), point(event)) > TOUCH_SLOP) phase.moved = true;
      phase.last = event;
      this.handlers.move(event);
      return;
    }
    if (phase.kind !== "gesture") return;
    const held = phase.points.get(event.pointerId);
    if (!held) return;
    const was = { x: held.x, y: held.y };
    held.x = event.clientX;
    held.y = event.clientY;
    if (distance({ x: held.x0, y: held.y0 }, held) > TOUCH_SLOP) phase.moved = true;
    if (phase.points.size === 1) {
      if (this.handlers.fingersPan()) this.handlers.pan(held.x - was.x, held.y - was.y);
      return;
    }
    const [a, b] = [...phase.points.values()];
    const spread = distance(a!, b!);
    const middle = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
    if (phase.spread !== null && phase.middle !== null) {
      this.handlers.pan(middle.x - phase.middle.x, middle.y - phase.middle.y);
      if (phase.spread > 0 && spread > 0) {
        this.handlers.zoom(spread / phase.spread, middle.x, middle.y);
      }
    }
    phase.spread = spread;
    phase.middle = middle;
  }

  up(event: E): void {
    const phase = this.phase;
    const at = this.now();
    if (phase.kind === "pending" && phase.id === event.pointerId) {
      clearTimeout(phase.timer);
      this.handlers.down(phase.first);
      this.handlers.up(event);
      this.phase = { kind: "idle" };
      this.tapped(event, at);
      return;
    }
    if (phase.kind === "drawing" && phase.id === event.pointerId) {
      this.handlers.up(event);
      this.phase = { kind: "idle" };
      if (!phase.moved && at - phase.at < TAP_MS) this.tapped(event, at);
      else this.lastTap = null;
      return;
    }
    if (phase.kind === "held" && phase.id === event.pointerId) {
      this.phase = { kind: "idle" };
      return;
    }
    if (phase.kind !== "gesture") return;
    phase.points.delete(event.pointerId);
    this.settlePair(phase);
    if (phase.points.size > 0) return;
    this.phase = { kind: "idle" };
    this.lastTap = null;
    if (phase.moved || at - phase.at > TAP_MS) return;
    if (phase.most === 2) this.handlers.undo();
    else if (phase.most === 3) this.handlers.redo();
  }

  /** The system took the pointer back: drop whatever it was doing. */
  cancel(event: E): void {
    const phase = this.phase;
    if (phase.kind === "pending" && phase.id === event.pointerId) clearTimeout(phase.timer);
    if (phase.kind === "drawing" && phase.id === event.pointerId) this.handlers.cancel();
    if (phase.kind === "gesture") {
      phase.points.delete(event.pointerId);
      // Nothing it did is taken back, but it is no longer a tap.
      phase.moved = true;
      this.settlePair(phase);
      if (phase.points.size > 0) return;
    }
    this.phase = { kind: "idle" };
  }

  /** Let go of everything, as when the canvas goes away. */
  reset(): void {
    if (this.phase.kind === "pending") clearTimeout(this.phase.timer);
    this.phase = { kind: "idle" };
  }

  /** The held-back press has waited long enough: a pick, or a stroke after all. */
  private wait(): void {
    const phase = this.phase;
    if (phase.kind !== "pending") return;
    if (this.handlers.holdPicks()) {
      this.handlers.pick(phase.first);
      this.phase = { kind: "held", id: phase.id };
      this.lastTap = null;
      return;
    }
    this.handlers.down(phase.first);
    this.phase = { ...phase, kind: "drawing", last: phase.first, moved: false };
  }

  private tapped(event: E, at: number): void {
    const last = this.lastTap;
    if (
      last &&
      at - last.at <= DOUBLE_TAP_MS &&
      distance(last, { x: event.clientX, y: event.clientY }) <= DOUBLE_TAP_SLOP
    ) {
      this.lastTap = null;
      this.handlers.doubleTap(event);
      return;
    }
    this.lastTap = { at, x: event.clientX, y: event.clientY };
  }

  private gesture(at: number, events: E[]): Phase<E> & { kind: "gesture" } {
    const points = new Map(events.map((event) => [event.pointerId, point(event)] as const));
    const phase = {
      kind: "gesture" as const,
      points,
      at,
      most: points.size,
      moved: false,
      spread: null,
      middle: null,
    };
    this.settlePair(phase);
    return phase;
  }

  /**
   * Measure the pair afresh whenever a finger lands or lifts, so the
   * next move zooms by what it changed rather than jumping by the gap
   * between a pair that is gone and one that has just formed.
   */
  private settlePair(phase: Phase<E> & { kind: "gesture" }): void {
    if (phase.points.size < 2) {
      phase.spread = null;
      phase.middle = null;
      return;
    }
    const [a, b] = [...phase.points.values()];
    phase.spread = distance(a!, b!);
    phase.middle = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
  }
}

function point(event: TouchPoint): { x: number; y: number; x0: number; y0: number } {
  return { x: event.clientX, y: event.clientY, x0: event.clientX, y0: event.clientY };
}
