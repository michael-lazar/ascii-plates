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

function box(x: number, y: number, width: number, height: number): Rect {
  return { x, y, width, height };
}

describe("shapeRect, dragging a box out corner to corner", () => {
  /** A cell twice as tall as it is wide, which is roughly every monospace. */
  const HALF = 0.5;

  it("spans both corners of a free drag", () => {
    expect(shapeRect("box", { x: 2, y: 3 }, { x: 6, y: 5 }, false, HALF)).toEqual(box(2, 3, 5, 3));
  });

  it("spans the same box however the drag was oriented", () => {
    expect(shapeRect("box", { x: 6, y: 5 }, { x: 2, y: 3 }, false, HALF)).toEqual(box(2, 3, 5, 3));
  });

  it("reaches wherever the drag went, including off the plate", () => {
    expect(shapeRect("box", { x: 4, y: 4 }, { x: -6, y: -2 }, false, HALF)).toEqual(
      box(-6, -2, 11, 7),
    );
  });

  it("squares off to the eye, not to the cell count", () => {
    // Twenty columns of travel is ten cell heights across, so a square is
    // ten rows tall -- not twenty, which would draw a tall rectangle.
    expect(shapeRect("box", { x: 0, y: 0 }, { x: 19, y: 2 }, true, HALF)).toEqual(
      box(0, 0, 20, 10),
    );
  });

  it("squares off from the taller side when that is the longer one", () => {
    expect(shapeRect("box", { x: 0, y: 0 }, { x: 3, y: 9 }, true, HALF)).toEqual(box(0, 0, 20, 10));
  });

  it("falls back to equal counts when a cell is as wide as it is tall", () => {
    expect(shapeRect("box", { x: 2, y: 3 }, { x: 9, y: 5 }, true, 1)).toEqual(box(2, 3, 8, 8));
  });

  it("squares off up and to the left as readily as down and to the right", () => {
    expect(shapeRect("box", { x: 20, y: 20 }, { x: 11, y: 17 }, true, HALF)).toEqual(
      box(11, 16, 10, 5),
    );
  });

  it("squares off past the plate's edge rather than stopping at it", () => {
    expect(shapeRect("box", { x: 0, y: 0 }, { x: -19, y: -2 }, true, HALF)).toEqual(
      box(-19, -9, 20, 10),
    );
  });

  it("collapses to the smallest square there is, which is two cells wide", () => {
    // One cell is a tall sliver; a pair side by side is as near square as
    // the grid gets.
    expect(shapeRect("box", { x: 4, y: 4 }, { x: 4, y: 4 }, true, HALF)).toEqual(box(4, 4, 2, 1));
  });

  it("treats a nonsense aspect as square cells rather than dividing by zero", () => {
    expect(shapeRect("box", { x: 0, y: 0 }, { x: 5, y: 1 }, true, 0)).toEqual(box(0, 0, 6, 6));
  });
});

describe("shapeRect, dragging an ellipse out from its centre", () => {
  const HALF = 0.5;

  it("mirrors the reach on both axes, so the press is the middle", () => {
    // Straight out to the side: the whole reach goes into the horizontal
    // radius and the ellipse is one row deep, with the pressed cell in the
    // middle of it.
    expect(shapeRect("ellipse", { x: 10, y: 10 }, { x: 13, y: 10 }, false, HALF)).toEqual(
      box(7, 10, 7, 1),
    );
    expect(shapeRect("ellipse", { x: 10, y: 10 }, { x: 10, y: 12 }, false, HALF)).toEqual(
      box(10, 8, 1, 5),
    );
  });

  it("cares how far the pointer went, not which way", () => {
    expect(shapeRect("ellipse", { x: 10, y: 10 }, { x: 7, y: 10 }, false, HALF)).toEqual(
      box(7, 10, 7, 1),
    );
    expect(shapeRect("ellipse", { x: 10, y: 10 }, { x: 7, y: 8 }, false, HALF)).toEqual(
      shapeRect("ellipse", { x: 10, y: 10 }, { x: 13, y: 12 }, false, HALF),
    );
  });

  it("grows past the pointer off the axis, so the curve passes through it", () => {
    // Three columns and two rows of travel. Taken as the two radii that
    // would be a seven by five box, whose curve misses the pointer by a
    // wide margin -- the pointer is at the corner. Solved for instead, the
    // box is eleven by seven and the curve runs through the cell the
    // pointer is in.
    expect(shapeRect("ellipse", { x: 10, y: 10 }, { x: 13, y: 12 }, false, HALF)).toEqual(
      box(5, 7, 11, 7),
    );
  });

  it("never draws a curve that stops short of the pointer", () => {
    // The cells, not the arithmetic. Wherever the drag ends, that cell is
    // inside the shape and the outline runs through it or through one of
    // its neighbours -- a radius is a whole number of cells and the two it
    // can round to are a cell apart, so a cell is as close as this gets.
    // Checked all the way round, since it is the diagonals the corner
    // reading got wrong.
    const centre = { x: 40, y: 20 };
    for (const dx of [-12, -7, -3, 0, 3, 7, 12]) {
      for (const dy of [-6, -3, -1, 0, 1, 3, 6]) {
        const to = { x: centre.x + dx, y: centre.y + dy };
        const rect = shapeRect("ellipse", centre, to, false, HALF);
        expect(shapePoints("ellipse", "fill", rect)).toContainEqual(to);

        const outline = shapePoints("ellipse", "outline", rect);
        const near = outline.some((p) => Math.abs(p.x - to.x) <= 1 && Math.abs(p.y - to.y) <= 1);
        expect(near).toBe(true);
      }
    }
  });

  it("is a single cell before the drag has gone anywhere", () => {
    expect(shapeRect("ellipse", { x: 4, y: 4 }, { x: 4, y: 4 }, false, HALF)).toEqual(
      box(4, 4, 1, 1),
    );
  });

  it("reaches off the plate as freely as a box does", () => {
    expect(shapeRect("ellipse", { x: 2, y: 2 }, { x: 9, y: 6 }, false, HALF)).toEqual(
      box(-8, -3, 21, 11),
    );
  });

  it("rounds a circle off to the eye, not to the cell count", () => {
    // Eight columns of reach is four cell heights, so the vertical radius
    // is four rows: nine deep and seventeen across.
    expect(shapeRect("ellipse", { x: 20, y: 20 }, { x: 28, y: 21 }, true, HALF)).toEqual(
      box(12, 16, 17, 9),
    );
  });

  it("takes the taller reach when that is the longer one", () => {
    expect(shapeRect("ellipse", { x: 20, y: 20 }, { x: 21, y: 24 }, true, HALF)).toEqual(
      box(12, 16, 17, 9),
    );
  });

  it("squares to the distance, so a circle reaches the pointer diagonally", () => {
    // Eight columns and four rows is four cell heights each way, so the
    // pointer is 5.66 cell heights out and the circle is that across --
    // eleven rows deep. Taking the longer of the two reaches would have
    // given nine, leaving the pointer outside the circle it drew.
    expect(shapeRect("ellipse", { x: 20, y: 20 }, { x: 28, y: 24 }, true, HALF)).toEqual(
      box(9, 14, 23, 13),
    );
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
    const rect = shapeRect(kind, from, to, false, HALF, 2);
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
    expect(emoji("ellipse", { x: 20, y: 10 }, { x: 24, y: 12 })).toEqual([
      "..[][][][]..",
      "..[]....[]..",
      "[]........[]",
      "[]........[]",
      "[]........[]",
      "..[]....[]..",
      "..[][][][]..",
    ]);
  });

  it("grows an ellipse a glyph at a time as the pointer moves out", () => {
    const widths = [1, 2, 3, 4, 5, 6].map(
      (dx) => shapeRect("ellipse", { x: 20, y: 10 }, { x: 20 + dx, y: 10 }, false, HALF, 2).width,
    );
    expect(widths).toEqual([2, 4, 6, 8, 10, 12]);
  });

  it("centres an ellipse on the edge of the pressed cell nearer the pointer", () => {
    const right = shapeRect("ellipse", { x: 20, y: 10 }, { x: 23, y: 10 }, false, HALF, 2);
    const left = shapeRect("ellipse", { x: 20, y: 10 }, { x: 17, y: 10 }, false, HALF, 2);
    expect(right.x + right.width / 2).toBe(21);
    expect(left.x + left.width / 2).toBe(20);
  });

  it("is one glyph for a click", () => {
    expect(shapeRect("ellipse", { x: 5, y: 5 }, { x: 5, y: 5 }, false, HALF, 2)).toEqual(
      box(5, 5, 2, 1),
    );
  });

  it("rounds a box up to whole glyphs on the side the pointer is", () => {
    expect(shapeRect("box", { x: 4, y: 0 }, { x: 8, y: 2 }, false, HALF, 2)).toEqual(
      box(4, 0, 6, 3),
    );
    expect(shapeRect("box", { x: 8, y: 0 }, { x: 4, y: 2 }, false, HALF, 2)).toEqual(
      box(3, 0, 6, 3),
    );
  });

  it("closes a box whose dragged width was odd", () => {
    expect(emoji("box", { x: 4, y: 0 }, { x: 8, y: 2 })).toEqual(["[][][]", "[]..[]", "[][][]"]);
  });
});
