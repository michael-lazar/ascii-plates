import { describe, expect, it } from "vitest";
import { COLOR_INHERIT, checkerTone } from "@/core/colors";
import { type Cell, STYLE_BOLD, STYLE_UNDERLINE } from "@/core/grid";
import { type Nib, SINGLE_CELL } from "@/core/nib";
import { EMPTY_PHASE } from "@/core/paint";
import { createPlate } from "@/core/plate";
import { createSpline, resetSplineIds, splinePoint } from "@/core/spline";
import { getTheme } from "@/core/themes";
import { measureCell } from "@/render/metrics";
import {
  drawDragGlyphs,
  drawDragPreview,
  drawFillPreview,
  drawSplines,
  drawToolCursor,
  type PreviewContext,
  type SplineChrome,
  type ToolCursor,
} from "@/render/preview";
import { type Canvas2D, CHROME } from "@/render/renderer";

const METRICS = measureCell({
  family: "monospace",
  size: 16,
  letterSpacing: 0,
  lineHeight: 1.2,
  ambiguousWidth: 1,
});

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

  /** Every point a path has been taken through, for the marks that trace one. */
  xs: number[] = [];
  ys: number[] = [];
  /** How many glyphs were ghosted, which only the tool cursor draws. */
  glyphs = 0;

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
  /** The font each glyph was set in, in order. */
  fonts: string[] = [];
  fillText(): void {
    this.glyphs++;
    this.fonts.push(this.font);
  }
  beginPath(): void {}
  closePath(): void {}
  moveTo(x: number, y: number): void {
    this.at(x, y);
  }
  lineTo(x: number, y: number): void {
    this.at(x, y);
  }
  stroke(): void {
    this.note("stroke", this.strokeStyle);
  }
  fill(): void {
    this.note("fill", this.fillStyle);
  }
  setLineDash(): void {}
  drawImage(): void {}

  private at(x: number, y: number): void {
    this.xs.push(x);
    this.ys.push(y);
  }

  /** Every op drawn in one colour. */
  inColour(style: string): string[] {
    return this.calls.filter((c) => c.style === style).map((c) => c.op);
  }

  /** How many cells across the path drawn so far reaches. */
  columns(): number {
    return Math.round((Math.max(...this.xs) - Math.min(...this.xs)) / METRICS.cellWidth);
  }

  /** And how many down. */
  rows(): number {
    return Math.round((Math.max(...this.ys) - Math.min(...this.ys)) / METRICS.cellHeight);
  }
}

function context(): PreviewContext {
  const plate = createPlate(20, 10);
  const blank = { char: "", fg: COLOR_INHERIT, bg: COLOR_INHERIT };
  return {
    theme: getTheme(plate.themeId),
    defaultColors: plate.defaultColors,
    metrics: METRICS,
    viewport: { zoom: 1, offsetX: 0, offsetY: 0 },
    paint: { plate, layerId: plate.activeLayerId, selection: null },
    cellFor: () => blank,
    under: () => blank,
    shapeStyle: "outline",
    nib: SINGLE_CELL,
    nibSpan: 1,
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

/**
 * What a ghosted cell stands on.
 *
 * The preview repaints the cell's background before the glyph, so what it
 * paints has to be what the composite will leave there. Over a hidden
 * Background that is the checker, not the paper the checker stands in for.
 */
describe("drawToolCursor backgrounds", () => {
  function ghost(bg: number, underBg: number, x = 2, y = 1): Recorder {
    const ctx = new Recorder();
    const cell: Cell = { char: "a", fg: 1, bg };
    const under: Cell = { char: "", fg: COLOR_INHERIT, bg: underBg };
    const cursor: ToolCursor = {
      x,
      y,
      span: 1,
      cell,
      nib: SINGLE_CELL,
      nibSpan: 1,
      phase: EMPTY_PHASE,
    };
    drawToolCursor(ctx, cursor, { ...context(), cellFor: () => cell, under: () => under });
    return ctx;
  }

  it("sets the ghost in the brush's style, rule and all", () => {
    const ctx = new Recorder();
    const cell: Cell = { char: "a", fg: 1, bg: 2, style: STYLE_BOLD | STYLE_UNDERLINE };
    const under: Cell = { char: "", fg: COLOR_INHERIT, bg: COLOR_INHERIT };
    const cursor: ToolCursor = {
      x: 2,
      y: 1,
      span: 1,
      cell,
      nib: SINGLE_CELL,
      nibSpan: 1,
      phase: EMPTY_PHASE,
    };
    drawToolCursor(ctx, cursor, { ...context(), cellFor: () => cell, under: () => under });
    expect(ctx.fonts[0]).toMatch(/^bold /);
    // The background, then the underline in the ink.
    const fills = ctx.calls.filter((c) => c.op === "fillRect");
    expect(fills.map((c) => c.style)).toEqual([
      getTheme("ink").palette[2],
      getTheme("ink").palette[1],
    ]);
  });

  it("paints a cell's own background flat", () => {
    const fills = ghost(2, COLOR_INHERIT).calls.filter((c) => c.op === "fillRect");
    expect(fills).toHaveLength(1);
    expect(fills[0]!.style).toBe(getTheme("ink").palette[2]);
  });

  it("draws the checker under a cell that stays transparent", () => {
    const theme = getTheme("ink");
    const paper = theme.palette[theme.defaultColors.bg]!;
    const fills = (x: number, y: number) =>
      ghost(COLOR_INHERIT, COLOR_INHERIT, x, y).calls.filter((c) => c.op === "fillRect");
    // The paper tone across the cell, then the darker tone where the cell
    // falls on a dark square: a row tall at this zoom, so the corner cell
    // is all light and the one below it all dark.
    expect(fills(0, 0).map((c) => c.style)).toEqual([paper]);
    expect(fills(0, 1).map((c) => c.style)).toEqual([paper, checkerTone(paper)]);
  });
});

/**
 * The tool cursor's outline.
 *
 * It is the only thing on the canvas that says where a stroke will go, so
 * what it is right about matters: it traces the cells the mark will cover
 * rather than the block the nib was cut from. With a double-width brush
 * those are not the same, because a glyph only starts on every second
 * column.
 */
describe("drawToolCursor", () => {
  function outline(nib: Nib, char: string): Recorder {
    const ctx = new Recorder();
    const cell: Cell = { char, fg: 1, bg: 2 };
    const cursor: ToolCursor = {
      x: 8,
      y: 4,
      span: char === "a" ? 1 : 2,
      cell,
      nib,
      nibSpan: char === "a" ? 1 : 2,
      phase: EMPTY_PHASE,
    };
    drawToolCursor(ctx, cursor, { ...context(), cellFor: () => cell });
    return ctx;
  }

  it("traces the nib itself for a narrow brush", () => {
    const ctx = outline({ shape: "square", size: 4 }, "a");
    expect(ctx.columns()).toBe(7);
    expect(ctx.rows()).toBe(3);
    expect(ctx.glyphs).toBe(21);
  });

  /**
   * The fault this is here for: the outline used to be the nib's cells
   * with one spill column added to each, which drew nine columns around
   * an eight-column block -- a column the stroke would never reach.
   */
  it("traces the glyphs rather than the block for a wide brush", () => {
    const ctx = outline({ shape: "square", size: 4 }, "漢");
    // Four glyphs across, covering eight columns exactly.
    expect(ctx.columns()).toBe(8);
    expect(ctx.rows()).toBe(4);
    expect(ctx.glyphs).toBe(16);
  });

  it("still reaches both columns of a single wide glyph", () => {
    const ctx = outline(SINGLE_CELL, "漢");
    expect(ctx.columns()).toBe(2);
    expect(ctx.rows()).toBe(1);
    expect(ctx.glyphs).toBe(1);
  });
});

describe("drawFillPreview", () => {
  const ink: Cell = { char: "#", fg: 1, bg: 2 };
  const region = (cells: Array<[number, number]>) => cells.map(([x, y]) => ({ x, y }));

  it("draws the cells it would write and traces round the region", () => {
    const ctx = new Recorder();
    const cells = region([
      [2, 1],
      [3, 1],
      [4, 1],
      [2, 2],
    ]);
    drawFillPreview(
      ctx,
      { region: cells, spots: cells.map((p) => ({ ...p, cell: ink })) },
      context(),
    );
    expect(ctx.glyphs).toBe(4);
    expect(ctx.columns()).toBe(3);
    expect(ctx.rows()).toBe(2);
  });

  it("still traces the region when the fill would change nothing", () => {
    const ctx = new Recorder();
    drawFillPreview(ctx, { region: region([[5, 5]]), spots: [] }, context());
    expect(ctx.glyphs).toBe(0);
    expect(ctx.columns()).toBe(1);
  });
});

describe("drawDragGlyphs", () => {
  const ink = { char: "#", fg: COLOR_INHERIT, bg: COLOR_INHERIT };
  const inked = (): PreviewContext => ({ ...context(), cellFor: () => ink });
  const line = { kind: "line", from: { x: 1, y: 1 }, to: { x: 5, y: 1 } } as const;

  it("draws the glyphs a line in flight will set down", () => {
    const ctx = new Recorder();
    drawDragGlyphs(ctx, { ...line, erasing: false }, inked());
    expect(ctx.glyphs).toBe(5);
  });

  it("draws none of the chrome the canvas shows round it", () => {
    const ctx = new Recorder();
    drawDragGlyphs(ctx, { ...line, erasing: false }, inked());
    // The canvas's own preview strokes a dashed run through the cells.
    expect(ctx.calls.filter((c) => c.op === "stroke")).toEqual([]);

    const canvas = new Recorder();
    drawDragPreview(canvas, { ...line, erasing: false }, inked());
    expect(canvas.calls.some((c) => c.op === "stroke")).toBe(true);
  });

  it("draws no marquee for a press that has not left its cell", () => {
    const press = { kind: "marquee", from: { x: 2, y: 1 }, to: { x: 2, y: 1 } } as const;

    // A click away from a selection would otherwise flash a one-cell box.
    const click = new Recorder();
    drawDragPreview(click, { ...press, mode: "replace", strayed: false }, inked());
    expect(click.calls).toEqual([]);

    // Back on its cell after a drag, it is a selection of that cell.
    const back = new Recorder();
    drawDragPreview(back, { ...press, mode: "replace", strayed: true }, inked());
    expect(back.calls.some((c) => c.op === "strokeRect" || c.op === "stroke")).toBe(true);

    // Shift or alt held, the click itself adds or takes away that cell.
    const adding = new Recorder();
    drawDragPreview(adding, { ...press, mode: "add", strayed: false }, inked());
    expect(adding.calls.some((c) => c.op === "strokeRect" || c.op === "stroke")).toBe(true);
  });

  it("marks where a shape is anchored with a handle, not an outline", () => {
    for (const shape of ["box", "ellipse"] as const) {
      const ctx = new Recorder();
      drawDragPreview(
        ctx,
        {
          kind: "shape",
          shape,
          from: { x: 3, y: 2 },
          to: { x: 8, y: 6 },
          anchor: { x: 3.25, y: 2.75 },
          square: false,
          aspect: 0.5,
          erasing: false,
        },
        inked(),
      );
      expect(ctx.calls.filter((c) => c.op === "stroke")).toEqual([]);
      // The anchor is the last thing drawn, over the ghosted glyphs, and
      // is an outline alone: nothing filled under it.
      expect(ctx.calls.at(-1)).toEqual({ op: "strokeRect", style: CHROME.anchor, lineWidth: 1 });
      expect(ctx.calls.at(-2)?.style).not.toBe(CHROME.anchor);
    }
  });

  it("draws the cells of a shape in flight", () => {
    const ctx = new Recorder();
    drawDragGlyphs(
      ctx,
      {
        kind: "shape",
        shape: "box",
        from: { x: 1, y: 1 },
        to: { x: 4, y: 3 },
        anchor: { x: 1.5, y: 1.5 },
        square: false,
        aspect: 1,
        erasing: false,
      },
      inked(),
    );
    // A 4x3 outline: everything but the two cells in the middle.
    expect(ctx.glyphs).toBe(10);
  });

  it("draws nothing for an erasing drag, or any other kind", () => {
    const erasing = new Recorder();
    drawDragGlyphs(erasing, { ...line, erasing: true }, inked());
    expect(erasing.calls).toEqual([]);
    expect(erasing.glyphs).toBe(0);

    const marquee = new Recorder();
    drawDragGlyphs(
      marquee,
      { kind: "marquee", from: { x: 0, y: 0 }, to: { x: 3, y: 3 }, mode: "replace", strayed: true },
      inked(),
    );
    expect(marquee.calls).toEqual([]);
  });
});
