import { describe, expect, it } from "vitest";
import type { Rect } from "@/core/border";
import { SINGLE_CELL } from "@/core/nib";
import {
  type ShapeKind,
  type ShapeStyle,
  shapePoints,
  shapeRect,
  shapeStrokePoints,
} from "@/core/shapes";

/** Draw a shape into a block of text, so the assertions read as pictures. */
function picture(kind: ShapeKind, style: ShapeStyle, rect: Rect): string[] {
  const rows = Array.from({ length: rect.y + rect.height }, () =>
    new Array<string>(rect.x + rect.width).fill("."),
  );
  for (const p of shapePoints(kind, style, rect)) rows[p.y]![p.x] = "#";
  return rows.map((row) => row.join(""));
}

const PLAIN = { square: false, centered: false };
const SQUARE = { square: true, centered: false };
const CENTERED = { square: false, centered: true };

function box(x: number, y: number, width: number, height: number): Rect {
  return { x, y, width, height };
}

describe("shapeRect, dragging corner to corner", () => {
  /** A cell twice as tall as it is wide, which is roughly every monospace. */
  const HALF = 0.5;

  it("spans both corners of a free drag", () => {
    expect(shapeRect({ x: 2, y: 3 }, { x: 6, y: 5 }, PLAIN, HALF)).toEqual(box(2, 3, 5, 3));
  });

  it("spans the same box however the drag was oriented", () => {
    expect(shapeRect({ x: 6, y: 5 }, { x: 2, y: 3 }, PLAIN, HALF)).toEqual(box(2, 3, 5, 3));
  });

  it("reaches wherever the drag went, including off the plate", () => {
    expect(shapeRect({ x: 4, y: 4 }, { x: -6, y: -2 }, PLAIN, HALF)).toEqual(box(-6, -2, 11, 7));
  });

  it("squares off to the eye, not to the cell count", () => {
    // Twenty columns of travel is ten cell heights across, so a square is
    // ten rows tall -- not twenty, which would draw a tall rectangle.
    expect(shapeRect({ x: 0, y: 0 }, { x: 19, y: 2 }, SQUARE, HALF)).toEqual(box(0, 0, 20, 10));
  });

  it("squares off from the taller side when that is the longer one", () => {
    expect(shapeRect({ x: 0, y: 0 }, { x: 3, y: 9 }, SQUARE, HALF)).toEqual(box(0, 0, 20, 10));
  });

  it("falls back to equal counts when a cell is as wide as it is tall", () => {
    expect(shapeRect({ x: 2, y: 3 }, { x: 9, y: 5 }, SQUARE, 1)).toEqual(box(2, 3, 8, 8));
  });

  it("squares off up and to the left as readily as down and to the right", () => {
    expect(shapeRect({ x: 20, y: 20 }, { x: 11, y: 17 }, SQUARE, HALF)).toEqual(box(11, 16, 10, 5));
  });

  it("squares off past the plate's edge rather than stopping at it", () => {
    expect(shapeRect({ x: 0, y: 0 }, { x: -19, y: -2 }, SQUARE, HALF)).toEqual(
      box(-19, -9, 20, 10),
    );
  });

  it("collapses to the smallest square there is, which is two cells wide", () => {
    // One cell is a tall sliver; a pair side by side is as near square as
    // the grid gets.
    expect(shapeRect({ x: 4, y: 4 }, { x: 4, y: 4 }, SQUARE, HALF)).toEqual(box(4, 4, 2, 1));
  });

  it("treats a nonsense aspect as square cells rather than dividing by zero", () => {
    expect(shapeRect({ x: 0, y: 0 }, { x: 5, y: 1 }, SQUARE, 0)).toEqual(box(0, 0, 6, 6));
  });
});

describe("shapeRect, dragging out from the middle", () => {
  const HALF = 0.5;
  const middle = { x: 10, y: 10 };

  it("mirrors the drag about the pressed cell, with the pointer at a corner", () => {
    expect(shapeRect(middle, { x: 13, y: 12 }, CENTERED, HALF)).toEqual(box(7, 8, 7, 5));
  });

  it("cares how far the pointer went, not which way", () => {
    expect(shapeRect(middle, { x: 7, y: 8 }, CENTERED, HALF)).toEqual(box(7, 8, 7, 5));
  });

  it("is a single cell before the drag has gone anywhere", () => {
    expect(shapeRect(middle, middle, CENTERED, HALF)).toEqual(box(10, 10, 1, 1));
  });

  it("squares off to the eye about the middle", () => {
    // Seventeen columns is eight and a half cell heights, and nine rows is
    // the nearest odd count to it.
    const keys = { square: true, centered: true };
    expect(shapeRect({ x: 20, y: 20 }, { x: 28, y: 21 }, keys, HALF)).toEqual(box(12, 16, 17, 9));
  });

  it("squares off from the taller reach when that is the longer one", () => {
    const keys = { square: true, centered: true };
    const rect = shapeRect({ x: 20, y: 20 }, { x: 21, y: 24 }, keys, HALF);
    expect(rect.height).toBe(9);
    expect(Math.abs(rect.width * HALF - rect.height)).toBeLessThanOrEqual(0.5);
  });
});

describe("box shapes", () => {
  it("outlines the perimeter and leaves the middle alone", () => {
    expect(picture("box", "outline", box(0, 0, 5, 4))).toEqual([
      "#####",
      "#...#",
      "#...#",
      "#####",
    ]);
  });

  it("fills every cell it covers", () => {
    expect(picture("box", "fill", box(0, 0, 4, 3))).toEqual(["####", "####", "####"]);
  });

  it("is solid either way when it is one cell thick", () => {
    expect(picture("box", "outline", box(0, 0, 4, 1))).toEqual(["####"]);
    expect(picture("box", "outline", box(0, 0, 1, 3))).toEqual(["#", "#", "#"]);
  });

  it("is placed where the rectangle says", () => {
    expect(picture("box", "fill", box(2, 1, 2, 2))).toEqual(["....", "..##", "..##"]);
  });
});

describe("ellipse shapes", () => {
  it("fills to the row widths pixel art settled on", () => {
    expect(picture("ellipse", "fill", box(0, 0, 5, 5))).toEqual([
      ".###.",
      "#####",
      "#####",
      "#####",
      ".###.",
    ]);
  });

  it("keeps the same proportions at a larger radius", () => {
    expect(picture("ellipse", "fill", box(0, 0, 7, 7))).toEqual([
      "..###..",
      ".#####.",
      "#######",
      "#######",
      "#######",
      ".#####.",
      "..###..",
    ]);
  });

  it("outlines exactly the edge of the shape the fill would make", () => {
    expect(picture("ellipse", "outline", box(0, 0, 7, 7))).toEqual([
      "..###..",
      ".#...#.",
      "#.....#",
      "#.....#",
      "#.....#",
      ".#...#.",
      "..###..",
    ]);
  });

  it("stretches to a bounding box that is not square", () => {
    // The shoulders thicken where the curve runs nearly flat, which is
    // what any rasterised ellipse does and what reads correctly on a grid.
    expect(picture("ellipse", "outline", box(0, 0, 9, 5))).toEqual([
      "..#####..",
      "##.....##",
      "#.......#",
      "##.....##",
      "..#####..",
    ]);
  });

  it("degenerates to the rectangle itself when there is no room to curve", () => {
    expect(picture("ellipse", "fill", box(0, 0, 2, 2))).toEqual(["##", "##"]);
    expect(picture("ellipse", "fill", box(0, 0, 1, 1))).toEqual(["#"]);
  });
});

describe("shapePoints", () => {
  it("returns the cells in row-major order, which is what paintRun wants", () => {
    const points = shapePoints("box", "fill", box(3, 7, 2, 2));
    expect(points).toEqual([
      { x: 3, y: 7 },
      { x: 4, y: 7 },
      { x: 3, y: 8 },
      { x: 4, y: 8 },
    ]);
  });

  it("has nothing to draw for an empty rectangle", () => {
    expect(shapePoints("ellipse", "fill", box(0, 0, 0, 4))).toEqual([]);
  });
});

describe("clipping a shape", () => {
  /** Draw only the part of a shape that falls inside a 6x4 plate. */
  function onPlate(kind: ShapeKind, style: ShapeStyle, rect: Rect): string[] {
    const plate = box(0, 0, 6, 4);
    const rows = Array.from({ length: 4 }, () => new Array<string>(6).fill("."));
    for (const p of shapePoints(kind, style, rect, plate)) rows[p.y]![p.x] = "#";
    return rows.map((row) => row.join(""));
  }

  it("returns only the cells inside the clip", () => {
    // The box spans x -2..2 and y -1..1; three columns and two rows of
    // that are on the plate.
    expect(onPlate("box", "fill", box(-2, -1, 5, 3))).toEqual([
      "###...",
      "###...",
      "......",
      "......",
    ]);
  });

  it("keeps the edge test honest across the clip's boundary", () => {
    // The box's own left and top edges are off the plate, so what shows
    // is its interior and its right edge -- not a false edge drawn along
    // the plate's own border.
    expect(onPlate("box", "outline", box(-2, -1, 6, 4))).toEqual([
      "...#..",
      "...#..",
      "####..",
      "......",
    ]);
  });

  it("draws the arc of a circle far larger than the plate", () => {
    // A 40x25 ellipse centred well above and to the left of the plate, so
    // what crosses it is a shallow run of its lower-right shoulder.
    expect(onPlate("ellipse", "outline", box(-30, -20, 40, 25))).toEqual([
      "....#.",
      "..##..",
      "##....",
      "......",
    ]);
  });

  it("has nothing to say when the shape misses the clip entirely", () => {
    expect(shapePoints("box", "fill", box(20, 20, 4, 4), box(0, 0, 6, 4))).toEqual([]);
  });
});

describe("shapes drawn in a wide glyph", () => {
  const HALF = 0.5;
  const plate = box(0, 0, 40, 20);

  /** Each glyph as "[]" from the column it starts in, around the box. */
  function emoji(kind: ShapeKind, from: { x: number; y: number }, to: { x: number; y: number }) {
    const rect = shapeRect(from, to, PLAIN, HALF, 2);
    const rows = Array.from({ length: rect.height }, () => new Array<string>(rect.width).fill("."));
    for (const p of shapeStrokePoints(kind, "outline", rect, SINGLE_CELL, plate, 2)) {
      rows[p.y - rect.y]![p.x - rect.x] = "[";
      rows[p.y - rect.y]![p.x - rect.x + 1] = "]";
    }
    return rows.map((row) => row.join(""));
  }

  it("closes an ellipse's outline with no column a glyph cannot start in", () => {
    // Taken a column at a time, half this ring fell on the second column
    // of a glyph and was dropped, leaving it full of holes.
    expect(emoji("ellipse", { x: 15, y: 7 }, { x: 26, y: 13 })).toEqual([
      "..[][][][]..",
      "..[]....[]..",
      "[]........[]",
      "[]........[]",
      "[]........[]",
      "..[]....[]..",
      "..[][][][]..",
    ]);
  });

  it("grows a glyph at a time from the middle as the pointer moves out", () => {
    const widths = [1, 2, 3, 4, 5, 6].map(
      (dx) => shapeRect({ x: 20, y: 10 }, { x: 20 + dx, y: 10 }, CENTERED, HALF, 2).width,
    );
    expect(widths).toEqual([2, 4, 6, 8, 10, 12]);
  });

  it("centres on the edge of the pressed cell nearer the pointer", () => {
    const right = shapeRect({ x: 20, y: 10 }, { x: 23, y: 10 }, CENTERED, HALF, 2);
    const left = shapeRect({ x: 20, y: 10 }, { x: 17, y: 10 }, CENTERED, HALF, 2);
    expect(right.x + right.width / 2).toBe(21);
    expect(left.x + left.width / 2).toBe(20);
  });

  it("is one glyph for a click, from a corner or the middle", () => {
    const at = { x: 5, y: 5 };
    expect(shapeRect(at, at, PLAIN, HALF, 2)).toEqual(box(5, 5, 2, 1));
    expect(shapeRect(at, at, CENTERED, HALF, 2)).toEqual(box(5, 5, 2, 1));
  });

  it("rounds a box up to whole glyphs on the side the pointer is", () => {
    expect(shapeRect({ x: 4, y: 0 }, { x: 8, y: 2 }, PLAIN, HALF, 2)).toEqual(box(4, 0, 6, 3));
    expect(shapeRect({ x: 8, y: 0 }, { x: 4, y: 2 }, PLAIN, HALF, 2)).toEqual(box(3, 0, 6, 3));
  });

  it("closes a box whose dragged width was odd", () => {
    expect(emoji("box", { x: 4, y: 0 }, { x: 8, y: 2 })).toEqual(["[][][]", "[]..[]", "[][][]"]);
  });
});
