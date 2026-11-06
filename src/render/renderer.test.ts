import { describe, expect, it } from "vitest";
import { createGrid, type Grid, setCell } from "@/core/grid";
import { rectSelection } from "@/core/selection";
import { getTheme } from "@/core/themes";
import { measureCell, type TextMeasurer } from "@/render/metrics";
import {
  type Canvas2D,
  CHROME,
  type RenderScene,
  renderScene,
  visibleRange,
} from "@/render/renderer";

/** Records every draw call so the renderer can be exercised without a DOM. */
interface Call {
  op: string;
  args: number[];
  text?: string;
  style?: string;
  font?: string;
}

class Recorder implements Canvas2D {
  canvas = { width: 200, height: 100 };
  calls: Call[] = [];
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  font = "";
  textAlign: CanvasTextAlign = "start";
  textBaseline: CanvasTextBaseline = "alphabetic";

  save(): void {}
  restore(): void {}
  beginPath(): void {}
  stroke(): void {}
  setLineDash(): void {}
  clearRect(): void {}

  fillRect(x: number, y: number, w: number, h: number): void {
    this.calls.push({ op: "fillRect", args: [x, y, w, h], style: this.fillStyle });
  }
  strokeRect(x: number, y: number, w: number, h: number): void {
    this.calls.push({ op: "strokeRect", args: [x, y, w, h], style: this.strokeStyle });
  }
  fillText(text: string, x: number, y: number): void {
    this.calls.push({ op: "fillText", args: [x, y], text, style: this.fillStyle, font: this.font });
  }
  moveTo(x: number, y: number): void {
    this.calls.push({ op: "moveTo", args: [x, y], style: this.strokeStyle });
  }
  lineTo(x: number, y: number): void {
    this.calls.push({ op: "lineTo", args: [x, y], style: this.strokeStyle });
  }

  ops(op: string): Call[] {
    return this.calls.filter((c) => c.op === op);
  }
  glyphs(): Call[] {
    return this.ops("fillText");
  }
}

const MEASURER: TextMeasurer = { font: "", measureText: () => ({ width: 10 }) };
const METRICS = measureCell(
  { family: "mono", size: 10, letterSpacing: 0, lineHeight: 1 },
  MEASURER,
);
const THEME = getTheme("vga");

function scene(grid: Grid, overrides: Partial<RenderScene> = {}): RenderScene {
  return {
    grid,
    theme: THEME,
    metrics: METRICS,
    viewport: { zoom: 1, offsetX: 0, offsetY: 0 },
    selection: null,
    cursor: null,
    guideRect: null,
    showGrid: false,
    showCanvasEdge: false,
    backdrop: null,
    ...overrides,
  };
}

function render(grid: Grid, overrides: Partial<RenderScene> = {}, w = 200, h = 100): Recorder {
  const recorder = new Recorder();
  renderScene(recorder, scene(grid, overrides), w, h);
  return recorder;
}

describe("visibleRange", () => {
  it("covers the whole grid when it fits", () => {
    expect(visibleRange(scene(createGrid(4, 3)), 200, 100)).toEqual({ x0: 0, y0: 0, x1: 3, y1: 2 });
  });

  it("clips to the grid rather than overrunning it", () => {
    expect(visibleRange(scene(createGrid(2, 2)), 2000, 2000)).toEqual({
      x0: 0,
      y0: 0,
      x1: 1,
      y1: 1,
    });
  });

  it("skips cells scrolled off the top-left", () => {
    const range = visibleRange(
      scene(createGrid(40, 40), { viewport: { zoom: 1, offsetX: -100, offsetY: -50 } }),
      200,
      100,
    );
    expect(range.x0).toBe(10);
    expect(range.y0).toBe(5);
  });

  it("accounts for zoom", () => {
    const range = visibleRange(
      scene(createGrid(100, 100), { viewport: { zoom: 2, offsetX: 0, offsetY: 0 } }),
      200,
      100,
    );
    expect(range.x1).toBe(10);
    expect(range.y1).toBe(5);
  });
});

describe("renderScene backgrounds", () => {
  it("clears to the theme background first", () => {
    const first = render(createGrid(2, 1)).ops("fillRect")[0]!;
    expect(first.style).toBe(THEME.defaultBg);
    expect(first.args).toEqual([0, 0, 200, 100]);
  });

  it("does not repaint cells that already match the cleared background", () => {
    expect(render(createGrid(4, 2)).ops("fillRect")).toHaveLength(1);
  });

  it("paints only the plate's own extent when a backdrop is set", () => {
    const fills = render(createGrid(4, 2), { backdrop: "#808080" }).ops("fillRect");
    expect(fills[0]!.style).toBe("#808080");
    expect(fills[0]!.args).toEqual([0, 0, 200, 100]);
    // The sheet itself covers only its own cells.
    expect(fills[1]!.style).toBe(THEME.defaultBg);
    expect(fills[1]!.args).toEqual([0, 0, 40, 20]);
  });

  it("offsets the sheet with the viewport", () => {
    const fills = render(createGrid(4, 2), {
      backdrop: "#808080",
      viewport: { zoom: 1, offsetX: 15, offsetY: 5 },
    }).ops("fillRect");
    expect(fills[1]!.args).toEqual([15, 5, 40, 20]);
  });

  it("paints a colored cell", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 1, 0, { char: "a", fg: 1, bg: 2 });
    const fills = render(grid).ops("fillRect");
    expect(fills).toHaveLength(2);
    expect(fills[1]!.style).toBe(THEME.palette[2]);
    expect(fills[1]!.args).toEqual([10, 0, 10, 10]);
  });

  it("merges a run of equal backgrounds into one fill", () => {
    const grid = createGrid(5, 1);
    for (let x = 0; x < 4; x++) setCell(grid, x, 0, { char: "a", fg: 1, bg: 2 });
    const fills = render(grid).ops("fillRect");
    expect(fills).toHaveLength(2);
    expect(fills[1]!.args).toEqual([0, 0, 40, 10]);
  });

  it("breaks the run when the background changes", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(grid, 1, 0, { char: "a", fg: 1, bg: 3 });
    expect(render(grid).ops("fillRect")).toHaveLength(3);
  });
});

describe("renderScene glyphs", () => {
  it("draws nothing for an empty grid", () => {
    expect(render(createGrid(4, 2)).glyphs()).toHaveLength(0);
  });

  it("centres a narrow glyph in its cell", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 1, 0, { char: "a", fg: 1, bg: 2 });
    const glyph = render(grid).glyphs()[0]!;
    expect(glyph.text).toBe("a");
    expect(glyph.args[0]).toBe(15); // cell 1 spans 10..20
  });

  it("centres a wide glyph across both of its columns", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 1, 0, { char: "漢", fg: 1, bg: 2 });
    const glyphs = render(grid).glyphs();
    expect(glyphs).toHaveLength(1); // the continuation cell draws nothing
    expect(glyphs[0]!.args[0]).toBe(20); // centred over 10..30
  });

  it("uses the palette foreground", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 2 });
    expect(render(grid).glyphs()[0]!.style).toBe(THEME.palette[4]);
  });

  it("scales the font with zoom", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    const recorder = render(grid, { viewport: { zoom: 2, offsetX: 0, offsetY: 0 } });
    expect(recorder.glyphs()[0]!.font).toBe("20px mono");
  });

  it("still draws a wide glyph anchored just off the left edge", () => {
    const grid = createGrid(40, 1);
    setCell(grid, 9, 0, { char: "漢", fg: 1, bg: 2 });
    const recorder = render(grid, { viewport: { zoom: 1, offsetX: -100, offsetY: 0 } });
    expect(recorder.glyphs().map((g) => g.text)).toContain("漢");
  });
});

describe("renderScene chrome", () => {
  it("draws the canvas edge when asked", () => {
    const recorder = render(createGrid(4, 2), { showCanvasEdge: true });
    const edge = recorder.ops("strokeRect").find((c) => c.style === CHROME.canvasEdge);
    expect(edge!.args).toEqual([0.5, 0.5, 40, 20]);
  });

  it("draws a dashed guide rectangle", () => {
    const recorder = render(createGrid(8, 6), {
      guideRect: { x: 1, y: 1, width: 6, height: 4 },
    });
    const guide = recorder.ops("strokeRect").find((c) => c.style === CHROME.guide);
    expect(guide!.args).toEqual([10.5, 10.5, 60, 40]);
  });

  it("draws grid lines only when enabled", () => {
    expect(render(createGrid(3, 2)).ops("moveTo")).toHaveLength(0);
    const recorder = render(createGrid(3, 2), { showGrid: true });
    // Four verticals and three horizontals for a 3x2 grid.
    expect(recorder.ops("moveTo")).toHaveLength(7);
  });

  it("boxes the cursor around its cell", () => {
    const recorder = render(createGrid(4, 2), { cursor: { x: 1, y: 1 } });
    const cursor = recorder.ops("strokeRect").find((c) => c.style === CHROME.cursor);
    expect(cursor!.args).toEqual([11, 11, 8, 8]);
  });

  it("widens the cursor over a wide glyph", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, { char: "漢", fg: 1, bg: 2 });
    const recorder = render(grid, { cursor: { x: 0, y: 0 } });
    const cursor = recorder.ops("strokeRect").find((c) => c.style === CHROME.cursor);
    expect(cursor!.args[2]).toBe(18); // two cells wide, less the inset
  });
});

describe("renderScene selection", () => {
  it("tints the selected cells", () => {
    const selection = rectSelection({ x: 1, y: 0, width: 2, height: 1 }, 4, 2);
    const recorder = render(createGrid(4, 2), { selection });
    const tints = recorder.ops("fillRect").filter((c) => c.style === CHROME.selectionFill);
    expect(tints).toHaveLength(2);
    expect(tints[0]!.args).toEqual([10, 0, 10, 10]);
  });

  it("strokes only the outside edges of the selection", () => {
    const selection = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 4, 2);
    const recorder = render(createGrid(4, 2), { selection });
    // A 2x1 selection has six outer edges, not eight.
    expect(recorder.ops("moveTo").filter((c) => c.style === CHROME.selection)).toHaveLength(6);
  });

  it("draws nothing extra without a selection", () => {
    const recorder = render(createGrid(4, 2));
    expect(recorder.ops("fillRect").some((c) => c.style === CHROME.selectionFill)).toBe(false);
  });
});
