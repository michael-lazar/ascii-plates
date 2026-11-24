import { beforeEach, describe, expect, it } from "vitest";
import {
  cellToView,
  createSpline,
  curveAt,
  insertPoint,
  isClosed,
  movePoint,
  pointAt,
  removePoint,
  resetSplineIds,
  SPLINE_REACH,
  splineAt,
  splinePoint,
  splinePolyline,
  splineTail,
  translateSpline,
  viewToCell,
} from "@/core/spline";
import type { GridView } from "@/render/metrics";

/** A cell ten wide and twenty deep, with the grid at the origin. */
const VIEW: GridView = { cellWidth: 10, cellHeight: 20, offsetX: 0, offsetY: 0 };

function at(x: number, y: number) {
  return splinePoint(x, y);
}

beforeEach(() => {
  resetSplineIds();
});

describe("createSpline", () => {
  it("gives every spline its own id", () => {
    expect(createSpline([at(0, 0), at(4, 4)]).id).toBe("spline-1");
    expect(createSpline([at(0, 0), at(4, 4)]).id).toBe("spline-2");
  });

  it("clamps a point to the reach rather than refusing it", () => {
    const spline = createSpline([at(0, 0), at(9999, -9999)]);
    expect(spline.points[1]).toEqual({ x: SPLINE_REACH, y: -SPLINE_REACH });
  });
});

describe("splinePolyline", () => {
  it("is the points themselves, straight between each", () => {
    const spline = createSpline([at(1, 1), at(8, 5), at(14, 2)]);
    expect(splinePolyline(spline)).toEqual([
      { x: 1, y: 1 },
      { x: 8, y: 5 },
      { x: 14, y: 2 },
    ]);
  });

  it("hands back copies, so drawing it cannot move a point", () => {
    const spline = createSpline([at(1, 1), at(5, 3)]);
    for (const sample of splinePolyline(spline)) sample.x = 99;
    expect(spline.points.map((p) => p.x)).toEqual([1, 5]);
  });
});

describe("splineTail", () => {
  it("runs straight from the last point placed to the one in prospect", () => {
    const spline = createSpline([at(1, 1), at(5, 3)]);
    expect(splineTail(spline, { x: 9, y: 1 })).toEqual([
      { x: 5, y: 3 },
      { x: 9, y: 1 },
    ]);
  });

  it("stops at the reach, as a point put there would", () => {
    const spline = createSpline([at(1, 1), at(5, 3)]);
    expect(splineTail(spline, { x: 9999, y: 1 }).at(-1)).toEqual({ x: SPLINE_REACH, y: 1 });
  });

  it("has nothing to say about a path with no points", () => {
    const spline = createSpline([at(1, 1), at(2, 2)]);
    spline.points = [];
    expect(splineTail(spline, { x: 4, y: 4 })).toEqual([]);
  });
});

describe("hit-testing", () => {
  it("finds a control point where it is drawn", () => {
    const spline = createSpline([at(2, 2), at(9, 5), at(15, 2)]);
    const pixel = cellToView(spline.points[1]!, VIEW);
    expect(pointAt(spline, pixel.x, pixel.y, VIEW)).toBe(1);
  });

  it("reaches a little way around a control point", () => {
    const spline = createSpline([at(2, 2), at(9, 5)]);
    const pixel = cellToView(spline.points[0]!, VIEW);
    expect(pointAt(spline, pixel.x + 5, pixel.y - 5, VIEW)).toBe(0);
    expect(pointAt(spline, pixel.x + 40, pixel.y, VIEW)).toBe(-1);
  });

  it("takes the point over the curve it sits on", () => {
    const spline = createSpline([at(2, 2), at(9, 5), at(15, 2)]);
    const pixel = cellToView(spline.points[1]!, VIEW);
    expect(splineAt([spline], pixel.x, pixel.y, VIEW)).toEqual({
      id: spline.id,
      grip: { kind: "point", index: 1 },
    });
  });

  it("reports the curve as the index a point put there would take", () => {
    const spline = createSpline([at(2, 2), at(10, 2), at(18, 2)]);
    // Halfway along the second leg, which is between points 1 and 2.
    const pixel = cellToView({ x: 14, y: 2 }, VIEW);
    expect(curveAt(spline, pixel.x, pixel.y, VIEW)).toBe(2);
  });

  it("measures to the line itself, not only along it", () => {
    // A diagonal leg: a press just off it, square to the line, is on it;
    // the same press past the leg's end is not.
    const spline = createSpline([at(2, 2), at(10, 6)]);
    const mid = cellToView({ x: 6, y: 4 }, VIEW);
    expect(curveAt(spline, mid.x + 3, mid.y - 3, VIEW)).toBe(1);
    const beyond = cellToView({ x: 14, y: 8 }, VIEW);
    expect(curveAt(spline, beyond.x, beyond.y, VIEW)).toBe(-1);
  });

  it("misses a press nowhere near the curve", () => {
    const spline = createSpline([at(2, 2), at(10, 2)]);
    const pixel = cellToView({ x: 6, y: 9 }, VIEW);
    expect(splineAt([spline], pixel.x, pixel.y, VIEW)).toBeNull();
  });

  it("does not join the last point back to the first", () => {
    const spline = createSpline([at(2, 2), at(10, 2), at(10, 8), at(2, 8)]);
    const pixel = cellToView({ x: 2, y: 5 }, VIEW);
    expect(curveAt(spline, pixel.x, pixel.y, VIEW)).toBe(-1);
  });

  it("takes the spline drawn last, which is the one in front", () => {
    const under = createSpline([at(2, 2), at(10, 2)]);
    const over = createSpline([at(2, 2), at(10, 2)]);
    const pixel = cellToView({ x: 2, y: 2 }, VIEW);
    expect(splineAt([under, over], pixel.x, pixel.y, VIEW)?.id).toBe(over.id);
  });
});

describe("edits", () => {
  it("moves one point and leaves the rest", () => {
    const spline = createSpline([at(1, 1), at(5, 5), at(9, 1)]);
    const moved = movePoint(spline, 1, { x: 6, y: 2 });
    expect(moved.points[1]).toEqual({ x: 6, y: 2 });
    expect(moved.points[0]).toEqual(spline.points[0]);
  });

  it("inserts a point at the index it was told", () => {
    const spline = createSpline([at(1, 1), at(9, 1)]);
    const grown = insertPoint(spline, 1, { x: 5, y: 4 });
    expect(grown.points.map((p) => p.x)).toEqual([1, 5, 9]);
  });

  it("removes a point, and the whole spline once two are left", () => {
    const spline = createSpline([at(1, 1), at(5, 5), at(9, 1)]);
    expect(removePoint(spline, 1)?.points).toHaveLength(2);
    expect(removePoint(createSpline([at(1, 1), at(9, 1)]), 0)).toBeNull();
  });

  it("calls a path closed when it ends on its first point", () => {
    expect(isClosed(createSpline([at(1, 1), at(5, 5), at(9, 1), at(1, 1)]))).toBe(true);
    expect(isClosed(createSpline([at(1, 1), at(5, 5), at(9, 1)]))).toBe(false);
    // There and back along one line is not a ring.
    expect(isClosed(createSpline([at(1, 1), at(1, 1)]))).toBe(false);
  });

  it("moves both ends of a closed path together, from either one", () => {
    const ring = createSpline([at(1, 1), at(5, 5), at(9, 1), at(1, 1)]);
    for (const index of [0, 3]) {
      const moved = movePoint(ring, index, { x: 2, y: 0 });
      expect(moved.points[0]).toEqual({ x: 2, y: 0 });
      expect(moved.points[3]).toEqual({ x: 2, y: 0 });
      expect(isClosed(moved)).toBe(true);
    }
  });

  it("leaves the far end of an open path where it is", () => {
    const spline = createSpline([at(1, 1), at(5, 5), at(9, 1)]);
    expect(movePoint(spline, 0, { x: 2, y: 0 }).points[2]).toEqual({ x: 9, y: 1 });
  });

  it("takes both ends off a closed path, and leaves it open", () => {
    const ring = createSpline([at(1, 1), at(5, 5), at(9, 5), at(9, 1), at(1, 1)]);
    const opened = removePoint(ring, 0);
    expect(opened?.points).toEqual([at(5, 5), at(9, 5), at(9, 1)]);
    expect(removePoint(createSpline([at(1, 1), at(5, 5), at(9, 1), at(1, 1)]), 3)?.points).toEqual([
      at(5, 5),
      at(9, 1),
    ]);
  });

  it("translates every point by the same amount", () => {
    const spline = createSpline([at(4, 4), at(8, 2)]);
    expect(translateSpline(spline, -3, 1).points).toEqual([
      { x: 1, y: 5 },
      { x: 5, y: 3 },
    ]);
  });
});

describe("coordinates", () => {
  it("round-trips a cell through the view it is drawn in", () => {
    const view: GridView = { cellWidth: 12, cellHeight: 24, offsetX: 30, offsetY: -8 };
    const point = { x: 7.25, y: 3.5 };
    const pixel = cellToView(point, view);
    expect(viewToCell(pixel.x, pixel.y, view)).toEqual(point);
  });

  it("gives a fraction, because a guide does not sit on the grid", () => {
    expect(viewToCell(15, 10, VIEW)).toEqual({ x: 1.5, y: 0.5 });
  });
});
