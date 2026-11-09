import { describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import { SINGLE_CELL } from "@/core/nib";
import { createPlate } from "@/core/plate";
import { createSpline, resetSplineIds, splinePoint } from "@/core/spline";
import { getTheme } from "@/core/themes";
import { measureCell } from "@/render/metrics";
import { drawSplines, type PreviewContext, type SplineChrome } from "@/render/preview";
import { type Canvas2D, CHROME } from "@/render/renderer";

/** Records the marks a preview makes, so it can be drawn without a DOM. */
class Recorder implements Canvas2D {
  canvas = { width: 200, height: 100 };
  calls: Array<{ op: string; style: string; lineWidth: number }> = [];
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  lineDashOffset = 0;
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = "source-over";
  font = "";
  textAlign: CanvasTextAlign = "start";
  textBaseline: CanvasTextBaseline = "alphabetic";

  private note(op: string, style: string) {
    this.calls.push({ op, style, lineWidth: this.lineWidth });
  }

  save(): void {}
  restore(): void {}
  clearRect(): void {}
  fillRect(): void {
    this.note("fillRect", this.fillStyle);
  }
  strokeRect(): void {
    this.note("strokeRect", this.strokeStyle);
  }
  fillText(): void {}
  beginPath(): void {}
  closePath(): void {}
  moveTo(): void {}
  lineTo(): void {}
  stroke(): void {
    this.note("stroke", this.strokeStyle);
  }
  fill(): void {
    this.note("fill", this.fillStyle);
  }
  setLineDash(): void {}

  /** Every op drawn in one colour. */
  inColour(style: string): string[] {
    return this.calls.filter((c) => c.style === style).map((c) => c.op);
  }
}

function context(): PreviewContext {
  const plate = createPlate(20, 10);
  const blank = { char: "", fg: COLOR_INHERIT, bg: COLOR_INHERIT };
  return {
    theme: getTheme(plate.themeId),
    metrics: measureCell({ family: "monospace", size: 16, letterSpacing: 0, lineHeight: 1.2 }),
    viewport: { zoom: 1, offsetX: 0, offsetY: 0 },
    paint: { plate, layerId: plate.activeLayerId, selection: null },
    cellFor: () => blank,
    under: () => blank,
    shapeStyle: "outline",
    nib: SINGLE_CELL,
    pasteMode: "transparent",
  };
}

function chrome(overrides: Partial<SplineChrome> = {}): SplineChrome {
  resetSplineIds();
  return {
    splines: [createSpline([splinePoint(2, 2), splinePoint(9, 5), splinePoint(16, 2)])],
    draft: null,
    activeId: null,
    activePoint: null,
    editing: false,
    pointer: null,
    ...overrides,
  };
}

describe("drawSplines", () => {
  it("draws nothing at all when there are no guides", () => {
    const ctx = new Recorder();
    drawSplines(ctx, chrome({ splines: [] }), context());
    expect(ctx.calls).toEqual([]);
  });

  it("is a grey hairline under the other tools, with no handles", () => {
    const ctx = new Recorder();
    drawSplines(ctx, chrome(), context());

    expect(ctx.inColour(CHROME.splineIdle)).toEqual(["stroke"]);
    // No underlay and no control points: a guide being drawn along should
    // be the least insistent mark on the canvas.
    expect(ctx.inColour(CHROME.splineAlt)).toEqual([]);
    expect(ctx.inColour(CHROME.spline)).toEqual([]);
    expect(ctx.calls.every((c) => c.lineWidth <= 1)).toBe(true);
  });

  it("goes magenta with handles once the tool is in hand", () => {
    const ctx = new Recorder();
    drawSplines(ctx, chrome({ editing: true }), context());

    const magenta = ctx.inColour(CHROME.spline);
    expect(magenta[0]).toBe("stroke");
    // Three points, each a filled square with an outline.
    expect(magenta.filter((op) => op === "strokeRect")).toHaveLength(3);
    expect(ctx.inColour(CHROME.splineIdle)).toEqual([]);
  });

  it("lays white under the curve only while it is being worked on", () => {
    const ctx = new Recorder();
    drawSplines(ctx, chrome({ editing: true }), context());
    const underlay = ctx.calls.find((c) => c.op === "stroke" && c.style === CHROME.splineAlt);
    expect(underlay?.lineWidth).toBe(2);
  });

  it("keeps the curve itself one pixel wide", () => {
    const ctx = new Recorder();
    drawSplines(ctx, chrome({ editing: true }), context());
    const curve = ctx.calls.find((c) => c.op === "stroke" && c.style === CHROME.spline);
    expect(curve?.lineWidth).toBe(1);
  });

  it("fills the handles of the active guide and outlines the rest", () => {
    const idle = new Recorder();
    const live = chrome({ editing: true });
    drawSplines(idle, live, context());
    // Nothing selected: the handles are hollow, so white is their fill.
    expect(idle.inColour(CHROME.splineAlt)).toContain("fillRect");

    const ctx = new Recorder();
    drawSplines(ctx, { ...live, activeId: live.splines[0]!.id }, context());
    expect(ctx.inColour(CHROME.spline)).toContain("fillRect");
  });

  it("rings the point in hand", () => {
    const base = chrome({ editing: true });
    const ctx = new Recorder();
    drawSplines(ctx, { ...base, activeId: base.splines[0]!.id, activePoint: 1 }, context());
    // The ring is the only white outline drawn over a filled handle.
    expect(ctx.inColour(CHROME.splineAlt)).toContain("strokeRect");
  });

  it("draws a corner as a diamond rather than a square", () => {
    const spline = createSpline([splinePoint(2, 2), splinePoint(9, 5, true), splinePoint(16, 2)]);
    const ctx = new Recorder();
    drawSplines(ctx, { ...chrome({ editing: true }), splines: [spline] }, context());
    // Two squares and one path that is filled and stroked.
    expect(ctx.calls.filter((c) => c.op === "fillRect")).toHaveLength(2);
    expect(ctx.calls.filter((c) => c.op === "fill")).toHaveLength(1);
  });

  it("draws the path being drawn alongside the ones already placed", () => {
    const draft = createSpline([splinePoint(1, 8), splinePoint(6, 9)]);
    const ctx = new Recorder();
    drawSplines(ctx, { ...chrome({ editing: true }), draft }, context());
    // Two curves, each with an underlay.
    expect(ctx.calls.filter((c) => c.op === "stroke")).toHaveLength(4);
  });

  it("trails the pointer with a dashed stretch while a path is being drawn", () => {
    const draft = createSpline([splinePoint(1, 8), splinePoint(6, 9)]);
    const without = new Recorder();
    drawSplines(without, { ...chrome({ editing: true }), draft }, context());

    const ctx = new Recorder();
    drawSplines(ctx, { ...chrome({ editing: true }), draft, pointer: { x: 12, y: 6 } }, context());

    // One more curve than before, drawn in the two inks the rest uses.
    const strokes = (r: Recorder) => r.calls.filter((c) => c.op === "stroke").length;
    expect(strokes(ctx)).toBe(strokes(without) + 2);
  });

  it("trails nothing when no path is being drawn", () => {
    const ctx = new Recorder();
    const plain = new Recorder();
    drawSplines(ctx, chrome({ editing: true, pointer: { x: 12, y: 6 } }), context());
    drawSplines(plain, chrome({ editing: true }), context());
    expect(ctx.calls.length).toBe(plain.calls.length);
  });

  it("grows the handle under the pointer", () => {
    const base = chrome({ editing: true });
    const point = base.splines[0]!.points[1]!;

    const away = new Recorder();
    drawSplines(away, { ...base, pointer: { x: 0, y: 0 } }, context());
    const over = new Recorder();
    drawSplines(over, { ...base, pointer: { x: point.x, y: point.y } }, context());

    // Nothing selected, so a hollow handle; the one under the pointer
    // fills in the guide's own colour instead.
    expect(away.inColour(CHROME.spline)).not.toContain("fillRect");
    expect(over.inColour(CHROME.spline)).toContain("fillRect");
  });

  it("lights no handle under a pointer that is over nothing", () => {
    const base = chrome({ editing: true });
    const ctx = new Recorder();
    drawSplines(ctx, { ...base, pointer: { x: 19, y: 9 } }, context());
    expect(ctx.inColour(CHROME.spline)).not.toContain("fillRect");
  });

  it("ignores the pointer entirely under the other tools", () => {
    const ctx = new Recorder();
    const point = chrome().splines[0]!.points[1]!;
    drawSplines(ctx, chrome({ pointer: { x: point.x, y: point.y } }), context());
    expect(ctx.inColour(CHROME.splineIdle)).toEqual(["stroke"]);
  });

  it("says nothing for a path of a single point, which is not a line yet", () => {
    const draft = createSpline([splinePoint(1, 8), splinePoint(1, 8)]);
    draft.points = [splinePoint(1, 8)];
    const ctx = new Recorder();
    drawSplines(ctx, { ...chrome({ splines: [], editing: true }), draft }, context());
    expect(ctx.calls.filter((c) => c.op === "stroke")).toHaveLength(0);
    // The point is still shown, so the press that placed it had an effect.
    expect(ctx.calls.filter((c) => c.op === "fillRect")).toHaveLength(1);
  });
});
