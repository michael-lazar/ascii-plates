import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HOLD_MS,
  LATE_FINGER_MS,
  PRESS_DELAY_MS,
  TAP_MS,
  TouchGestures,
  type TouchHandlers,
  type TouchPoint,
} from "@/ui/touchGestures";

function touch(pointerId: number, clientX: number, clientY: number): TouchPoint {
  return { pointerId, clientX, clientY };
}

/** How far the view was zoomed in all, from the zoom calls made. */
function zoomed(calls: string[]): number {
  return calls
    .filter((c) => c.startsWith("zoom"))
    .reduce((total, c) => total * Number(c.split(" ")[1]), 1);
}

function setup(options: { holdPicks?: boolean; fingersPan?: boolean } = {}) {
  let time = 0;
  const calls: string[] = [];
  const handlers: TouchHandlers<TouchPoint> = {
    down: (e) => calls.push(`down ${e.clientX},${e.clientY}`),
    move: (e) => calls.push(`move ${e.clientX},${e.clientY}`),
    up: (e) => calls.push(`up ${e.clientX},${e.clientY}`),
    cancel: () => calls.push("cancel"),
    pick: (e) => calls.push(`pick ${e.clientX},${e.clientY}`),
    doubleTap: () => calls.push("doubleTap"),
    pan: (dx, dy) => calls.push(`pan ${dx},${dy}`),
    zoom: (factor, x, y) => calls.push(`zoom ${factor} at ${x},${y}`),
    undo: () => calls.push("undo"),
    redo: () => calls.push("redo"),
    holdPicks: () => options.holdPicks ?? false,
    fingersPan: () => options.fingersPan ?? false,
  };
  const gestures = new TouchGestures(handlers, () => time);
  const wait = (ms: number) => {
    time += ms;
    vi.advanceTimersByTime(ms);
  };
  return { gestures, calls, wait };
}

describe("TouchGestures", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hands a tap on as a press and a release", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    wait(40);
    gestures.up(touch(1, 10, 10));
    expect(calls).toEqual(["down 10,10", "up 10,10"]);
  });

  it("hands a stroke on from where it started once the finger moves", () => {
    const { gestures, calls } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.move(touch(1, 12, 11));
    expect(calls).toEqual([]);
    gestures.move(touch(1, 40, 10));
    gestures.up(touch(1, 40, 10));
    expect(calls).toEqual(["down 10,10", "move 40,10", "up 40,10"]);
  });

  it("hands a still press on after a moment", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    wait(PRESS_DELAY_MS);
    expect(calls).toEqual(["down 10,10"]);
  });

  it("pinches with nothing drawn when the second finger comes in the moment", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 100, 100));
    wait(30);
    gestures.down(touch(2, 200, 100));
    // Spread to twice as far apart, about the same middle.
    gestures.move(touch(1, 50, 100));
    gestures.move(touch(2, 250, 100));
    wait(PRESS_DELAY_MS);
    expect(calls.some((c) => c.startsWith("down"))).toBe(false);
    // One finger moves at a time, so it comes as two zooms.
    expect(zoomed(calls)).toBeCloseTo(2);
  });

  it("pans by how far the pair's middle moves", () => {
    const { gestures, calls } = setup();
    gestures.down(touch(1, 100, 100));
    gestures.down(touch(2, 200, 100));
    gestures.move(touch(1, 120, 130));
    expect(calls[0]).toBe("pan 10,15");
    expect(calls[1]).toMatch(/^zoom [\d.]+ at 160,115$/);
  });

  it("takes back a stroke just begun when a second finger lands", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.move(touch(1, 30, 10));
    wait(LATE_FINGER_MS - 50);
    gestures.down(touch(2, 100, 10));
    expect(calls).toEqual(["down 10,10", "move 30,10", "cancel"]);
  });

  it("finishes a stroke drawn a while when a second finger lands", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.move(touch(1, 30, 10));
    wait(LATE_FINGER_MS + 50);
    gestures.down(touch(2, 100, 10));
    expect(calls).toEqual(["down 10,10", "move 30,10", "up 30,10"]);
  });

  it("undoes on a two-finger tap and redoes on a three-finger one", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.down(touch(2, 60, 10));
    wait(80);
    gestures.up(touch(1, 10, 10));
    gestures.up(touch(2, 60, 10));
    gestures.down(touch(1, 10, 10));
    gestures.down(touch(2, 60, 10));
    gestures.down(touch(3, 110, 10));
    wait(80);
    gestures.up(touch(3, 110, 10));
    gestures.up(touch(2, 60, 10));
    gestures.up(touch(1, 10, 10));
    expect(calls).toEqual(["undo", "redo"]);
  });

  it("does not undo after a pinch, or a long two-finger press", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.down(touch(2, 60, 10));
    gestures.move(touch(2, 90, 10));
    gestures.up(touch(1, 10, 10));
    gestures.up(touch(2, 90, 10));
    gestures.down(touch(1, 10, 10));
    gestures.down(touch(2, 60, 10));
    wait(TAP_MS + 50);
    gestures.up(touch(1, 10, 10));
    gestures.up(touch(2, 60, 10));
    expect(calls).not.toContain("undo");
  });

  it("does nothing with the finger left after a pinch", () => {
    const { gestures, calls } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.down(touch(2, 60, 10));
    gestures.up(touch(2, 60, 10));
    gestures.move(touch(1, 80, 80));
    gestures.up(touch(1, 80, 80));
    expect(calls).toEqual([]);
  });

  it("picks up on a still press and hold, where the tool picks", () => {
    const { gestures, calls, wait } = setup({ holdPicks: true });
    gestures.down(touch(1, 10, 10));
    wait(PRESS_DELAY_MS);
    expect(calls).toEqual([]);
    wait(HOLD_MS - PRESS_DELAY_MS);
    gestures.move(touch(1, 60, 10));
    gestures.up(touch(1, 60, 10));
    expect(calls).toEqual(["pick 10,10"]);
  });

  it("paints rather than picks when the held finger moves first", () => {
    const { gestures, calls, wait } = setup({ holdPicks: true });
    gestures.down(touch(1, 10, 10));
    gestures.move(touch(1, 60, 10));
    wait(HOLD_MS);
    expect(calls).toEqual(["down 10,10", "move 60,10"]);
  });

  it("calls two quick taps in one place a double tap", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.up(touch(1, 10, 10));
    wait(150);
    gestures.down(touch(1, 14, 12));
    gestures.up(touch(1, 14, 12));
    expect(calls).toEqual(["down 10,10", "up 10,10", "down 14,12", "up 14,12", "doubleTap"]);
  });

  it("calls two taps apart in time or place two taps", () => {
    const { gestures, calls, wait } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.up(touch(1, 10, 10));
    wait(500);
    gestures.down(touch(1, 10, 10));
    gestures.up(touch(1, 10, 10));
    wait(100);
    gestures.down(touch(1, 200, 10));
    gestures.up(touch(1, 200, 10));
    expect(calls).not.toContain("doubleTap");
  });

  it("pans with one finger while a pen is what draws", () => {
    const { gestures, calls } = setup({ fingersPan: true });
    gestures.down(touch(1, 10, 10));
    gestures.move(touch(1, 30, 5));
    gestures.up(touch(1, 30, 5));
    expect(calls).toEqual(["pan 20,-5"]);
  });

  it("takes back a stroke the system cancels", () => {
    const { gestures, calls } = setup();
    gestures.down(touch(1, 10, 10));
    gestures.move(touch(1, 40, 10));
    gestures.cancel(touch(1, 40, 10));
    expect(calls).toEqual(["down 10,10", "move 40,10", "cancel"]);
    expect(gestures.active).toBe(false);
  });
});
