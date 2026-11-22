import { describe, expect, it } from "vitest";
import {
  clampNib,
  clampNibShape,
  clampNibSize,
  expandToNib,
  MAX_NIB_SIZE,
  NIB_SHAPES,
  type Nib,
  type NibShape,
  nibOffsets,
  nibReach,
  nibRect,
  nibSlots,
  strokeCells,
} from "@/core/nib";
import { shapePoints } from "@/core/shapes";

const nibOf = (size: number, shape: NibShape = "square"): Nib => ({ shape, size });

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

/** Draw a nib's slots at the origin, one character a slot. */
function slots(size: number, shape: NibShape, span: 1 | 2 = 1): string[] {
  const rect = nibRect(nibOf(size, shape), span);
  const covered = new Set(nibOffsets(nibOf(size, shape), span).map((p) => `${p.x / span},${p.y}`));
  return Array.from({ length: rect.height }, (_, row) =>
    Array.from({ length: rect.width }, (_, column) =>
      covered.has(`${rect.x + column},${rect.y + row}`) ? "#" : ".",
    ).join(""),
  );
}

const dims = (size: number, shape: NibShape, span: 1 | 2) => {
  const { across, down } = nibSlots(nibOf(size, shape), span);
  return `${across}x${down}`;
};

describe("clampNibSize", () => {
  it("holds the size inside the range the bar offers", () => {
    expect(clampNibSize(0)).toBe(1);
    expect(clampNibSize(-4)).toBe(1);
    expect(clampNibSize(999)).toBe(MAX_NIB_SIZE);
  });

  it("rounds a fractional size rather than drawing half a cell", () => {
    expect(clampNibSize(2.4)).toBe(2);
    expect(clampNibSize(2.6)).toBe(3);
  });

  it("falls back to one for a size that is not a number", () => {
    expect(clampNibSize(Number.NaN)).toBe(1);
  });

  it("makes a whole nib from anywhere else legal", () => {
    expect(clampNib({ shape: "round" as NibShape, size: 40 })).toEqual({
      shape: "square",
      size: MAX_NIB_SIZE,
    });
  });
});

describe("nibSlots", () => {
  it("grows a narrow nib a column each side a size, and rows every other size", () => {
    const sizes = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const shape of NIB_SHAPES) {
      expect(sizes.map((n) => dims(n, shape, 1))).toEqual([
        "1x1",
        "3x1",
        "5x3",
        "7x3",
        "9x5",
        "11x5",
        "13x7",
        "15x7",
      ]);
    }
    expect(dims(16, "square", 1)).toBe("31x15");
  });

  it("makes a wide square or circle as many glyphs down as across", () => {
    for (const shape of ["square", "circle"] as const) {
      expect([1, 2, 3, 4, 16].map((n) => dims(n, shape, 2))).toEqual([
        "1x1",
        "2x2",
        "3x3",
        "4x4",
        "16x16",
      ]);
    }
  });

  it("keeps a wide cross odd both ways, growing across and then down", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => dims(n, "cross", 2))).toEqual([
      "1x1",
      "3x1",
      "3x3",
      "5x3",
      "5x5",
      "7x5",
      "7x7",
    ]);
  });

  it("gives every size its own block", () => {
    for (const span of [1, 2] as const) {
      for (const shape of NIB_SHAPES) {
        const all = Array.from({ length: MAX_NIB_SIZE }, (_, i) => dims(i + 1, shape, span));
        expect(new Set(all).size).toBe(all.length);
      }
    }
  });
});

describe("nibRect", () => {
  it("is the single slot under the pointer at size one", () => {
    expect(nibRect(nibOf(1))).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(nibRect(nibOf(1), 2)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });

  it("centres a narrow nib on the pointer, being odd both ways", () => {
    expect(nibRect(nibOf(3))).toEqual({ x: -2, y: -1, width: 5, height: 3 });
    expect(nibRect(nibOf(4))).toEqual({ x: -3, y: -1, width: 7, height: 3 });
  });

  it("leans an even wide block down and to the right, the way a glyph grows", () => {
    expect(nibRect(nibOf(2), 2)).toEqual({ x: 0, y: 0, width: 2, height: 2 });
    expect(nibRect(nibOf(4), 2)).toEqual({ x: -1, y: -1, width: 4, height: 4 });
  });

  it("reports how far it reaches, in columns", () => {
    expect(nibReach(nibOf(1))).toBe(0);
    expect(nibReach(nibOf(3))).toBe(4);
    // Two glyphs across is four columns.
    expect(nibReach(nibOf(2), 2)).toBe(3);
  });
});

describe("nibOffsets", () => {
  it("fills the whole block when it is square", () => {
    expect(slots(3, "square")).toEqual(["#####", "#####", "#####"]);
  });

  it("rounds a circle off, so it looks round on screen", () => {
    expect(slots(3, "circle")).toEqual([".###.", "#####", ".###."]);
    expect(slots(5, "circle")).toEqual([
      "..#####..",
      "#########",
      "#########",
      "#########",
      "..#####..",
    ]);
    expect(slots(5, "circle", 2)).toEqual([".###.", "#####", "#####", "#####", ".###."]);
  });

  it("keeps a cross one glyph thick through the middle", () => {
    expect(slots(3, "cross")).toEqual(["..#..", "#####", "..#.."]);
    expect(slots(4, "cross")).toEqual(["...#...", "#######", "...#..."]);
    expect(slots(4, "cross", 2)).toEqual(["..#..", "#####", "..#.."]);
  });

  it("keeps the cross one glyph thick at every size", () => {
    for (const span of [1, 2] as const) {
      for (let size = 1; size <= MAX_NIB_SIZE; size++) {
        const rows = slots(size, "cross", span);
        const middle = Math.floor(rows.length / 2);
        rows.forEach((row, y) => {
          if (y !== middle) expect(row.replaceAll(".", "")).toHaveLength(1);
        });
      }
    }
  });

  it("comes to the same cells at the sizes with no room to differ", () => {
    // Size 2 is a single row, narrow or wide, which every shape fills.
    for (const span of [1, 2] as const) {
      expect(slots(2, "circle", span)).toEqual(slots(2, "square", span));
    }
    expect(slots(2, "cross")).toEqual(slots(2, "square"));
    expect(slots(2, "cross", 2)).toEqual(["###"]);
    // Three emoji across is too few for a circle to cut a corner from.
    expect(slots(3, "circle", 2)).toEqual(slots(3, "square", 2));
    expect(slots(3, "circle")).not.toEqual(slots(3, "square"));
    expect(slots(3, "cross")).not.toEqual(slots(3, "square"));
  });

  it("lays a wide nib's glyphs two columns apart, all on the pointer's lattice", () => {
    expect(nibOffsets(nibOf(2), 2)).toEqual([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 2, y: 1 },
    ]);
    for (const shape of NIB_SHAPES) {
      for (const p of nibOffsets(nibOf(5, shape), 2)) expect(Math.abs(p.x) % 2).toBe(0);
    }
  });

  it("always covers the cell under the pointer", () => {
    for (const span of [1, 2] as const) {
      for (const size of [1, 2, 3, 5, 8]) {
        for (const shape of NIB_SHAPES) {
          expect(nibOffsets(nibOf(size, shape), span)).toContainEqual({ x: 0, y: 0 });
        }
      }
    }
  });

  it("stays inside the block, in row-major order, once each", () => {
    for (const size of [1, 2, 3, 5, 8]) {
      for (const shape of NIB_SHAPES) {
        const rect = nibRect(nibOf(size, shape));
        const points = nibOffsets(nibOf(size, shape));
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
   * The circle is the ellipse tool's own stencil, written out a second
   * time because the dependency runs the other way. This is what holds
   * the two copies to each other: a dab and a dragged-out circle of the
   * same size must be the same cells, or they are two different tools
   * wearing one name.
   */
  it("is the ellipse tool's own circle, cell for cell", () => {
    for (const size of [1, 2, 3, 5, 8, 16]) {
      const disc = nibOf(size, "circle");
      expect(nibOffsets(disc)).toEqual(shapePoints("ellipse", "fill", nibRect(disc)));
    }
  });
});

describe("expandToNib", () => {
  it("hands a run back untouched at size one, order and all, whatever the shape", () => {
    const run = [
      { x: 3, y: 1 },
      { x: 0, y: 0 },
    ];
    for (const shape of NIB_SHAPES) {
      expect(expandToNib(run, nibOf(1, shape))).toEqual(run);
      expect(expandToNib(run, nibOf(1, shape), 2)).toEqual(run);
    }
  });

  it("widens one cell into a block", () => {
    expect(picture(expandToNib([{ x: 3, y: 2 }], nibOf(3)), 7, 5)).toEqual([
      ".......",
      ".#####.",
      ".#####.",
      ".#####.",
      ".......",
    ]);
  });

  it("widens a run into a thick stroke", () => {
    const run = [
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ];
    expect(picture(expandToNib(run, nibOf(2)), 6, 3)).toEqual(["......", ".####.", "......"]);
  });

  it("writes each cell once, however many times the run crosses it", () => {
    const run = [
      { x: 2, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ];
    const points = expandToNib(run, nibOf(3));
    const keys = new Set(points.map((p) => `${p.x},${p.y}`));
    expect(points).toHaveLength(keys.size);
  });

  it("comes back row-major, which is the order paintRun steps in", () => {
    expect(expandToNib([{ x: 5, y: 5 }], nibOf(2), 2)).toEqual([
      { x: 5, y: 5 },
      { x: 7, y: 5 },
      { x: 5, y: 6 },
      { x: 7, y: 6 },
    ]);
  });

  it("widens a run to the shape rather than to the block", () => {
    expect(picture(expandToNib([{ x: 3, y: 2 }], nibOf(3, "cross")), 7, 5)).toEqual([
      ".......",
      "...#...",
      ".#####.",
      "...#...",
      ".......",
    ]);
  });

  it("reaches outside the plate, which the write itself refuses", () => {
    expect(expandToNib([{ x: 0, y: 0 }], nibOf(3))).toContainEqual({ x: -2, y: -1 });
  });
});

describe("strokeCells", () => {
  it("is the bare Bresenham run at size one", () => {
    expect(strokeCells({ x: 0, y: 0 }, { x: 3, y: 0 }, nibOf(1))).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]);
  });

  it("thickens a diagonal without leaving gaps in it", () => {
    expect(picture(strokeCells({ x: 1, y: 1 }, { x: 4, y: 4 }, nibOf(2)), 7, 6)).toEqual([
      ".......",
      "###....",
      ".###...",
      "..###..",
      "...###.",
      ".......",
    ]);
  });

  it("leaves no gap along a stroke drawn with a cross", () => {
    // Neighbouring crosses overlap at the arms, so a horizontal run is a
    // solid band with the uprights standing off it.
    expect(picture(strokeCells({ x: 2, y: 3 }, { x: 4, y: 3 }, nibOf(3, "cross")), 7, 7)).toEqual([
      ".......",
      ".......",
      "..###..",
      "#######",
      "..###..",
      ".......",
      ".......",
    ]);
  });
});

describe("the shapes", () => {
  it("brings a shape from anywhere else onto the list", () => {
    for (const shape of NIB_SHAPES) expect(clampNibShape(shape)).toBe(shape);
    expect(clampNibShape("round")).toBe("square");
    expect(clampNibShape("")).toBe("square");
  });
});
