import { describe, expect, it } from "vitest";
import {
  drawRuler,
  RULER_CHROME,
  RULER_SIZE,
  type RulerContext,
  rulerSteps,
  rulerTicks,
} from "@/render/rulers";

/** Cell sizes at 100% for the default 16px font. */
const CELL_WIDTH = 9.6;
const CELL_HEIGHT = 19.2;

function labels(ticks: ReturnType<typeof rulerTicks>): string[] {
  return ticks.flatMap((tick) => (tick.label === undefined ? [] : [tick.label]));
}

describe("rulerSteps", () => {
  it("ticks every cell, taller every five, numbered every ten at 100%", () => {
    expect(rulerSteps(CELL_WIDTH, "horizontal")).toEqual({ tick: 1, mid: 5, label: 10 });
    expect(rulerSteps(CELL_HEIGHT, "vertical")).toEqual({ tick: 1, mid: 5, label: 10 });
  });

  it("never numbers more often than every ten, however far in", () => {
    expect(rulerSteps(CELL_WIDTH * 12, "horizontal").label).toBe(10);
  });

  it("thins out the ticks and the numbers when zoomed out", () => {
    // At 25% a cell is 2.4px: too close for a tick each, and ten cells is
    // too short for a number.
    expect(rulerSteps(CELL_WIDTH * 0.25, "horizontal")).toEqual({ tick: 2, mid: 10, label: 20 });
  });
});

describe("rulerTicks", () => {
  it("counts the plate only, from 0 to its far edge", () => {
    const ticks = rulerTicks(0, CELL_WIDTH, 50, 1000, "horizontal");
    expect(ticks[0]!.label).toBe("0");
    expect(ticks.at(-1)!.at).toBe(Math.round(50 * CELL_WIDTH));
    expect(labels(ticks)).toEqual(["0", "10", "20", "30", "40", "50"]);
    expect(ticks).toHaveLength(51);
  });

  it("draws nothing for the backdrop either side of the plate", () => {
    const origin = 200;
    const ticks = rulerTicks(origin, CELL_WIDTH, 50, 1000, "horizontal");
    expect(Math.min(...ticks.map((t) => t.at))).toBe(origin);
    expect(Math.max(...ticks.map((t) => t.at))).toBe(Math.round(origin + 50 * CELL_WIDTH));
  });

  it("gives the tens the same height as the fives, and the rest less", () => {
    const ticks = rulerTicks(0, CELL_WIDTH, 50, 1000, "horizontal");
    expect(ticks[10]!.length).toBe(ticks[5]!.length);
    expect(ticks[1]!.length).toBeLessThan(ticks[5]!.length);
  });

  it("marks the far edge with a plain tick, numbered only on a ten", () => {
    const ticks = rulerTicks(0, CELL_HEIGHT, 16, 1000, "vertical");
    const end = ticks.at(-1)!;
    expect(end.at).toBe(Math.round(16 * CELL_HEIGHT));
    expect(end.label).toBeUndefined();
    expect(end.length).toBe(ticks[1]!.length);
    expect(labels(ticks)).toEqual(["0", "10"]);
  });

  it("still lands on the far edge when the step does not divide the plate", () => {
    const ticks = rulerTicks(0, CELL_HEIGHT * 0.1, 16, 1000, "vertical");
    expect(ticks.at(-1)!.at).toBe(Math.round(16 * CELL_HEIGHT * 0.1));
  });

  it("leaves out what has been scrolled off the ruler", () => {
    const ticks = rulerTicks(-500, CELL_WIDTH, 200, 300, "horizontal");
    // A number's worth of slack before the start, and a cell past the end.
    expect(ticks.every((t) => t.at >= -50 && t.at <= 300 + CELL_WIDTH)).toBe(true);
    expect(labels(ticks)).not.toContain("0");
  });
});

describe("drawRuler", () => {
  function recorder() {
    const rects: Array<{ fill: unknown; x: number; y: number; w: number; h: number }> = [];
    const texts: string[] = [];
    const ctx: RulerContext = {
      fillStyle: "#000",
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      fillRect(x, y, w, h) {
        rects.push({ fill: ctx.fillStyle, x, y, w, h });
      },
      fillText(text) {
        texts.push(text);
      },
      measureText(text) {
        return { width: text.length * 6 };
      },
      save() {},
      restore() {},
      translate() {},
      rotate() {},
    };
    return { ctx, rects, texts };
  }

  it("lays the ruler on white", () => {
    const { ctx, rects } = recorder();
    drawRuler(ctx, "horizontal", [], 300, null);
    expect(rects[0]).toEqual({ fill: RULER_CHROME.ground, x: 0, y: 0, w: 300, h: RULER_SIZE });
  });

  it("writes the numbers it is given", () => {
    const { ctx, texts } = recorder();
    drawRuler(ctx, "vertical", rulerTicks(0, CELL_HEIGHT, 16, 400, "vertical"), 400, null);
    expect(texts).toEqual(["0", "10"]);
  });

  it("draws the marker at the pointer, off the plate as well as on it", () => {
    const { ctx, rects } = recorder();
    drawRuler(ctx, "horizontal", rulerTicks(100, CELL_WIDTH, 10, 400, "horizontal"), 400, 20.4);
    expect(rects.at(-1)).toEqual({
      fill: RULER_CHROME.marker,
      x: 20,
      y: 0,
      w: 1,
      h: RULER_SIZE,
    });
  });

  it("draws a span's band and edges, and its width where it fits", () => {
    const { ctx, rects, texts } = recorder();
    drawRuler(ctx, "horizontal", [], 400, null, RULER_CHROME, [
      {
        kind: "span",
        start: 40,
        end: 160,
        label: "12",
        middle: { kind: "edge", at: 100 },
        hot: false,
        selected: false,
        faded: false,
      },
      {
        kind: "span",
        start: 200,
        end: 210,
        label: "1",
        middle: { kind: "cell", from: 200, to: 210 },
        hot: false,
        selected: false,
        faded: false,
      },
    ]);
    expect(rects).toContainEqual({ fill: RULER_CHROME.band, x: 40, y: 0, w: 120, h: RULER_SIZE });
    expect(rects).toContainEqual({ fill: RULER_CHROME.mark, x: 160, y: 0, w: 1, h: RULER_SIZE });
    // The narrow span's number does not fit, so only the wide one's is written.
    expect(texts).toEqual(["12"]);
  });

  it("puts the number of the one in hand on a navy tag", () => {
    const { ctx, rects, texts } = recorder();
    drawRuler(ctx, "horizontal", [], 400, null, RULER_CHROME, [
      { kind: "mark", at: 80, label: "6", hot: true, selected: false, faded: false },
    ]);
    expect(texts).toEqual(["6"]);
    expect(rects.some((r) => r.fill === RULER_CHROME.marker)).toBe(true);
  });

  it("draws the selected one in navy, with its number on a tag", () => {
    const { ctx, rects, texts } = recorder();
    drawRuler(ctx, "horizontal", [], 400, null, RULER_CHROME, [
      { kind: "mark", at: 80, label: "6", hot: false, selected: true, faded: false },
    ]);
    expect(texts).toEqual(["6"]);
    expect(rects).toContainEqual({ fill: RULER_CHROME.marker, x: 80, y: 0, w: 1, h: 13 });
  });

  it("draws no marker without a pointer", () => {
    const { ctx, rects } = recorder();
    drawRuler(ctx, "horizontal", [], 400, null);
    expect(rects.some((r) => r.fill === RULER_CHROME.marker)).toBe(false);
  });
});
