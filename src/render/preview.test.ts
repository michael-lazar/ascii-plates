import { describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import {
  ATTR_BOLD,
  ATTR_UNDERLINE,
  type Cell,
  cellWidth,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  setCell,
  WIDE_CONT,
} from "@/core/grid";
import { type Nib, nibRect, SINGLE_CELL } from "@/core/nib";
import { EMPTY_PHASE } from "@/core/paint";
import { activeLayer, compositePlate, createPlate, plateCellCleared } from "@/core/plate";
import { createSpline, resetSplineIds, splinePoint } from "@/core/spline";
import { getTheme } from "@/core/themes";
import { measureCell } from "@/render/metrics";
import {
  drawCropFrame,
  drawDragPreview,
  drawFillPreview,
  drawFloating,
  drawSplines,
  drawToolCursor,
  type PreviewContext,
  previewCells,
  type SplineChrome,
  type ToolCursor,
} from "@/render/preview";
import { type Canvas2D, CHROME } from "@/render/renderer";
import type { Floating } from "@/state/types";

const METRICS = measureCell({
  family: "monospace",
  size: 16,
  letterSpacing: 0,
  lineHeight: 1.2,
  ambiguousWidth: 1,
  blocks: "font",
});

/** Records the marks a preview makes, so it can be drawn without a DOM. */
class Recorder implements Canvas2D {
  canvas = { width: 200, height: 100 };
  calls: Array<{ op: string; style: string; lineWidth: number; dashed: boolean }> = [];
  private dash: number[] = [];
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
    this.calls.push({ op, style, lineWidth: this.lineWidth, dashed: this.dash.length > 0 });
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
  measureText(text: string): { width: number } {
    return { width: text.length * 6 };
  }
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
  setLineDash(segments: number[]): void {
    this.dash = segments;
  }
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
    cleared: () => blank,
    shapeStyle: "outline",
    nib: SINGLE_CELL,
    nibSpan: 1,
    pasteMode: "transparent",
    backdrop: CHROME.backdropDark,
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
    carried: null,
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

  it("draws the guide under the pointer's reach two pixels wide, and the rest as hairlines", () => {
    // A straight guide, so the pointer is plainly on its line.
    const straight = createSpline([splinePoint(2, 2), splinePoint(16, 2)]);
    const ctx = new Recorder();
    drawSplines(
      ctx,
      chrome({ editing: true, splines: [straight], pointer: { x: 9, y: 2 } }),
      context(),
    );
    const curve = ctx.calls.find((c) => c.op === "stroke" && c.style === CHROME.spline);
    const underlay = ctx.calls.find((c) => c.op === "stroke" && c.style === CHROME.splineAlt);
    expect(curve?.lineWidth).toBe(2);
    expect(underlay?.lineWidth).toBe(4);
  });

  it("keeps a guide carried by its line two pixels wide", () => {
    const base = chrome({ editing: true });
    const ctx = new Recorder();
    drawSplines(ctx, { ...base, carried: base.splines[0]!.id }, context());
    const curve = ctx.calls.find((c) => c.op === "stroke" && c.style === CHROME.spline);
    expect(curve?.lineWidth).toBe(2);
  });

  it("lights nothing of the placed guides while a path is being drawn", () => {
    const base = chrome({ editing: true });
    const draft = createSpline([splinePoint(1, 8), splinePoint(6, 9)]);
    const ctx = new Recorder();
    // Over a placed guide's first point, where a press would add a point
    // to the path rather than take hold of it.
    drawSplines(ctx, { ...base, draft, activeId: draft.id, pointer: { x: 2, y: 2 } }, context());
    // Only the path's own two points are filled.
    expect(ctx.inColour(CHROME.spline).filter((op) => op === "fillRect")).toHaveLength(2);
    expect(
      ctx.calls
        .filter((c) => c.op === "stroke" && c.style === CHROME.spline)
        .map((c) => c.lineWidth),
    ).toEqual([1, 1, 1]); // the guide, the path and its trailing stretch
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
 * What the brush under the pointer leaves in the scene.
 *
 * The scene draws these cells in place of the plate's, so each has to be
 * what the composite will leave there: a transparent slot keeps what is
 * underneath, and a background still transparent after the write stays
 * so, for the scene to draw the checker under it.
 */
describe("previewCells under the brush", () => {
  const WIDTH = 20;

  function landed(cell: Cell, under: Cell, x = 2, y = 1): Map<number, Cell> {
    const cursor: ToolCursor = {
      x,
      y,
      cell,
      nib: SINGLE_CELL,
      nibSpan: cellWidth(cell.char) === 2 ? 2 : 1,
      wholeGlyph: false,
      phase: EMPTY_PHASE,
    };
    return previewCells({ cursor }, { ...context(), cellFor: () => cell, under: () => under })!;
  }

  it("lays the brush in its own style, rule and all", () => {
    const cell: Cell = { char: "a", fg: 1, bg: 2, attrs: ATTR_BOLD | ATTR_UNDERLINE };
    const cells = landed(cell, { char: "▲", fg: 3, bg: COLOR_INHERIT });
    expect([...cells]).toEqual([[1 * WIDTH + 2, cell]]);
  });

  it("keeps what is underneath where the brush is transparent", () => {
    const cells = landed(
      { char: "a", fg: COLOR_INHERIT, bg: COLOR_INHERIT },
      {
        char: "▲",
        fg: 3,
        bg: 4,
      },
    );
    expect(cells.get(1 * WIDTH + 2)).toEqual({ char: "a", fg: 3, bg: 4 });
  });

  it("leaves a background that stays transparent for the checker", () => {
    const blank: Cell = { char: "", fg: COLOR_INHERIT, bg: COLOR_INHERIT };
    const cells = landed({ char: "a", fg: 1, bg: COLOR_INHERIT }, blank);
    expect(cells.get(1 * WIDTH + 2)!.bg).toBe(COLOR_INHERIT);
  });

  it("covers both columns of a wide glyph", () => {
    const cells = landed({ char: "漢", fg: 1, bg: 2 }, { char: "▲", fg: 3, bg: 4 });
    expect(cells.get(1 * WIDTH + 2)!.char).toBe("漢");
    expect(cells.get(1 * WIDTH + 3)).toEqual({ char: WIDE_CONT, fg: 1, bg: 2 });
  });

  it("lays nothing for a tool that writes nothing", () => {
    const cursor: ToolCursor = {
      x: 2,
      y: 1,
      cell: null,
      nib: SINGLE_CELL,
      nibSpan: 1,
      wholeGlyph: false,
      phase: EMPTY_PHASE,
    };
    expect(previewCells({ cursor }, context())).toBeNull();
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
  function outline(nib: Nib, char: string): Recorder & { laid: number } {
    const ctx = new Recorder();
    const cell: Cell = { char, fg: 1, bg: 2 };
    const cursor: ToolCursor = {
      x: 8,
      y: 4,
      cell,
      nib,
      nibSpan: char === "a" ? 1 : 2,
      wholeGlyph: false,
      phase: EMPTY_PHASE,
    };
    const preview = { ...context(), cellFor: () => cell };
    drawToolCursor(ctx, cursor, preview);
    // The glyphs are laid by the scene, so they are counted there.
    const laid = [...(previewCells({ cursor }, preview)?.values() ?? [])].filter(
      (c) => c.char !== WIDE_CONT,
    ).length;
    return Object.assign(ctx, { laid });
  }

  it("traces the nib itself for a narrow brush", () => {
    const ctx = outline({ shape: "square", size: 4 }, "a");
    expect(ctx.columns()).toBe(7);
    expect(ctx.rows()).toBe(3);
    expect(ctx.laid).toBe(21);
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
    expect(ctx.laid).toBe(16);
  });

  it("still reaches both columns of a single wide glyph", () => {
    const ctx = outline(SINGLE_CELL, "漢");
    expect(ctx.columns()).toBe(2);
    expect(ctx.rows()).toBe(1);
    expect(ctx.laid).toBe(1);
  });
});

/**
 * A wide glyph is one cell two columns wide. What acts on the glyph --
 * Erase, the dropper, a brush that keeps the character -- acts on it from
 * either half, and is shown round both. A brush with a character of its
 * own lands in the column under the pointer, and the preview shows the
 * glyph's other half cleared, as the write will leave it.
 */
describe("the tool cursor over a wide glyph's right half", () => {
  const WIDTH = 20;
  const recolour = (grid: Grid) => (x: number, y: number) => ({ ...getCell(grid, x, y), bg: 7 });

  /** An emoji at (2, 1) on the active layer, the pointer on its right half. */
  function overEmoji(cellFor: (grid: Grid) => PreviewContext["cellFor"]): {
    preview: PreviewContext;
    cursor: (cell: Cell | null, wholeGlyph?: boolean) => ToolCursor;
  } {
    const base = context();
    const { plate } = base.paint;
    const grid = activeLayer(plate).grid;
    setCell(grid, 2, 1, { char: "😀", fg: 1, bg: 4 });
    const composited = compositePlate(plate);
    const preview: PreviewContext = {
      ...base,
      cellFor: cellFor(grid),
      under: (x, y) => getCell(composited, x, y),
      cleared: plateCellCleared(plate, base.paint.layerId),
    };
    const cursor = (cell: Cell | null, wholeGlyph = false): ToolCursor => ({
      x: 3,
      y: 1,
      cell,
      nib: SINGLE_CELL,
      nibSpan: 1,
      wholeGlyph,
      phase: EMPTY_PHASE,
    });
    return { preview, cursor };
  }

  it("outlines the pointer's cell, and previews the whole glyph recoloured", () => {
    const { preview, cursor } = overEmoji(recolour);
    const tool = cursor(preview.cellFor(3, 1));
    const ctx = new Recorder();
    drawToolCursor(ctx, tool, preview);
    expect(ctx.columns()).toBe(1);
    const cells = previewCells({ cursor: tool }, preview)!;
    expect(cells.get(1 * WIDTH + 2)).toMatchObject({ char: "😀", bg: 7 });
    expect(cells.get(1 * WIDTH + 3)).toMatchObject({ char: WIDE_CONT, bg: 7 });
  });

  /**
   * The fault this is here for: widened to the whole of every glyph it
   * touched, a large nib's outline grew a bump wherever its edge crossed
   * a wide glyph.
   */
  it("keeps a large nib's outline to the nib where its edge crosses a glyph", () => {
    const { preview, cursor } = overEmoji(recolour);
    const nib: Nib = { shape: "square", size: 3 };
    // Its left edge on column 3, the emoji's right half.
    const x = 3 - nibRect(nib).x;
    const across = nibRect(nib).width;
    const brush = { ...cursor(preview.cellFor(x, 1)), x, nib };
    const painted = new Recorder();
    drawToolCursor(painted, brush, preview);
    expect(painted.columns()).toBe(across);
    // The preview still recolours the emoji whole.
    expect(previewCells({ cursor: brush }, preview)!.get(1 * WIDTH + 2)).toMatchObject({
      char: "😀",
      bg: 7,
    });

    const erased = new Recorder();
    drawToolCursor(erased, { ...cursor(null), x, nib }, preview);
    expect(erased.columns()).toBe(across);
  });

  it("outlines the pointer's cell for Erase", () => {
    const { preview, cursor } = overEmoji(() => () => ({ char: EMPTY, fg: 0, bg: 0 }));
    const ctx = new Recorder();
    drawToolCursor(ctx, cursor(null), preview);
    expect(ctx.columns()).toBe(1);
  });

  it("outlines the whole glyph for the dropper, which picks it up whole", () => {
    const { preview, cursor } = overEmoji(() => () => ({ char: EMPTY, fg: 0, bg: 0 }));
    const ctx = new Recorder();
    drawToolCursor(ctx, cursor(null, true), preview);
    expect(ctx.columns()).toBe(2);
  });

  it("lays a narrow character in the column, and clears the glyph's left half", () => {
    const ink: Cell = { char: "a", fg: 1, bg: 2 };
    const { preview, cursor } = overEmoji(() => () => ink);
    const tool = cursor(ink);
    const ctx = new Recorder();
    drawToolCursor(ctx, tool, preview);
    expect(ctx.columns()).toBe(1);
    const cells = previewCells({ cursor: tool }, preview)!;
    expect(cells.get(1 * WIDTH + 3)).toEqual(ink);
    expect(cells.get(1 * WIDTH + 2)!.char).toBe(EMPTY);
  });

  it("clears the right half of a glyph a narrow character lands on the left of", () => {
    const ink: Cell = { char: "a", fg: 1, bg: 2 };
    const { preview, cursor } = overEmoji(() => () => ink);
    const cells = previewCells({ cursor: { ...cursor(ink), x: 2 } }, preview)!;
    expect(cells.get(1 * WIDTH + 2)).toEqual(ink);
    expect(cells.get(1 * WIDTH + 3)!.char).toBe(EMPTY);
  });
});

describe("drawFillPreview", () => {
  const ink: Cell = { char: "#", fg: 1, bg: 2 };
  const region = (cells: Array<[number, number]>) => cells.map(([x, y]) => ({ x, y }));

  it("traces round the region and leaves the glyphs to the scene", () => {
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
    expect(ctx.glyphs).toBe(0);
    expect(ctx.columns()).toBe(3);
    expect(ctx.rows()).toBe(2);
  });

  it("still traces the region when the fill would change nothing", () => {
    const ctx = new Recorder();
    drawFillPreview(ctx, { region: region([[5, 5]]), spots: [] }, context());
    expect(ctx.columns()).toBe(1);
  });
});

/**
 * Everything on its way into the plate, as the scene will draw it in
 * place of the plate's own cells. Laid over the scene instead, a glyph
 * that ran past its cell's edges showed its corners beside the cell
 * covering it.
 */
describe("previewCells", () => {
  const WIDTH = 20;
  const ink: Cell = { char: "#", fg: 1, bg: 2 };
  const inked = (): PreviewContext => ({ ...context(), cellFor: () => ink });
  const line = { kind: "line", from: { x: 1, y: 1 }, to: { x: 5, y: 1 } } as const;
  const keys = (cells: Map<number, Cell> | null) =>
    [...(cells?.keys() ?? [])].sort((a, b) => a - b);

  function holding(rows: string[], at: { x: number; y: number }): Floating {
    const across = (row: string) => [...row].reduce((n, char) => n + cellWidth(char), 0);
    const grid = createGrid(Math.max(...rows.map(across)), rows.length);
    rows.forEach((row, y) => {
      [...row].forEach((char, x) => {
        if (char !== " ") setCell(grid, x, y, { char, fg: 1, bg: 2 });
      });
    });
    return { grid, at } as Floating;
  }

  it("lays the glyphs a line in flight will set down", () => {
    const cells = previewCells({ drag: { ...line, erasing: false } }, inked());
    expect(keys(cells)).toEqual([21, 22, 23, 24, 25]);
  });

  it("lays the cells of a shape in flight", () => {
    const cells = previewCells(
      {
        drag: {
          kind: "shape",
          shape: "box",
          from: { x: 1, y: 1 },
          to: { x: 4, y: 3 },
          square: false,
          centered: false,
          aspect: 1,
          erasing: false,
        },
      },
      inked(),
    );
    // A 4x3 outline: everything but the two cells in the middle.
    expect(cells?.size).toBe(10);
  });

  it("lays nothing for an erasing drag, or any other kind", () => {
    expect(previewCells({ drag: { ...line, erasing: true } }, inked())).toBeNull();
    expect(
      previewCells(
        {
          drag: {
            kind: "marquee",
            from: { x: 0, y: 0 },
            to: { x: 3, y: 3 },
            mode: "replace",
            strayed: true,
            before: null,
          },
        },
        inked(),
      ),
    ).toBeNull();
  });

  it("lays the cells of a held block where it is", () => {
    const cells = previewCells({ floating: holding(["ab", "c "], { x: 3, y: 2 }) }, context());
    expect(keys(cells)).toEqual([2 * WIDTH + 3, 2 * WIDTH + 4, 3 * WIDTH + 3]);
    expect(cells!.get(2 * WIDTH + 4)!.char).toBe("b");
  });

  it("lays the blanks of a held block that have a background", () => {
    const floating = holding(["a "], { x: 3, y: 2 });
    setCell(floating.grid, 1, 0, { char: EMPTY, fg: 0, bg: 4 });
    const cells = previewCells({ floating }, context());
    expect(keys(cells)).toEqual([2 * WIDTH + 3, 2 * WIDTH + 4]);
    expect(cells!.get(2 * WIDTH + 4)!.bg).toBe(4);
  });

  it("leaves out the part of a held block that hangs off the plate", () => {
    // Keyed from out there, a cell left of the plate would wrap round onto
    // the end of the row above, and one past the right onto the next.
    const left = previewCells({ floating: holding(["abc"], { x: -2, y: 1 }) }, context());
    expect(keys(left)).toEqual([1 * WIDTH + 0]);
    const right = previewCells({ floating: holding(["abc"], { x: WIDTH - 1, y: 1 }) }, context());
    expect(keys(right)).toEqual([1 * WIDTH + WIDTH - 1]);
  });

  it("does not wrap a wide glyph's tail past the right edge", () => {
    const cells = previewCells({ floating: holding(["漢"], { x: WIDTH - 1, y: 1 }) }, context());
    expect(keys(cells)).toEqual([1 * WIDTH + WIDTH - 1]);
  });

  it("lays a fill's cells only near the screen", () => {
    const cells: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) cells.push({ x, y });
    const laid = previewCells(
      { plan: { region: cells, spots: cells.map((p) => ({ ...p, cell: ink })) } },
      { ...context(), visible: { x0: 4, y0: 4, x1: 5, y1: 5 } },
    );
    // The two by two on screen, a cell beyond it on each side, and two to
    // the left, where a wide glyph reaching onto the screen could start.
    expect(laid?.size).toBe(5 * 4);
  });

  it("lays later sources over earlier ones", () => {
    const cells = previewCells(
      { floating: holding(["zzzzz"], { x: 1, y: 1 }), drag: { ...line, erasing: false } },
      inked(),
    );
    expect(cells!.get(1 * WIDTH + 3)!.char).toBe("#");
  });
});

describe("drawFloating", () => {
  it("draws only the part of a held block that hangs off the plate", () => {
    const grid = createGrid(3, 1);
    for (let x = 0; x < 3; x++) setCell(grid, x, 0, { char: "a", fg: 1, bg: 2 });
    const ctx = new Recorder();
    drawFloating(ctx, { grid, at: { x: -2, y: 1 } } as Floating, context());
    expect(ctx.glyphs).toBe(2);
  });

  it("leaves the backdrop under a transparent background off the plate", () => {
    const grid = createGrid(3, 1);
    for (let x = 0; x < 3; x++) setCell(grid, x, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
    const ctx = new Recorder();
    drawFloating(ctx, { grid, at: { x: -2, y: 1 } } as Floating, context());
    expect(ctx.glyphs).toBe(2);
    expect(ctx.calls.filter((c) => c.op === "fillRect")).toHaveLength(0);
  });
});

describe("drawCropFrame", () => {
  it("washes what the crop cuts away in the backdrop's colour", () => {
    const ctx = new Recorder();
    // The plate is 20 by 10: this cuts its top two rows and nothing else.
    drawCropFrame(ctx, { x: 0, y: 2, width: 20, height: 8 }, context());
    expect(ctx.inColour(CHROME.backdropDark)).toEqual(["fillRect"]);
  });

  it("washes nothing where the crop only adds room", () => {
    const ctx = new Recorder();
    drawCropFrame(ctx, { x: -2, y: -1, width: 24, height: 12 }, context());
    expect(ctx.inColour(CHROME.backdropDark)).toEqual([]);
  });
});

describe("drawDragPreview", () => {
  const ink = { char: "#", fg: COLOR_INHERIT, bg: COLOR_INHERIT };
  const inked = (): PreviewContext => ({ ...context(), cellFor: () => ink });
  const line = { kind: "line", from: { x: 1, y: 1 }, to: { x: 5, y: 1 } } as const;

  it("draws the chrome round a line and leaves its glyphs to the scene", () => {
    const canvas = new Recorder();
    drawDragPreview(canvas, { ...line, erasing: false }, inked());
    expect(canvas.calls.some((c) => c.op === "stroke")).toBe(true);
    expect(canvas.glyphs).toBe(0);
  });

  it("draws a lasso's trace solid and its closing line dashed, both inverted", () => {
    const ctx = new Recorder();
    const points = [
      { x: 1, y: 1 },
      { x: 5, y: 1 },
      { x: 5, y: 4 },
    ];
    drawDragPreview(ctx, { kind: "lasso", points, mode: "replace", before: null }, inked());
    const strokes = ctx.calls.filter((c) => c.op === "stroke");
    expect(strokes.map((c) => [c.style, c.dashed])).toEqual([
      [CHROME.inverse, false],
      [CHROME.inverse, true],
    ]);
  });

  it("draws the line preview dashed and inverted", () => {
    const ctx = new Recorder();
    drawDragPreview(ctx, { ...line, erasing: false }, inked());
    const strokes = ctx.calls.filter((c) => c.op === "stroke" || c.op === "strokeRect");
    expect(strokes.length).toBeGreaterThan(0);
    expect(strokes.every((c) => c.dashed && c.style === CHROME.inverse)).toBe(true);
  });

  it("draws no closing line for a lasso that has not left its cell", () => {
    const ctx = new Recorder();
    const points = [{ x: 1, y: 1 }];
    drawDragPreview(ctx, { kind: "lasso", points, mode: "replace", before: null }, inked());
    expect(ctx.calls.filter((c) => c.op === "stroke" && c.dashed)).toEqual([]);
  });

  it("draws no marquee for a press that has not left its cell", () => {
    const press = {
      kind: "marquee",
      from: { x: 2, y: 1 },
      to: { x: 2, y: 1 },
      before: null,
    } as const;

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
});
