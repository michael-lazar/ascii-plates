import { describe, expect, it } from "vitest";
import {
  clampNibShape,
  clampToolSize,
  expandToNib,
  MAX_TOOL_SIZE,
  MIN_TOOL_SIZE,
  NIB_SHAPES,
  type NibShape,
  nibOffsets,
  nibReach,
  nibRect,
  stepToolSize,
  strokeCells,
  TOOL_SIZES,
} from "@/core/nib";
import { shapePoints } from "@/core/shapes";

/** Draw a run into a block of text, so the assertions read as pictures. */
function picture(
  points: ReadonlyArray<{ x: number; y: number }>,
  width: number,
  height: number,
): string[] {
  const rows = Array.from({ length: height }, () => new Array<string>(width).fill("."));
  for (const p of points) {
    if (p.x >= 0 && p.y >= 0 && p.x < width && p.y < height) rows[p.y]![p.x] = "#";
  }
  return rows.map((row) => row.join(""));
}

describe("clampToolSize", () => {
  it("holds the size inside the range the toolbar offers", () => {
    expect(clampToolSize(0)).toBe(1);
    expect(clampToolSize(-4)).toBe(1);
    expect(clampToolSize(999)).toBe(MAX_TOOL_SIZE);
  });

  it("rounds a fractional size rather than drawing half a cell", () => {
    expect(clampToolSize(2.4)).toBe(2);
    expect(clampToolSize(2.6)).toBe(3);
  });

  it("falls back to one for a size that is not a number", () => {
    expect(clampToolSize(Number.NaN)).toBe(1);
  });
});

describe("nibRect", () => {
  it("is the single cell under the pointer at size one", () => {
    expect(nibRect(1)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });

  it("centres an odd size on the pointer", () => {
    expect(nibRect(3)).toEqual({ x: -1, y: -1, width: 3, height: 3 });
    expect(nibRect(5)).toEqual({ x: -2, y: -2, width: 5, height: 5 });
  });

  it("leans an even size down and to the right, the way a glyph grows", () => {
    expect(nibRect(2)).toEqual({ x: 0, y: 0, width: 2, height: 2 });
    expect(nibRect(4)).toEqual({ x: -1, y: -1, width: 4, height: 4 });
  });

  it("reports how far it reaches", () => {
    expect(nibReach(1)).toBe(0);
    expect(nibReach(4)).toBe(3);
  });
});

describe("expandToNib", () => {
  it("hands a run back untouched at size one, order and all", () => {
    const run = [
      { x: 3, y: 1 },
      { x: 0, y: 0 },
    ];
    expect(expandToNib(run, 1, "square")).toEqual(run);
  });

  it("widens one cell into a block", () => {
    expect(picture(expandToNib([{ x: 2, y: 2 }], 3, "square"), 5, 5)).toEqual([
      ".....",
      ".###.",
      ".###.",
      ".###.",
      ".....",
    ]);
  });

  it("widens a run into a thick stroke", () => {
    const run = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ];
    expect(picture(expandToNib(run, 3, "square"), 6, 4)).toEqual([
      "#####.",
      "#####.",
      "#####.",
      "......",
    ]);
  });

  it("writes each cell once, however many times the run crosses it", () => {
    const run = [
      { x: 2, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ];
    const points = expandToNib(run, 3, "square");
    const keys = new Set(points.map((p) => `${p.x},${p.y}`));
    expect(points).toHaveLength(keys.size);
  });

  it("comes back row-major, which is the order paintRun steps in", () => {
    const points = expandToNib([{ x: 5, y: 5 }], 2, "square");
    expect(points).toEqual([
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 5, y: 6 },
      { x: 6, y: 6 },
    ]);
  });

  it("reaches outside the plate, which the write itself refuses", () => {
    expect(expandToNib([{ x: 0, y: 0 }], 3, "square")).toContainEqual({ x: -1, y: -1 });
  });
});

describe("strokeCells", () => {
  it("is the bare Bresenham run at size one", () => {
    expect(strokeCells({ x: 0, y: 0 }, { x: 3, y: 0 }, 1, "square")).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]);
  });

  it("thickens a diagonal without leaving gaps in it", () => {
    expect(picture(strokeCells({ x: 1, y: 1 }, { x: 4, y: 4 }, 2, "square"), 7, 7)).toEqual([
      ".......",
      ".##....",
      ".###...",
      "..###..",
      "...###.",
      "....##.",
      ".......",
    ]);
  });
});

describe("the ladder", () => {
  it("is the sizes the bar offers, in order, starting at one", () => {
    expect(TOOL_SIZES[0]).toBe(MIN_TOOL_SIZE);
    expect([...TOOL_SIZES]).toEqual([...TOOL_SIZES].sort((a, b) => a - b));
    expect(new Set(TOOL_SIZES).size).toBe(TOOL_SIZES.length);
    // Every rung has to be a nib the rest of the module will accept.
    for (const rung of TOOL_SIZES) expect(clampToolSize(rung)).toBe(rung);
  });

  it("steps one rung at a time, whichever way is asked for", () => {
    expect(stepToolSize(1, 1)).toBe(2);
    expect(stepToolSize(3, 1)).toBe(5);
    expect(stepToolSize(5, -1)).toBe(3);
  });

  it("stays put at either end rather than falling off", () => {
    expect(stepToolSize(1, -1)).toBe(1);
    expect(stepToolSize(8, 1)).toBe(8);
  });

  it("brings a size from between the rungs onto the ladder", () => {
    // Nothing offers 4, but a size can still arrive from elsewhere, and a
    // step has to move -- and move the way it was asked to.
    expect(stepToolSize(4, 1)).toBe(5);
    expect(stepToolSize(4, -1)).toBe(3);
    expect(stepToolSize(MAX_TOOL_SIZE, -1)).toBe(8);
    expect(stepToolSize(MAX_TOOL_SIZE, 1)).toBe(8);
  });

  it("does not move for a step of nothing", () => {
    expect(stepToolSize(3, 0)).toBe(3);
  });
});

describe("nibOffsets", () => {
  /** Draw a nib at the origin, so the assertions read as pictures. */
  function nib(size: number, shape: NibShape): string[] {
    const rect = nibRect(size);
    const covered = new Set(nibOffsets(size, shape).map((p) => `${p.x},${p.y}`));
    return Array.from({ length: rect.height }, (_, row) =>
      Array.from({ length: rect.width }, (_, column) =>
        covered.has(`${rect.x + column},${rect.y + row}`) ? "#" : ".",
      ).join(""),
    );
  }

  it("fills the whole block when it is square", () => {
    expect(nib(3, "square")).toEqual(["###", "###", "###"]);
  });

  it("drops the corners of a round nib", () => {
    expect(nib(5, "round")).toEqual([".###.", "#####", "#####", "#####", ".###."]);
    expect(nib(8, "round")).toEqual([
      "..####..",
      ".######.",
      "########",
      "########",
      "########",
      "########",
      ".######.",
      "..####..",
    ]);
  });

  it("keeps a cross to the pointer's own row and column", () => {
    expect(nib(3, "cross")).toEqual([".#.", "###", ".#."]);
    expect(nib(5, "cross")).toEqual(["..#..", "..#..", "#####", "..#..", "..#.."]);
  });

  it("gives an even cross two-cell arms, there being no single middle", () => {
    expect(nib(8, "cross")).toEqual([
      "...##...",
      "...##...",
      "...##...",
      "########",
      "########",
      "...##...",
      "...##...",
      "...##...",
    ]);
  });

  it("comes to the same cells at the sizes with no room to differ", () => {
    for (const size of [1, 2]) {
      expect(nib(size, "round")).toEqual(nib(size, "square"));
      expect(nib(size, "cross")).toEqual(nib(size, "square"));
    }
    // Three is wide enough for a cross and still not for a circle: a
    // curve through the centres of a three-cell grid misses no cell.
    expect(nib(3, "round")).toEqual(nib(3, "square"));
    expect(nib(3, "cross")).not.toEqual(nib(3, "square"));
  });

  it("always covers the cell under the pointer", () => {
    for (const size of TOOL_SIZES) {
      for (const shape of NIB_SHAPES) {
        expect(nibOffsets(size, shape)).toContainEqual({ x: 0, y: 0 });
      }
    }
  });

  it("stays inside the block, in row-major order, once each", () => {
    for (const size of TOOL_SIZES) {
      for (const shape of NIB_SHAPES) {
        const rect = nibRect(size);
        const points = nibOffsets(size, shape);
        for (const p of points) {
          expect(p.x).toBeGreaterThanOrEqual(rect.x);
          expect(p.x).toBeLessThan(rect.x + rect.width);
          expect(p.y).toBeGreaterThanOrEqual(rect.y);
          expect(p.y).toBeLessThan(rect.y + rect.height);
        }
        expect(new Set(points.map((p) => `${p.x},${p.y}`)).size).toBe(points.length);
        expect(points).toEqual([...points].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x)));
      }
    }
  });

  /**
   * The round nib is the ellipse tool's own stencil, written out a second
   * time because the dependency runs the other way. This is what holds
   * the two copies to each other: a dab and a dragged-out circle of the
   * same size must be the same cells, or they are two different tools
   * wearing one name.
   */
  it("is the ellipse tool's own circle, cell for cell", () => {
    for (const size of [1, 2, 3, 5, 8, 16]) {
      expect(nibOffsets(size, "round")).toEqual(shapePoints("ellipse", "fill", nibRect(size)));
    }
  });
});

describe("the shapes", () => {
  it("brings a shape from anywhere else onto the list", () => {
    for (const shape of NIB_SHAPES) expect(clampNibShape(shape)).toBe(shape);
    expect(clampNibShape("hexagon")).toBe("square");
    expect(clampNibShape("")).toBe("square");
  });

  it("hands a run back untouched at size one, whatever the shape", () => {
    const run = [
      { x: 3, y: 1 },
      { x: 0, y: 0 },
    ];
    for (const shape of NIB_SHAPES) expect(expandToNib(run, 1, shape)).toEqual(run);
  });

  it("widens a run to the shape rather than to the block", () => {
    expect(picture(expandToNib([{ x: 3, y: 3 }], 5, "cross"), 7, 7)).toEqual([
      ".......",
      "...#...",
      "...#...",
      ".#####.",
      "...#...",
      "...#...",
      ".......",
    ]);
  });

  it("leaves no gap along a stroke drawn with a cross", () => {
    // Neighbouring crosses overlap at the arms, so a horizontal run is a
    // solid band with the uprights standing off it.
    expect(picture(strokeCells({ x: 2, y: 3 }, { x: 4, y: 3 }, 3, "cross"), 7, 7)).toEqual([
      ".......",
      ".......",
      "..###..",
      ".#####.",
      "..###..",
      ".......",
      ".......",
    ]);
  });
});
