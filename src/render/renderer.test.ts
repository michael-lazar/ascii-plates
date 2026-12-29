import { describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT, cursorColor, defaultHex, grayOf } from "@/core/colors";
import {
  ATTR_BLINK,
  ATTR_BOLD,
  ATTR_ITALIC,
  ATTR_REVERSE,
  ATTR_STRIKE,
  ATTR_UNDERLINE,
  createGrid,
  type Grid,
  setCell,
} from "@/core/grid";
import { rectSelection, selectionFromMask } from "@/core/selection";
import { getTheme } from "@/core/themes";
import { withAmbiguousWidth } from "@/core/unicode";
import { measureCell, type TextMeasurer } from "@/render/metrics";
import {
  backdropColor,
  type Canvas2D,
  CHROME,
  canvasEdgeColor,
  cellGeometry,
  checkerSquare,
  cursorBlinks,
  type RenderScene,
  renderScene,
  snapX,
  snapY,
  visibleRange,
} from "@/render/renderer";

/** Records every draw call so the renderer can be exercised without a DOM. */
interface Call {
  op: string;
  args: number[];
  text?: string;
  style?: string;
  /** How the mark is composited, for the ones drawn as an inverse. */
  mode?: GlobalCompositeOperation;
  font?: string;
  /** The canvas filter a glyph was drawn through, where one was set. */
  filter?: string;
  dash?: number[];
  dashOffset?: number;
  /** The shadow a fill casts, where one was set. */
  shadow?: string;
}

class Recorder implements Canvas2D {
  canvas = { width: 200, height: 100 };
  calls: Call[] = [];
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  lineDashOffset = 0;
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = "source-over";
  font = "";
  textAlign: CanvasTextAlign = "start";
  textBaseline: CanvasTextBaseline = "alphabetic";
  filter = "none";
  shadowColor = "";
  private saved: string[] = [];

  save(): void {
    this.saved.push(this.shadowColor);
  }
  restore(): void {
    this.shadowColor = this.saved.pop() ?? "";
  }
  private dash: number[] = [];

  beginPath(): void {}
  closePath(): void {
    this.calls.push({ op: "closePath", args: [], style: this.strokeStyle });
  }
  fill(): void {
    this.calls.push({ op: "fill", args: [], style: this.fillStyle });
  }
  stroke(): void {
    this.calls.push({
      op: "stroke",
      args: [],
      style: this.strokeStyle,
      mode: this.globalCompositeOperation,
      dash: [...this.dash],
      dashOffset: this.lineDashOffset,
    });
  }
  setLineDash(segments: number[]): void {
    this.dash = [...segments];
  }
  drawImage(_image: CanvasImageSource, x: number, y: number, w: number, h: number): void {
    this.calls.push({ op: "drawImage", args: [x, y, w, h], style: String(this.globalAlpha) });
  }
  clearRect(): void {}

  fillRect(x: number, y: number, w: number, h: number): void {
    this.calls.push({
      op: "fillRect",
      args: [x, y, w, h],
      style: this.fillStyle,
      ...(this.shadowColor ? { shadow: this.shadowColor } : {}),
    });
  }
  strokeRect(x: number, y: number, w: number, h: number): void {
    this.calls.push({
      op: "strokeRect",
      args: [x, y, w, h],
      style: this.strokeStyle,
      mode: this.globalCompositeOperation,
    });
  }
  measureText(text: string): { width: number } {
    return { width: text.length * 6 };
  }
  fillText(text: string, x: number, y: number): void {
    this.calls.push({
      op: "fillText",
      args: [x, y],
      text,
      style: this.fillStyle,
      font: this.font,
      filter: this.filter,
    });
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
  { family: "mono", size: 10, letterSpacing: 0, lineHeight: 1, ambiguousWidth: 1, blocks: "font" },
  MEASURER,
);
const THEME = getTheme("vga");
/** The paper and ink the VGA theme starts a plate with. */
const PAPER = defaultHex(THEME, "bg", THEME.defaultColors);

function scene(grid: Grid, overrides: Partial<RenderScene> = {}): RenderScene {
  return {
    grid,
    theme: THEME,
    defaultColors: THEME.defaultColors,
    paper: true,
    checker: true,
    metrics: METRICS,
    viewport: { zoom: 1, offsetX: 0, offsetY: 0 },
    selection: null,
    cursor: null,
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

/** The same cell, in a document that has the app draw blocks and shades. */
const DRAWN = measureCell(
  { family: "mono", size: 10, letterSpacing: 0, lineHeight: 1, ambiguousWidth: 1, blocks: "app" },
  MEASURER,
);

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

describe("renderScene mask wash", () => {
  const washes = (recorder: Recorder) =>
    recorder.ops("fillRect").filter((c) => c.style === CHROME.maskWash);

  it("washes the cells the mask hides, a run at a time", () => {
    // Four across, two down: the middle two of the top row show.
    const mask = Uint8Array.from([0, 1, 1, 0, 0, 0, 0, 0]);

    const fills = washes(render(createGrid(4, 2), { maskWash: mask }));

    // One each side of the top row's gap, and the whole bottom row as one.
    expect(fills).toHaveLength(3);
    expect(fills[2]!.args[2]).toBeCloseTo(4 * METRICS.cellWidth, 0);
  });

  it("draws nothing without a mask", () => {
    expect(washes(render(createGrid(4, 2)))).toHaveLength(0);
  });
});

describe("renderScene backgrounds", () => {
  it("clears to the paper first", () => {
    const first = render(createGrid(2, 1)).ops("fillRect")[0]!;
    expect(first.style).toBe(PAPER);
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
    expect(fills[1]!.style).toBe(PAPER);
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

  it("resolves Default against the plate's default colours, not the theme", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    // Default colours of red on blue: the Default cell paints blue and inks red.
    const recorder = render(grid, { defaultColors: { fg: 1, bg: 4 } });
    expect(recorder.ops("fillRect")[0]!.style).toBe(THEME.palette[4]);
    expect(recorder.glyphs()[0]!.style).toBe(THEME.palette[1]);
  });
});

describe("renderScene in grayscale", () => {
  it("paints the paper, the backgrounds and the glyphs in greys as light as their colours", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 1, 0, { char: "a", fg: 1, bg: 2 });
    const recorder = render(grid, { grayscale: true });
    const fills = recorder.ops("fillRect");
    expect(fills[0]!.style).toBe(grayOf(PAPER));
    expect(fills[1]!.style).toBe(grayOf(THEME.palette[2]!));
    expect(recorder.glyphs()[0]!.style).toBe(grayOf(THEME.palette[1]!));
  });

  it("leaves the mask's wash in its colour", () => {
    const mask = Uint8Array.from([0, 1]);
    const recorder = render(createGrid(2, 1), { maskWash: mask, grayscale: true });
    expect(recorder.ops("fillRect").some((c) => c.style === CHROME.maskWash)).toBe(true);
  });

  it("draws an emoji through a grayscale filter, since no fill colour reaches it", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
    setCell(grid, 1, 0, { char: "🍎", fg: 1, bg: COLOR_INHERIT });
    const [letter, emoji] = render(grid, { grayscale: true }).glyphs();
    expect(letter!.filter).toBe("none");
    expect(emoji!.filter).toBe("grayscale(1)");
  });

  it("draws an emoji in colour with grayscale off", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, { char: "🍎", fg: 1, bg: COLOR_INHERIT });
    expect(render(grid).glyphs()[0]!.filter).toBe("none");
  });
});

describe("renderScene without the paper", () => {
  /** A grid with one painted cell and the rest left transparent. */
  function bare(): Grid {
    const grid = createGrid(3, 1);
    setCell(grid, 1, 0, { char: "a", fg: 1, bg: 2 });
    return grid;
  }

  it("draws a checker in two tones of the paper where nothing has a background", () => {
    const fills = render(bare(), { paper: false }).ops("fillRect");
    // The paper tone across the visible range, then the darker squares:
    // at 10px a half cell is too small, so a square is a whole cell, and
    // of the three only the middle one is dark.
    expect(fills[0]!.style).toBe(PAPER);
    expect(fills[1]!.style).not.toBe(PAPER);
    expect(fills[1]!.args).toEqual([10, 0, 10, 10]);
    expect(fills[2]!.style).toBe(THEME.palette[2]);
  });

  it("halves the checker's squares once they are big enough to see", () => {
    const fills = render(bare(), {
      paper: false,
      viewport: { zoom: 3, offsetX: 0, offsetY: 0 },
    }).ops("fillRect");
    // Half a 30px cell each, two darker quarters to every cell.
    const tone = fills[1]!.style;
    const squares = fills.filter((c) => c.style === tone);
    expect(squares).toHaveLength(6);
    expect(squares[0]!.args).toEqual([15, 0, 15, 15]);
    expect(squares[3]!.args).toEqual([0, 15, 15, 15]);
  });

  it("still paints a cell's own background over the checker", () => {
    const fills = render(bare(), { paper: false }).ops("fillRect");
    const painted = fills.find((c) => c.style === THEME.palette[2]);
    expect(painted?.args).toEqual([10, 0, 10, 10]);
  });

  it("paints a Default background, since it is the paper's colour asked for", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: COLOR_DEFAULT });
    const fills = render(grid, { paper: false }).ops("fillRect");
    // The checker's paper tone, its two squares, then the cell in paper.
    expect(fills.at(-1)!.style).toBe(PAPER);
    expect(fills.at(-1)!.args).toEqual([0, 0, 10, 10]);
  });

  it("leaves transparent cells clear with the checker off, as an export does", () => {
    const fills = render(bare(), { paper: false, checker: false }).ops("fillRect");
    expect(fills).toHaveLength(1);
    expect(fills[0]!.style).toBe(THEME.palette[2]);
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
    // The family is quoted: a bare name is not always valid CSS.
    expect(recorder.glyphs()[0]!.font).toBe('20px "mono", monospace');
  });

  it("still draws a wide glyph anchored just off the left edge", () => {
    const grid = createGrid(40, 1);
    setCell(grid, 9, 0, { char: "漢", fg: 1, bg: 2 });
    const recorder = render(grid, { viewport: { zoom: 1, offsetX: -100, offsetY: 0 } });
    expect(recorder.glyphs().map((g) => g.text)).toContain("漢");
  });
});

/** The one-pixel rules drawn in the ink colour: the decorations. */
const rules = (recorder: Recorder, ink: string) =>
  recorder.ops("fillRect").filter((c) => c.style === ink && c.args[3] === 1);

describe("styled glyphs", () => {
  it("sets a bold or italic glyph in that face, and the next plain one plain", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2, attrs: ATTR_BOLD | ATTR_ITALIC });
    setCell(grid, 1, 0, { char: "b", fg: 1, bg: 2, attrs: ATTR_UNDERLINE });
    setCell(grid, 2, 0, { char: "c", fg: 1, bg: 2, attrs: ATTR_BOLD });
    expect(
      render(grid)
        .glyphs()
        .map((g) => g.font),
    ).toEqual([
      'italic bold 10px "mono", monospace',
      '10px "mono", monospace',
      'bold 10px "mono", monospace',
    ]);
  });

  it("still scales a styled font with the zoom", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2, attrs: ATTR_ITALIC });
    const recorder = render(grid, { viewport: { zoom: 2, offsetX: 0, offsetY: 0 } });
    expect(recorder.glyphs()[0]!.font).toBe('italic 20px "mono", monospace');
  });

  it("underlines below the baseline and strikes above it, in the ink", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 2, attrs: ATTR_UNDERLINE });
    setCell(grid, 1, 0, { char: "b", fg: 4, bg: 2, attrs: ATTR_STRIKE });
    const [under, strike] = rules(render(grid), THEME.palette[4]!);
    // A ten-pixel cell with its baseline at 8.5: the underline sits under
    // it, kept inside the cell, and the strike crosses the x-height.
    expect(under!.args).toEqual([0, 9, 10, 1]);
    expect(strike!.args).toEqual([10, 5, 10, 1]);
  });

  it("joins an underlined run into one unbroken line", () => {
    const grid = createGrid(3, 1);
    for (let x = 0; x < 3; x++) {
      setCell(grid, x, 0, { char: "a", fg: 4, bg: 2, attrs: ATTR_UNDERLINE });
    }
    const spans = rules(render(grid), THEME.palette[4]!).map((c) => [
      c.args[0],
      c.args[0]! + c.args[2]!,
    ]);
    expect(spans).toEqual([
      [0, 10],
      [10, 20],
      [20, 30],
    ]);
  });

  it("underlines a wide glyph across both of its columns", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "漢", fg: 4, bg: 2, attrs: ATTR_UNDERLINE });
    expect(rules(render(grid), THEME.palette[4]!).map((c) => c.args[2])).toEqual([20]);
  });

  it("leaves a block element as the shape it is", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "▄", fg: 4, bg: 2, attrs: ATTR_UNDERLINE | ATTR_ITALIC });
    const recorder = render(grid, { metrics: DRAWN });
    expect(recorder.glyphs()).toHaveLength(0);
    expect(rules(recorder, THEME.palette[4]!)).toHaveLength(0);
  });
});

describe("renderScene reverse and blink", () => {
  it("fills a reversed cell with its ink and cuts the glyph out in its background", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 2, attrs: ATTR_REVERSE });
    const recorder = render(grid);
    const fill = recorder.ops("fillRect").find((c) => c.style === THEME.palette[4]);
    expect(fill!.args).toEqual([0, 0, 10, 10]);
    expect(recorder.glyphs()[0]!.style).toBe(THEME.palette[2]);
  });

  it("cuts a reversed glyph with no background of its own out in the paper", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: COLOR_INHERIT, attrs: ATTR_REVERSE });
    const recorder = render(grid, { paper: false, checker: false });
    expect(recorder.ops("fillRect").map((c) => c.style)).toEqual([THEME.palette[4]]);
    expect(recorder.glyphs()[0]!.style).toBe(PAPER);
  });

  it("fills both columns of a reversed wide glyph", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "漢", fg: 4, bg: 2, attrs: ATTR_REVERSE });
    const fill = render(grid)
      .ops("fillRect")
      .find((c) => c.style === THEME.palette[4]);
    expect(fill!.args).toEqual([0, 0, 20, 10]);
  });

  it("draws a blinking glyph when lit, and only its background when dark", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 2, attrs: ATTR_BLINK | ATTR_UNDERLINE });
    const lit = render(grid);
    const dark = render(grid, { blinkLit: false });

    expect(lit.glyphs()).toHaveLength(1);
    expect(rules(lit, THEME.palette[4]!)).toHaveLength(1);
    expect(dark.glyphs()).toHaveLength(0);
    expect(rules(dark, THEME.palette[4]!)).toHaveLength(0);
    expect(dark.ops("fillRect").some((c) => c.style === THEME.palette[2])).toBe(true);
  });

  it("leaves glyphs that do not blink alone on the dark half", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 2, attrs: ATTR_BLINK });
    setCell(grid, 1, 0, { char: "b", fg: 4, bg: 2 });
    expect(
      render(grid, { blinkLit: false })
        .glyphs()
        .map((c) => c.text),
    ).toEqual(["b"]);
  });

  it("keeps a reversed cell's ink on the dark half of a blink", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 2, attrs: ATTR_BLINK | ATTR_REVERSE });
    const dark = render(grid, { blinkLit: false });
    expect(dark.glyphs()).toHaveLength(0);
    expect(dark.ops("fillRect").some((c) => c.style === THEME.palette[4])).toBe(true);
  });
});

describe("backdropColor", () => {
  it("is dark in the dark appearance and light in the light one", () => {
    expect(backdropColor("dark", "appearance", "#ffffff")).toBe(CHROME.backdropDark);
    expect(backdropColor("light", "appearance", "#000000")).toBe(CHROME.backdropLight);
  });

  it("is dark behind a dark canvas and light behind a light one, matching the canvas", () => {
    expect(backdropColor("light", "paper", "#000000")).toBe(CHROME.backdropDark);
    expect(backdropColor("light", "paper", "#0000aa")).toBe(CHROME.backdropDark);
    expect(backdropColor("dark", "paper", "#ffffff")).toBe(CHROME.backdropLight);
    expect(backdropColor("dark", "paper", "#aaaaaa")).toBe(CHROME.backdropLight);
  });

  it("is the one asked for whatever the appearance and canvas", () => {
    expect(backdropColor("light", "dark", "#ffffff")).toBe(CHROME.backdropDark);
    expect(backdropColor("dark", "light", "#000000")).toBe(CHROME.backdropLight);
  });
});

describe("renderScene chrome", () => {
  it("casts the canvas's shadow on the backdrop when asked", () => {
    const fills = render(createGrid(4, 2), {
      showCanvasEdge: true,
      backdrop: CHROME.backdropDark,
    }).ops("fillRect");
    const shadowed = fills.filter((c) => c.shadow === CHROME.canvasShadow);
    expect(shadowed.map((c) => c.args)).toEqual([[0, 0, 40, 20]]);
    // Cast before the paper, which is drawn without one.
    expect(fills.indexOf(shadowed[0]!)).toBe(1);
    expect(fills[2]!.shadow).toBeUndefined();
  });

  it("casts the shadow from the crop area, and lays paper where it adds room", () => {
    const fills = render(createGrid(4, 2), {
      showCanvasEdge: true,
      backdrop: CHROME.backdropDark,
      sheet: { x: -1, y: 1, width: 3, height: 2 },
    }).ops("fillRect");
    const shadowed = fills.filter((c) => c.shadow === CHROME.canvasShadow);
    expect(shadowed.map((c) => c.args)).toEqual([[-10, 10, 30, 20]]);
    // After the edge line, the room, then the plate, both in the paper and
    // neither shadowed.
    expect(fills[6]!.args).toEqual([-10, 10, 30, 20]);
    expect(fills[7]!.args).toEqual([0, 0, 40, 20]);
    expect(fills[6]!.style).toBe(fills[7]!.style);
    expect(fills[6]!.shadow).toBeUndefined();
  });

  it("draws a line touching the canvas, over its shadow", () => {
    const fills = render(createGrid(4, 2), {
      showCanvasEdge: true,
      backdrop: CHROME.backdropDark,
    }).ops("fillRect");
    const lines = fills.filter((c) => c.style === CHROME.canvasEdgeOnDark);
    expect(lines.map((c) => c.args)).toEqual([
      [-1, -1, 42, 1],
      [-1, 20, 42, 1],
      [-1, 0, 1, 20],
      [40, 0, 1, 20],
    ]);
    expect(lines.some((c) => c.shadow)).toBe(false);
    expect(fills.indexOf(lines[0]!)).toBeGreaterThan(
      fills.findIndex((c) => c.shadow === CHROME.canvasShadow),
    );
  });

  it("draws the line round the crop area while one is framed", () => {
    const fills = render(createGrid(4, 2), {
      showCanvasEdge: true,
      backdrop: CHROME.backdropLight,
      sheet: { x: -1, y: 1, width: 3, height: 2 },
    }).ops("fillRect");
    const lines = fills.filter((c) => c.style === CHROME.canvasEdgeOnLight);
    expect(lines[0]!.args).toEqual([-11, 9, 32, 1]);
  });

  it("sets the line off the backdrop: lighter on the dark one, darker on the light", () => {
    expect(canvasEdgeColor(CHROME.backdropDark)).toBe(CHROME.canvasEdgeOnDark);
    expect(canvasEdgeColor(CHROME.backdropLight)).toBe(CHROME.canvasEdgeOnLight);
  });

  it("casts no shadow and draws no line with no backdrop to cast it on", () => {
    const fills = render(createGrid(4, 2), { showCanvasEdge: true }).ops("fillRect");
    expect(fills.some((c) => c.shadow)).toBe(false);
    expect(fills.some((c) => c.style === CHROME.canvasEdgeOnLight)).toBe(false);
  });

  it("divides the area into thirds across and down", () => {
    const area = { x: 1, y: 0, width: 6, height: 6 };
    const recorder = render(createGrid(8, 6), { guides: { area, reach: area, divisions: 3 } });
    const lines = recorder.ops("moveTo").filter((c) => c.style === CHROME.guide);
    // Two verticals at columns 3 and 5, two horizontals at rows 2 and 4,
    // running edge to edge of the area.
    expect(lines.map((c) => c.args)).toEqual([
      [30.5, 0.5],
      [10.5, 20.5],
      [50.5, 0.5],
      [10.5, 40.5],
    ]);
  });

  it("puts a third where it falls, between cell edges if need be", () => {
    const area = { x: 0, y: 0, width: 4, height: 2 };
    const recorder = render(createGrid(4, 2), { guides: { area, reach: area, divisions: 3 } });
    const first = recorder.ops("moveTo").find((c) => c.style === CHROME.guide)!;
    expect(first.args[0]).toBe(Math.round(40 / 3) + 0.5);
  });

  it("runs the thirds out to the border, through its cells' middles", () => {
    // A border at the sheet's edge: the thirds are of the inside, and the
    // lines carry on into the border cells as far as its rule, which runs
    // through their middles.
    const rule = { x: 0.5, y: 0.5, width: 7, height: 4 };
    const recorder = render(createGrid(8, 5), {
      guides: { area: { x: 1, y: 1, width: 6, height: 3 }, reach: rule, divisions: 3 },
    });
    const lines = recorder.ops("moveTo").filter((c) => c.style === CHROME.guide);
    const ends = recorder.ops("lineTo").filter((c) => c.style === CHROME.guide);
    expect(lines.map((c) => c.args)).toEqual([
      [30.5, 5.5],
      [5.5, 20.5],
      [50.5, 5.5],
      [5.5, 30.5],
    ]);
    expect(ends.map((c) => c.args)).toEqual([
      [30.5, 45.5],
      [75.5, 20.5],
      [50.5, 45.5],
      [75.5, 30.5],
    ]);
  });

  it("divides the area into halves, quarters or fifths", () => {
    const area = { x: 0, y: 0, width: 10, height: 10 };
    const across = (divisions: number) =>
      render(createGrid(10, 10), { guides: { area, reach: area, divisions } })
        .ops("moveTo")
        .filter((c) => c.style === CHROME.guide && c.args[1] === 0.5)
        .map((c) => c.args[0]);
    expect(across(2)).toEqual([50.5]);
    expect(across(4)).toEqual([25.5, 50.5, 75.5]);
    expect(across(5)).toEqual([20.5, 40.5, 60.5, 80.5]);
  });

  it("draws no guides unless asked", () => {
    expect(
      render(createGrid(8, 6))
        .ops("moveTo")
        .some((c) => c.style === CHROME.guide),
    ).toBe(false);
  });

  it("draws grid lines only when enabled", () => {
    expect(render(createGrid(3, 2)).ops("moveTo")).toHaveLength(0);
    const recorder = render(createGrid(3, 2), { showGrid: true });
    // Four verticals and three horizontals for a 3x2 grid.
    expect(recorder.ops("moveTo")).toHaveLength(7);
  });

  /** The fill the cursor is drawn in over the VGA paper. */
  const CURSOR = cursorColor(PAPER);
  const cursorFills = (recorder: Recorder) =>
    recorder.ops("fillRect").filter((c) => c.style === CURSOR);

  it("draws the cursor as an underline along the foot of its cell", () => {
    const recorder = render(createGrid(4, 2), { cursor: { x: 1, y: 1 } });

    // Column 1 of row 1, full cell width, an eighth of the cell's height
    // rounded to a whole pixel and sitting on the cell's bottom edge.
    const [line] = cursorFills(recorder);
    expect(line!.args).toEqual([10, 19, 10, 1]);
  });

  it("underlines both columns of a wide glyph", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, { char: "漢", fg: 1, bg: 2 });
    const recorder = render(grid, { cursor: { x: 0, y: 0 } });

    const line = recorder.ops("fillRect").find((c) => c.style === cursorColor(THEME.palette[2]!));
    expect(line!.args[2]).toBe(20);
  });

  it("takes the cursor's colour from the background it sits on", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 2, 0, { char: "A", fg: 15, bg: 1 });
    const recorder = render(grid, { cursor: { x: 2, y: 0 } });

    const blue = THEME.palette[1]!;
    expect(recorder.ops("fillRect").some((c) => c.style === cursorColor(blue))).toBe(true);
  });

  it("lights the whole cell as a block, with the glyph in the background's colour", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 1, 0, { char: "A", fg: 15, bg: 1 });
    const recorder = render(grid, { cursor: { x: 1, y: 0 }, cursorStyle: "block" });

    const blue = THEME.palette[1]!;
    const block = recorder.ops("fillRect").find((c) => c.style === cursorColor(blue));
    expect(block!.args).toEqual([10, 0, 10, 10]);
    // Drawn once as art and once knocked out of the block.
    const glyphs = recorder.glyphs().filter((c) => c.text === "A");
    expect(glyphs.map((c) => c.style)).toEqual([THEME.palette[15], blue]);
  });

  it("lights a half block's ink as well as its paper under a block cursor", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 1, 0, { char: "▀", fg: 4, bg: 1 });
    const recorder = render(grid, {
      metrics: DRAWN,
      cursor: { x: 1, y: 0 },
      cursorStyle: "block",
    });

    const fills = recorder.ops("fillRect");
    const block = fills.findIndex((c) => c.style === cursorColor(THEME.palette[1]!));
    const ink = fills.findIndex((c) => c.style === cursorColor(THEME.palette[4]!));
    expect(block).toBeGreaterThanOrEqual(0);
    // The top half is drawn over the block, not cut out of it in blue.
    expect(ink).toBeGreaterThan(block);
    expect(fills.slice(block).some((c) => c.style === THEME.palette[1])).toBe(false);
  });

  it("dots an outline round the cell, a pixel inside its edges", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 1, 0, { char: "A", fg: 15, bg: 1 });
    const recorder = render(grid, { cursor: { x: 1, y: 0 }, cursorStyle: "outline" });

    // The cell is x 10 to 20, y 0 to 10: the dots run along x 10 and 19
    // and y 0 and 9, every other pixel, and nothing inside.
    const dots = recorder.ops("moveTo").map((c) => c.args as [number, number]);
    expect(dots.length).toBeGreaterThan(0);
    for (const [x, y] of dots) {
      expect(x === 10 || x === 19 || y === 0 || y === 9).toBe(true);
      expect((x + y) % 2).toBe(0);
    }
    // The cell is left as it is: no block lit, and the glyph drawn once.
    expect(recorder.glyphs().filter((c) => c.text === "A")).toHaveLength(1);
  });

  /**
   * The fault this is here for: the dots were placed on whole CSS pixels,
   * so on a Retina screen a cell edge on an odd device pixel had its
   * outline a device pixel off it, and a glyph that runs to the cell's
   * edges poked out past the box on one side.
   */
  it("keeps the outline on the device pixel the cell's edge is on", () => {
    const grid = createGrid(4, 1);
    const recorder = render(grid, {
      cursor: { x: 1, y: 0 },
      cursorStyle: "outline",
      pixelRatio: 2,
      viewport: { zoom: 1, offsetX: 0.5, offsetY: 0 },
    });

    // The cell runs from x 10.5 to 20.5: device pixels 21 to 41.
    const xs = recorder.ops("moveTo").map((c) => (c.args as [number, number])[0]);
    expect(Math.min(...xs)).toBe(10.5);
    const rights = recorder.ops("lineTo").map((c) => (c.args as [number, number])[0]);
    expect(Math.max(...rights)).toBe(20.5);
  });

  it("hides the cursor on the dark half of a blink", () => {
    const shown = render(createGrid(4, 2), { cursor: { x: 1, y: 1 } });
    const hidden = render(createGrid(4, 2), { cursor: { x: 1, y: 1 }, cursorVisible: false });

    expect(cursorFills(shown)).toHaveLength(1);
    expect(cursorFills(hidden)).toHaveLength(0);
  });
});

/**
 * The fault this is here for: where the app draws the shades, a cell's
 * edges went to the dot grid, which at 1167% moved them several pixels,
 * and the grid and the cursor went with them; the glyph was set from the
 * cell's exact edges and stood off to one side of the cell drawn round it.
 */
describe("glyph placement in a snapped cell", () => {
  it("centres a glyph in its cell as the cell is snapped", () => {
    const grid = createGrid(6, 2);
    setCell(grid, 3, 1, { char: "▲", fg: 15, bg: -1 });
    const viewport = { zoom: 11.67, offsetX: 0, offsetY: 0 };
    const recorder = render(grid, { metrics: DRAWN, viewport }, 2000, 2000);

    const [x, y] = recorder.glyphs()[0]!.args as [number, number];
    const geom = cellGeometry(DRAWN, viewport);
    const [left, width] = snapX(geom, 3, 4);
    const [top, height] = snapY(geom, 1, 2);
    expect(x).toBeCloseTo(left + width / 2);
    // The baseline keeps its distance from the row's middle.
    expect(y - (top + height / 2)).toBeCloseTo(DRAWN.baseline * 11.67 - geom.height / 2);
  });
});

/**
 * The brush under the pointer, drawn as part of the art. Laid over it
 * instead, the corners of a glyph that runs to its cell's edges, such as
 * Menlo's ▲, showed past the one covering it.
 */
describe("overlay", () => {
  it("draws its cells in place of the grid's", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 1, 0, { char: "▲", fg: 15, bg: 1 });
    const recorder = render(grid, {
      overlay: new Map([[1, { char: "a", fg: 15, bg: 2 }]]),
    });

    const glyphs = recorder.glyphs().map((c) => c.text);
    expect(glyphs).toContain("a");
    expect(glyphs).not.toContain("▲");
    const fills = recorder.ops("fillRect").map((c) => c.style);
    expect(fills).toContain(THEME.palette[2]);
    expect(fills).not.toContain(THEME.palette[1]);
  });
});

describe("cursorColor", () => {
  it("sends each channel to the far end from the background's", () => {
    expect(cursorColor("#000000")).toBe("#ffffff");
    expect(cursorColor("#ffffff")).toBe("#000000");
    expect(cursorColor("#0000aa")).toBe("#ffff00");
  });

  it("stays clear of a middle grey, which a plain inverse would not", () => {
    expect(cursorColor("#808080")).toBe("#000000");
    expect(cursorColor("#7f7f7f")).toBe("#ffffff");
  });
});

describe("cursorBlinks", () => {
  it("holds the plain underline and the outline steady", () => {
    expect(cursorBlinks("underline")).toBe(false);
    expect(cursorBlinks("blinking-underline")).toBe(true);
    expect(cursorBlinks("block")).toBe(true);
    expect(cursorBlinks("outline")).toBe(false);
  });
});

describe("renderScene background seams", () => {
  it("makes neighbouring rows meet exactly, leaving no seam", () => {
    // Cell sizes are fractional, so unrounded fills leave an antialiased
    // sliver between rows -- pale lines across a coloured canvas.
    const grid = createGrid(3, 3);
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) setCell(grid, x, y, { char: "", fg: 0, bg: 1 });
    }
    const metrics = measureCell(
      {
        family: "mono",
        size: 10,
        letterSpacing: 0,
        lineHeight: 1.15,
        ambiguousWidth: 1,
        blocks: "font",
      },
      MEASURER,
    );
    const recorder = render(grid, { metrics, viewport: { zoom: 1, offsetX: 0.5, offsetY: 0.5 } });

    const rows = recorder
      .ops("fillRect")
      .filter((c) => (c.args[3] ?? 0) > 0 && (c.args[3] ?? 0) < 20);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const call of rows) {
      expect(Number.isInteger(call.args[0])).toBe(true);
      expect(Number.isInteger(call.args[1])).toBe(true);
      expect(Number.isInteger(call.args[2])).toBe(true);
      expect(Number.isInteger(call.args[3])).toBe(true);
    }
    // Each row starts exactly where the one above it ended.
    const sorted = [...rows].sort((a, b) => a.args[1]! - b.args[1]!);
    for (let i = 1; i < sorted.length; i++) {
      const above = sorted[i - 1]!;
      const below = sorted[i]!;
      if (above.args[1] === below.args[1]) continue;
      expect(below.args[1]).toBe(above.args[1]! + above.args[3]!);
    }
  });
});

describe("renderScene selection", () => {
  it("does not tint the selected cells", () => {
    // The artwork's own colours have to read true inside a selection, so
    // the selection is an outline and nothing more.
    const selection = rectSelection({ x: 1, y: 0, width: 2, height: 1 }, 4, 2);

    const plain = render(createGrid(4, 2));
    const selected = render(createGrid(4, 2), { selection });

    expect(selected.ops("fillRect")).toHaveLength(plain.ops("fillRect").length);
  });

  /** The outline's loops, each as the corners it turns at. */
  function loops(recorder: Recorder): number[][][] {
    const out: number[][][] = [];
    for (const call of recorder.calls) {
      if (call.style !== CHROME.selection) continue;
      if (call.op === "moveTo") out.push([call.args]);
      else if (call.op === "lineTo") out.at(-1)!.push(call.args);
    }
    return out;
  }

  it("strokes only the outside edges of the selection, as one closed loop", () => {
    const selection = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 4, 2);
    const recorder = render(createGrid(4, 2), { selection });
    // A 2x1 selection is a single rectangle: four corners, not six edges
    // drawn one by one, so the dashes run on unbroken round it.
    const outline = loops(recorder);
    expect(outline).toHaveLength(1);
    expect(outline[0]).toHaveLength(4);
    expect(recorder.ops("closePath").filter((c) => c.style === CHROME.selection)).toHaveLength(1);
  });

  it("outlines a stencil of its own at its corner, off the plate's edges too", () => {
    // A held block's shape, two by one, hanging a column off the left.
    const shape = selectionFromMask(new Uint8Array([1, 1]), 2, 1)!;
    const at = render(createGrid(4, 2), { selection: shape, selectionAt: { x: -1, y: 1 } });
    const home = render(createGrid(4, 2), { selection: shape });
    const [moved] = loops(at);
    const [still] = loops(home);
    const cell = { x: moved![0]![0]! - still![0]![0]!, y: moved![0]![1]! - still![0]![1]! };
    expect(cell.x).toBeLessThan(0);
    expect(cell.y).toBeGreaterThan(0);
    // The whole outline is drawn, the part off the plate included.
    expect(moved).toHaveLength(4);
    expect(moved!.map(([x, y]) => [x! - cell.x, y! - cell.y])).toEqual(still);
  });

  it("puts a corner only where the outline turns", () => {
    // An L: three cells down the left, one more along the bottom.
    const mask = new Uint8Array([1, 0, 1, 0, 1, 1]);
    const recorder = render(createGrid(2, 3), { selection: selectionFromMask(mask, 2, 3) });
    const outline = loops(recorder);
    expect(outline).toHaveLength(1);
    expect(outline[0]).toHaveLength(6);
  });

  it("outlines a hole as a loop of its own", () => {
    const mask = new Uint8Array([1, 1, 1, 1, 0, 1, 1, 1, 1]);
    const recorder = render(createGrid(3, 3), { selection: selectionFromMask(mask, 3, 3) });
    expect(loops(recorder).map((loop) => loop.length)).toEqual([4, 4]);
  });

  it("closes every loop where cells touch only at a corner", () => {
    const mask = new Uint8Array([1, 0, 0, 1]);
    const recorder = render(createGrid(2, 2), { selection: selectionFromMask(mask, 2, 2) });
    const outline = loops(recorder);
    // However the walk turns at the shared corner, it uses every edge once
    // and ends where it began.
    expect(outline.flat()).toHaveLength(8);
    expect(recorder.ops("closePath").filter((c) => c.style === CHROME.selection)).toHaveLength(
      outline.length,
    );
  });

  it("lays the ants over a pale underlay, so they read on any artwork", () => {
    const selection = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 4, 2);
    const recorder = render(createGrid(4, 2), { selection });

    const strokes = recorder.ops("stroke");
    expect(strokes.map((c) => c.style)).toContain(CHROME.selectionAlt);
    expect(strokes.map((c) => c.style)).toContain(CHROME.selection);
    // The pale pass goes down first, under the dashes.
    expect(strokes.findIndex((c) => c.style === CHROME.selectionAlt)).toBeLessThan(
      strokes.findIndex((c) => c.style === CHROME.selection),
    );
  });

  it("offsets the dashes by the ant phase, which is what makes them crawl", () => {
    const selection = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 4, 2);

    const still = render(createGrid(4, 2), { selection });
    const moved = render(createGrid(4, 2), { selection, antPhase: 3 });

    expect(still.ops("stroke").find((c) => c.style === CHROME.selection)!.dashOffset).toBe(0);
    expect(moved.ops("stroke").find((c) => c.style === CHROME.selection)!.dashOffset).toBe(-3);
  });

  it("draws no outline without a selection", () => {
    const recorder = render(createGrid(4, 2));
    expect(recorder.ops("moveTo").some((c) => c.style === CHROME.selection)).toBe(false);
  });
});

/*
 * The seams.
 *
 * Both halves of the reported fault: a wall of FULL BLOCK drawn as text
 * comes out striped, because the font's block is an em tall and the cell
 * is not; and a run of background snapped to a whole CSS pixel still
 * lands halfway through a real one wherever the display ratio is not an
 * integer. Either way the plate shows pale lines through a solid fill.
 */
describe("renderScene seams", () => {
  /** Fractional in both axes, which is what every real font gives. */
  const ODD = measureCell(
    {
      family: "mono",
      size: 16,
      letterSpacing: 0,
      lineHeight: 1.2,
      ambiguousWidth: 1,
      blocks: "font",
    },
    { font: "", measureText: () => ({ width: 9.6328125 }) },
  );

  function blocks(width: number, height: number, char = "█"): Grid {
    const grid = createGrid(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) setCell(grid, x, y, { char, fg: 0, bg: -1 });
    }
    return grid;
  }

  /**
   * Every fill the glyph pass made, in the order it made them. The cells
   * below all carry the default background, which the clear has already
   * painted, so the clear is the only fill before them.
   */
  function glyphFills(recorder: Recorder): Call[] {
    return recorder.ops("fillRect").slice(1);
  }

  /** Whether a position lands on a whole device pixel. */
  function whole(value: number, ratio: number): boolean {
    return Math.abs(value * ratio - Math.round(value * ratio)) < 1e-9;
  }

  /** The same, in a document that has the app draw blocks and shades. */
  const ODD_DRAWN = measureCell(
    {
      family: "mono",
      size: 16,
      letterSpacing: 0,
      lineHeight: 1.2,
      ambiguousWidth: 1,
      blocks: "app",
    },
    { font: "", measureText: () => ({ width: 9.6328125 }) },
  );

  it("leaves a block element and a shade to the font where the document says so", () => {
    const grid = blocks(2, 1);
    setCell(grid, 1, 0, { char: "▒", fg: 0, bg: -1 });
    const recorder = render(grid, { metrics: ODD });

    expect(recorder.glyphs()).toHaveLength(2);
    expect(glyphFills(recorder)).toHaveLength(0);
  });

  it("fills a block element rather than setting it as text", () => {
    const recorder = render(blocks(2, 1), { metrics: ODD_DRAWN });

    expect(recorder.glyphs()).toHaveLength(0);
    expect(glyphFills(recorder)).toHaveLength(2);
  });

  it("stretches a block across both columns where ambiguous characters are wide", () => {
    const fills = withAmbiguousWidth(2, () => {
      const grid = createGrid(4, 1);
      setCell(grid, 0, 0, { char: "█", fg: 0, bg: -1 });
      return glyphFills(render(grid, { metrics: ODD_DRAWN }));
    });

    expect(fills).toHaveLength(1);
    expect(fills[0]!.args[2]).toBeCloseTo(2 * ODD.cellWidth, 0);
  });

  it("draws a box-drawing rule, a wedge and braille rather than setting them as text", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "┼", fg: 0, bg: -1 });
    setCell(grid, 1, 0, { char: "🭇", fg: 0, bg: -1 });
    setCell(grid, 2, 0, { char: "⣿", fg: 0, bg: -1 });
    const recorder = render(grid, { metrics: ODD_DRAWN });

    expect(recorder.glyphs()).toHaveLength(0);
    expect(recorder.ops("fill")).toHaveLength(1);
    // Two arms of the cross and eight dots.
    expect(glyphFills(recorder).length).toBeGreaterThanOrEqual(10);
  });

  it("joins a run of rules into one line, with no gap at the cell edges", () => {
    const grid = createGrid(3, 1);
    for (let x = 0; x < 3; x++) setCell(grid, x, 0, { char: "─", fg: 0, bg: -1 });
    const fills = glyphFills(render(grid, { metrics: ODD_DRAWN }));
    const spans = fills
      .map(({ args: [x, , w] }) => [x!, x! + w!] as const)
      .sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < spans.length; i++)
      expect(spans[i]![0]).toBeLessThanOrEqual(spans[i - 1]![1]);
    expect(new Set(fills.map((f) => f.args[1])).size).toBe(1);
  });

  it("never loses an eighth between the edges, at any zoom", () => {
    // The eighth just past the middle came out no width at all in some
    // cells at most zooms, counted from one edge at its start and the
    // other at its end.
    const eighths = [...Array(12)].map((_, i) => String.fromCodePoint(0x1fb70 + i));
    for (let zoom = 0.25; zoom <= 4; zoom += 0.05) {
      const grid = createGrid(eighths.length, 3);
      for (let y = 0; y < 3; y++) {
        eighths.forEach((char, x) => {
          setCell(grid, x, y, { char, fg: 0, bg: -1 });
        });
      }
      const viewport = { zoom, offsetX: 0, offsetY: 0 };
      const fills = glyphFills(render(grid, { metrics: ODD_DRAWN, viewport }, 4000, 4000));
      expect(fills, `zoom ${zoom}`).toHaveLength(eighths.length * 3);
      for (const [, , w, h] of fills.map((c) => c.args)) {
        expect(w! > 0 && h! > 0, `zoom ${zoom}`).toBe(true);
      }
    }
  });

  it("puts a rule and braille in the same place in every column", () => {
    for (const char of ["│", "⣿"]) {
      const grid = createGrid(12, 1);
      for (let x = 0; x < 12; x++) setCell(grid, x, 0, { char, fg: 0, bg: -1 });
      const viewport = { zoom: 1.3, offsetX: 0, offsetY: 0 };
      const geom = cellGeometry(ODD_DRAWN, viewport, 2);
      const fills = glyphFills(render(grid, { metrics: ODD_DRAWN, viewport, pixelRatio: 2 }));
      const offsets = new Set(
        fills.map(({ args: [x] }) => {
          const column = Math.floor((x! + 1e-9) / geom.width);
          return x! - snapX(geom, column, column + 1)[0];
        }),
      );
      // One offset for the rule, two for braille's columns of dots.
      expect(offsets.size, char).toBe(char === "│" ? 1 : 2);
    }
  });

  it("still sets an ordinary character as text", () => {
    const recorder = render(blocks(2, 1, "A"), { metrics: ODD_DRAWN });

    expect(recorder.glyphs().map((c) => c.text)).toEqual(["A", "A"]);
  });

  it("gives a full block the whole cell, so a wall of them is solid", () => {
    const fills = glyphFills(render(blocks(2, 2), { metrics: ODD_DRAWN }));
    const [x, y, w, h] = fills[0]!.args;

    // Neighbours start exactly where this one ends, in both axes.
    expect(fills[1]!.args[0]).toBe(x! + w!);
    expect(fills[2]!.args[1]).toBe(y! + h!);
  });

  it("leaves no seam between background runs on a fractional display", () => {
    const grid = createGrid(3, 3);
    // A different colour per row, so each is a run of its own.
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) setCell(grid, x, y, { char: " ", fg: -1, bg: y + 1 });
    }
    const recorder = render(grid, { metrics: ODD, pixelRatio: 1.5 });
    const rows = recorder.ops("fillRect").slice(1);

    expect(rows).toHaveLength(3);
    for (const [, top, , height] of rows.map((c) => c.args)) {
      // Whole device pixels: anything else is the pale line being reported.
      expect(whole(top!, 1.5)).toBe(true);
      expect(whole(height!, 1.5)).toBe(true);
    }
    expect(rows[0]!.args[1]! + rows[0]!.args[3]!).toBe(rows[1]!.args[1]);
  });

  it("snaps to whole units when nothing says otherwise, as an export does", () => {
    const grid = createGrid(1, 2);
    setCell(grid, 0, 0, { char: " ", fg: -1, bg: 1 });
    setCell(grid, 0, 1, { char: " ", fg: -1, bg: 2 });
    const rows = render(grid, { metrics: ODD }).ops("fillRect").slice(1);

    for (const [, top, , height] of rows.map((c) => c.args)) {
      expect(Number.isInteger(top!)).toBe(true);
      expect(Number.isInteger(height!)).toBe(true);
    }
  });

  it("stacks a half block against its opposite with nothing between them", () => {
    const grid = createGrid(1, 2);
    setCell(grid, 0, 0, { char: "▄", fg: 0, bg: -1 }); // lower half
    setCell(grid, 0, 1, { char: "▀", fg: 0, bg: -1 }); // upper half
    const fills = glyphFills(render(grid, { metrics: ODD_DRAWN, pixelRatio: 2 }));

    expect(fills).toHaveLength(2);
    // The lower half of one row and the upper half of the next meet in the
    // middle of the boundary and together cover one whole cell.
    expect(fills[0]!.args[1]! + fills[0]!.args[3]!).toBe(fills[1]!.args[1]);
    // Together they are a cell tall, give or take the one dot the
    // boundary between them had to be rounded to: two device pixels here.
    const covered = fills[0]!.args[3]! + fills[1]!.args[3]!;
    expect(Math.abs(covered - ODD.cellHeight)).toBeLessThanOrEqual(1);
  });

  /**
   * The shades. On a 2x display this cell is 19.27 device pixels wide,
   * so a dot is two of them, and a cell is nine dots wide or ten.
   */
  describe("shades", () => {
    const RATIO = 2;
    const DOT = 1; // two device pixels, in the context's units

    function shades(text: string, rows = 1): Grid {
      const grid = createGrid(text.length, rows);
      for (let y = 0; y < rows; y++) {
        [...text].forEach((char, x) => {
          setCell(grid, x, y, { char, fg: 0, bg: -1 });
        });
      }
      return grid;
    }

    function dots(grid: Grid, overrides: Partial<RenderScene> = {}): Call[] {
      return glyphFills(render(grid, { metrics: ODD_DRAWN, pixelRatio: RATIO, ...overrides }));
    }

    /**
     * The lit dots as "column,row" on the document's dot grid, from the
     * device pixels the fills cover, less the plate's corner.
     */
    function lit(fills: Call[], offsetX = 0, offsetY = 0): Set<string> {
      const set = new Set<string>();
      const pixel = 1 / RATIO;
      for (const [x, y, w, h] of fills.map((c) => c.args)) {
        for (let i = x!; i < x! + w! - 1e-9; i += pixel) {
          for (let j = y!; j < y! + h! - 1e-9; j += pixel) {
            set.add(`${Math.floor((i - offsetX) / DOT)},${Math.floor((j - offsetY) / DOT)}`);
          }
        }
      }
      return set;
    }

    it("draws a shade as dots rather than setting it as text", () => {
      const recorder = render(shades("░▒▓"), { metrics: ODD_DRAWN, pixelRatio: RATIO });

      expect(recorder.glyphs()).toHaveLength(0);
      expect(glyphFills(recorder).length).toBeGreaterThan(0);
    });

    it("puts every dot on the document's grid, cut only by a cell's edge", () => {
      const geom = cellGeometry(ODD_DRAWN, { zoom: 1, offsetX: 0, offsetY: 0 }, RATIO);
      const edgesX = Array.from({ length: 7 }, (_, i) => snapX(geom, i, i)[0]);
      const edgesY = Array.from({ length: 4 }, (_, i) => snapY(geom, i, i)[0]);
      const onGrid = (value: number, edges: number[]) =>
        Number.isInteger(value / DOT) || edges.some((edge) => Math.abs(edge - value) < 1e-9);
      for (const [x, y, w, h] of dots(shades("░▒▓░▒▓", 3)).map((c) => c.args)) {
        expect(whole(x!, RATIO) && whole(w!, RATIO)).toBe(true);
        expect(h).toBeLessThanOrEqual(DOT);
        expect(onGrid(x!, edgesX) && onGrid(x! + w!, edgesX)).toBe(true);
        expect(onGrid(y!, edgesY) && onGrid(y! + h!, edgesY)).toBe(true);
      }
    });

    it("inks a quarter, a half and three quarters of the dots", () => {
      for (const [char, share] of [
        ["░", 0.25],
        ["▒", 0.5],
        ["▓", 0.75],
      ] as const) {
        const grid = createGrid(40, 5);
        for (let y = 0; y < 5; y++) {
          for (let x = 0; x < 40; x++) setCell(grid, x, y, { char, fg: 4, bg: 3 });
        }
        const recorder = render(grid, { metrics: ODD_DRAWN, pixelRatio: RATIO }, 800, 200);
        const area = (style: string) =>
          recorder
            .ops("fillRect")
            .filter((c) => c.style === style)
            .reduce((sum, c) => sum + c.args[2]! * c.args[3]!, 0);
        expect(area(THEME.palette[4]!) / area(THEME.palette[3]!)).toBeCloseTo(share, 2);
      }
    });

    it("runs the pattern on unbroken from one cell into the next", () => {
      // A wall of one shade is the same dots whether it is drawn as one
      // cell or many: where a dot is lit depends only on where it is.
      const wall = lit(dots(shades("▒▒▒▒", 2)));
      for (const key of wall) {
        const [column, row] = key.split(",").map(Number) as [number, number];
        expect((column + row) % 2).toBe(1);
      }
    });

    it("ends a shade where its background and the block beside it end", () => {
      const grid = shades("▓█");
      setCell(grid, 0, 0, { char: "▓", fg: 4, bg: 3 });
      setCell(grid, 1, 0, { char: "█", fg: 4, bg: -1 });
      const recorder = render(grid, { metrics: ODD_DRAWN, pixelRatio: RATIO });
      const background = recorder.ops("fillRect").find((c) => c.style === THEME.palette[3])!;
      const fills = recorder.ops("fillRect").filter((c) => c.style === THEME.palette[4]);
      const block = fills[fills.length - 1]!;
      const shade = fills.slice(0, -1);

      const right = Math.max(...shade.map((c) => c.args[0]! + c.args[2]!));
      expect(background.args[0]! + background.args[2]!).toBe(block.args[0]);
      expect(right).toBeLessThanOrEqual(block.args[0]!);
      expect(block.args[0]! - right).toBeLessThan(2 * DOT);
      // And the two are the same height.
      expect(block.args[3]).toBe(background.args[3]);
    });

    it("moves the dots with the plate when it is panned", () => {
      const still = lit(dots(shades("░░", 2)));
      const panned = dots(shades("░░", 2), { viewport: { zoom: 1, offsetX: 7.5, offsetY: 3.5 } });
      expect(lit(panned, 7.5, 3.5)).toEqual(still);
    });

    it("keeps an eighth the same thickness in every row", () => {
      const grid = createGrid(1, 6);
      for (let y = 0; y < 6; y++) setCell(grid, 0, y, { char: "▁", fg: 0, bg: -1 });
      const heights = new Set(dots(grid).map((c) => c.args[3]));
      expect(heights.size).toBe(1);
    });

    it("draws a pixel dither in an export, where a dot is one pixel", () => {
      const fills = glyphFills(render(shades("▒"), { metrics: ODD_DRAWN }));
      expect(new Set(fills.map((c) => c.args[3]))).toEqual(new Set([1]));
    });
  });
});

describe("checkerSquare", () => {
  const geom = (width: number, height: number) => ({
    offsetX: 0,
    offsetY: 0,
    width,
    height,
    ratio: 1,
    dot: 0,
  });

  it("is a row tall and square on screen, so two columns of a tall cell", () => {
    expect(checkerSquare(geom(10, 20))).toEqual({ columns: 2, rows: 1 });
  });

  it("drops to half a row when that is big enough to see", () => {
    expect(checkerSquare(geom(15, 30))).toEqual({ columns: 1, rows: 0.5 });
  });

  it("never goes coarser than a row, however far out", () => {
    expect(checkerSquare(geom(1, 2))).toEqual({ columns: 2, rows: 1 });
  });

  it("is one column of a square cell", () => {
    expect(checkerSquare(geom(10, 10))).toEqual({ columns: 1, rows: 1 });
  });
});
