import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BLINK_HALF_MS, blinkLit, onBlink } from "@/render/blink";

describe("blinkLit", () => {
  it("is lit for the first half of each period and dark for the second", () => {
    expect(blinkLit(0)).toBe(true);
    expect(blinkLit(BLINK_HALF_MS - 1)).toBe(true);
    expect(blinkLit(BLINK_HALF_MS)).toBe(false);
    expect(blinkLit(2 * BLINK_HALF_MS)).toBe(true);
  });
});

describe("onBlink", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // A third of the way into a lit half, so the first turn is not at once.
    vi.setSystemTime(4 * BLINK_HALF_MS + 100);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("turns on the wall clock's boundaries, not a period after subscribing", () => {
    const seen: boolean[] = [];
    const stop = onBlink((lit) => seen.push(lit));

    vi.advanceTimersByTime(BLINK_HALF_MS - 101);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(seen).toEqual([false]);
    vi.advanceTimersByTime(BLINK_HALF_MS);
    expect(seen).toEqual([false, true]);
    stop();
  });

  it("tells every listener on the same turn", () => {
    const first: boolean[] = [];
    const second: boolean[] = [];
    const stopFirst = onBlink((lit) => first.push(lit));
    vi.advanceTimersByTime(200);
    const stopSecond = onBlink((lit) => second.push(lit));
    vi.advanceTimersByTime(BLINK_HALF_MS);
    expect(first).toEqual(second);
    stopFirst();
    stopSecond();
  });

  it("stops the timer when the last listener goes", () => {
    const stop = onBlink(() => {});
    expect(vi.getTimerCount()).toBe(1);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
