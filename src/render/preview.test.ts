/**
 * The tool cursor's outline.
 *
 * It is the only thing on the canvas that says where a stroke will go, so
 * what it is right about matters: it traces the cells the mark will cover
 * and not the block the nib was cut from. With a double-width brush those
 * are not the same, because a glyph only starts on every second column.
 */

import { describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import { type Cell, EMPTY } from "@/core/grid";
import type { Nib } from "@/core/nib";
import { EMPTY_PHASE } from "@/core/paint";
import { activeLayer, createPlate } from "@/core/plate";
import { selectAll } from "@/core/selection";
import { getTheme } from "@/core/themes";
import { measureCell, type TextMeasurer } from "@/render/metrics";
import { drawToolCursor, type PreviewContext, type ToolCursor } from "@/render/preview";
import type { Canvas2D } from "@/render/renderer";

const MEASURER: TextMeasurer = { font: "", measureText: () => ({ width: 10 }) };
const METRICS = measureCell(
  { family: "mono", size: 10, letterSpacing: 0, lineHeight: 2 },
  MEASURER,
);

/** Records the outline's path and the glyphs ghosted inside it. */
class Recorder {
  xs: number[] = [];
  ys: number[] = [];
  glyphs = 0;

  canvas = { width: 400, height: 400 };
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  lineDashOffset = 0;
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = "source-over";
  font = "";
  textAlign: CanvasTextAlign = "start";
  textBaseline: CanvasTextBaseline = "alphabetic";

  save(): void {}
  restore(): void {}
  beginPath(): void {}
  stroke(): void {}
  setLineDash(): void {}
  clearRect(): void {}
  fillRect(): void {}
  strokeRect(): void {}
  fillText(): void {
    this.glyphs++;
  }
  moveTo(x: number, y: number): void {
    this.mark(x, y);
  }
  lineTo(x: number, y: number): void {
    this.mark(x, y);
  }

  private mark(x: number, y: number): void {
    this.xs.push(x);
    this.ys.push(y);
  }

  /** How many columns the outline spans, which is what it promises. */
  columns(): number {
    return Math.round((Math.max(...this.xs) - Math.min(...this.xs)) / METRICS.cellWidth);
  }

  /** How many rows it spans. */
  rows(): number {
    return Math.round((Math.max(...this.ys) - Math.min(...this.ys)) / METRICS.cellHeight);
  }
}

function context(): PreviewContext {
  const plate = createPlate(24, 16);
  const blank: Cell = { char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT };
  return {
    theme: getTheme("vga"),
    metrics: METRICS,
    viewport: { zoom: 1, offsetX: 0, offsetY: 0 },
    pixelRatio: 1,
    paint: {
      plate,
      layerId: activeLayer(plate).id,
      selection: selectAll(plate.width, plate.height),
    },
    cellFor: () => blank,
    under: () => blank,
    shapeStyle: "outline",
    nib: { width: 1, height: 1, shape: "square" },
    pasteMode: "over",
  };
}

function outline(nib: Nib, char: string): Recorder {
  const ctx = new Recorder();
  const cell: Cell = { char, fg: 1, bg: 2 };
  const base = context();
  const cursor: ToolCursor = {
    x: 10,
    y: 8,
    span: char === "a" ? 1 : 2,
    cell,
    nib,
    phase: EMPTY_PHASE,
  };
  drawToolCursor(ctx as unknown as Canvas2D, cursor, { ...base, cellFor: () => cell });
  return ctx;
}

describe("the tool cursor", () => {
  it("traces the nib itself for a narrow brush", () => {
    const ctx = outline({ width: 6, height: 4, shape: "square" }, "a");
    expect(ctx.columns()).toBe(6);
    expect(ctx.rows()).toBe(4);
    expect(ctx.glyphs).toBe(24);
  });

  /**
   * The bug this is here for: the outline used to be the nib's cells with
   * one spill column added to each, which drew nine columns around an
   * eight-column block -- a column the stroke would never reach.
   */
  it("traces the glyphs rather than the block for a wide brush", () => {
    const ctx = outline({ width: 8, height: 5, shape: "square" }, "漢");
    // Four glyphs across, covering eight columns exactly.
    expect(ctx.columns()).toBe(8);
    expect(ctx.rows()).toBe(5);
    expect(ctx.glyphs).toBe(20);
  });

  it("still reaches both columns of a single wide glyph", () => {
    const ctx = outline({ width: 1, height: 1, shape: "square" }, "漢");
    expect(ctx.columns()).toBe(2);
    expect(ctx.rows()).toBe(1);
    expect(ctx.glyphs).toBe(1);
  });
});
