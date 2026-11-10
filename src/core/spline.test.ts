import { beforeEach, describe, expect, it } from "vitest";
import {
  cellToView,
  createSpline,
  curveAt,
  DEFAULT_TENSION,
  insertPoint,
  movePoint,
  pointAt,
  removePoint,
  resetSplineIds,
  SPLINE_REACH,
  setCorner,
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

function at(x: number, y: number, corner = false) {
  return splinePoint(x, y, corner);
}

/** True when `point` turns up among the samples, to within a whisker. */
function passesThrough(samples: Array<{ x: number; y: number }>, x: number, y: number): boolean {
  return samples.some((s) => Math.abs(s.x - x) < 1e-6 && Math.abs(s.y - y) < 1e-6);
}

/** How far `p` sits off the straight line from `a` to `b`. */
function offLine(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(dy * (p.x - a.x) - dx * (p.y - a.y)) / length;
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
    expect(spline.points[1]).toEqual({ x: SPLINE_REACH, y: -SPLINE_REACH, corner: false });
  });

  it("clamps a tension from anywhere else into range", () => {
    expect(createSpline([at(0, 0), at(1, 1)], false, -3).tension).toBe(0);
    expect(createSpline([at(0, 0), at(1, 1)], false, Number.NaN).tension).toBe(DEFAULT_TENSION);
  });
});

describe("splinePolyline", () => {
  it("starts and ends on the control points it was given", () => {
    const spline = createSpline([at(1, 1), at(8, 5), at(14, 2)]);
    const samples = splinePolyline(spline, VIEW);
    expect(samples[0]).toEqual({ x: 1, y: 1 });
    expect(samples.at(-1)).toEqual({ x: 14, y: 2 });
  });

  it("passes through every control point, which is the whole point of it", () => {
    const points = [at(1, 1), at(6, 6), at(11, 2), at(16, 7)];
    const samples = splinePolyline(createSpline(points), VIEW);
    for (const point of points) {
      expect(passesThrough(samples, point.x, point.y)).toBe(true);
    }
  });

  it("is the straight polyline at a tension of nought", () => {
    const spline = createSpline([at(1, 1), at(9, 6), at(17, 1)], false, 0);
    const samples = splinePolyline(spline, VIEW);
    // Every sample lies on one of the two legs, to within rounding.
    for (const sample of samples) {
      const legs = Math.min(
        offLine(sample, { x: 1, y: 1 }, { x: 9, y: 6 }),
        offLine(sample, { x: 9, y: 6 }, { x: 17, y: 1 }),
      );
      expect(legs).toBeLessThan(1e-9);
    }
  });

  it("leaves the straight line at a tension above nought", () => {
    const points = [at(1, 1), at(9, 6), at(17, 1)];
    const curved = splinePolyline(createSpline(points, false, 1), VIEW);
    const bow = Math.max(...curved.map((s) => offLine(s, { x: 1, y: 1 }, { x: 9, y: 6 })));
    expect(bow).toBeGreaterThan(0.1);
  });

  it("comes back to its first point when closed", () => {
    const spline = createSpline([at(4, 2), at(12, 2), at(12, 8), at(4, 8)], true);
    const samples = splinePolyline(spline, VIEW);
    expect(samples.at(-1)).toEqual({ x: 4, y: 2 });
  });

  it("has no seam at the join of a closed curve", () => {
    // Eight points on a circle. A closed curve sampled without carrying a
    // point round from each end has exactly one place with no curve either
    // side of it -- the first point -- and it shows there as a kink. So the
    // test is not how round the curve is, which is a fact about
    // Catmull-Rom, but whether the join is any worse than the other seven.
    const r = 6;
    const count = 8;
    const centre = 10;
    const points = Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      return at(centre + r * Math.cos(angle), centre + r * Math.sin(angle));
    });
    // Measured in a square view, so the circle is a circle in cells too.
    const square: GridView = { cellWidth: 10, cellHeight: 10, offsetX: 0, offsetY: 0 };
    const samples = splinePolyline(createSpline(points, true, 1), square);

    /** The worst radial error within half a span of the given control point. */
    const errorNear = (index: number) => {
      const target = (index / count) * Math.PI * 2;
      const near = samples.filter((s) => {
        const angle = Math.atan2(s.y - centre, s.x - centre);
        const apart = Math.abs(((angle - target + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        return Math.PI - apart < Math.PI / count;
      });
      return Math.max(...near.map((s) => Math.abs(Math.hypot(s.x - centre, s.y - centre) - r)));
    };

    const seam = errorNear(0);
    const elsewhere = Math.max(...[1, 2, 3, 4, 5, 6, 7].map(errorNear));
    expect(seam).toBeLessThanOrEqual(elsewhere * 1.05);
    expect(seam).toBeLessThan(0.1);
  });

  it("kinks at a corner and sweeps past the same point without one", () => {
    // Curved on purpose: the default is straight, and a straight guide
    // has nothing to kink.
    const smooth = splinePolyline(createSpline([at(1, 6), at(8, 1), at(15, 6)], false, 1), VIEW);
    const kinked = splinePolyline(
      createSpline([at(1, 6), at(8, 1, true), at(15, 6)], false, 1),
      VIEW,
    );

    // Both still go through the middle point; only the shape around it differs.
    expect(passesThrough(smooth, 8, 1)).toBe(true);
    expect(passesThrough(kinked, 8, 1)).toBe(true);

    // A corner is the join of two runs, each of which leaves its end
    // straight, so the kinked curve hugs the legs far more closely.
    const bow = (samples: Array<{ x: number; y: number }>) =>
      Math.max(
        ...samples.map((s) =>
          Math.min(
            offLine(s, { x: 1, y: 6 }, { x: 8, y: 1 }),
            offLine(s, { x: 8, y: 1 }, { x: 15, y: 6 }),
          ),
        ),
      );
    expect(bow(kinked)).toBeLessThan(bow(smooth));
  });

  it("is a different curve once the cell stops being square", () => {
    const spline = createSpline([at(1, 1), at(6, 6), at(11, 2), at(16, 7)]);
    const square = splinePolyline(spline, { ...VIEW, cellWidth: 20 });
    const wide = splinePolyline(spline, VIEW);
    const moved = square.some((s, i) => Math.abs(s.x - (wide[i]?.x ?? s.x)) > 1e-6);
    expect(moved).toBe(true);
  });

  it("survives two points in the same place", () => {
    const samples = splinePolyline(createSpline([at(3, 3), at(3, 3), at(9, 5)]), VIEW);
    expect(samples.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y))).toBe(true);
  });

  it("samples a long curve more finely than a short one", () => {
    const short = splinePolyline(createSpline([at(0, 0), at(2, 1)]), VIEW);
    const long = splinePolyline(createSpline([at(0, 0), at(40, 20)]), VIEW);
    expect(long.length).toBeGreaterThan(short.length);
  });
});

describe("splineTail", () => {
  it("runs from the last point placed to the one in prospect", () => {
    const spline = createSpline([at(1, 1), at(5, 3)]);
    const tail = splineTail(spline, { x: 9, y: 1 }, VIEW);
    expect(tail[0]).toEqual({ x: 5, y: 3 });
    expect(tail.at(-1)).toEqual({ x: 9, y: 1 });
  });

  it("is the segment the finished curve would really have", () => {
    const spline = createSpline([at(1, 1), at(5, 3)]);
    const to = { x: 9, y: 1 };
    const tail = splineTail(spline, to, VIEW);

    // The same three points, splined whole: the stretch after the second
    // control point has to match what the preview promised.
    const whole = splinePolyline(createSpline([at(1, 1), at(5, 3), at(9, 1)]), VIEW);
    const from = whole.findIndex((p) => Math.abs(p.x - 5) < 1e-9 && Math.abs(p.y - 3) < 1e-9);
    expect(whole.slice(from)).toEqual(tail);
  });

  it("begins at a corner, which is where the curve breaks", () => {
    const kinked = createSpline([at(1, 1), at(5, 3, true)], false, 1);
    const smooth = createSpline([at(1, 1), at(5, 3)], false, 1);
    const to = { x: 9, y: 1 };
    // Past a corner the stretch is a plain run of two, so it is straight.
    for (const sample of splineTail(kinked, to, VIEW)) {
      expect(offLine(sample, { x: 5, y: 3 }, to)).toBeLessThan(1e-9);
    }
    const bow = Math.max(
      ...splineTail(smooth, to, VIEW).map((s) => offLine(s, { x: 5, y: 3 }, to)),
    );
    expect(bow).toBeGreaterThan(0.1);
  });

  it("is a straight run from the only point there is", () => {
    const spline = createSpline([at(2, 2), at(2, 2)]);
    spline.points = [splinePoint(2, 2)];
    const tail = splineTail(spline, { x: 8, y: 5 }, VIEW);
    for (const sample of tail) {
      expect(offLine(sample, { x: 2, y: 2 }, { x: 8, y: 5 })).toBeLessThan(1e-9);
    }
  });

  it("has nothing to say about a path with no points", () => {
    const spline = createSpline([at(1, 1), at(2, 2)]);
    spline.points = [];
    expect(splineTail(spline, { x: 4, y: 4 }, VIEW)).toEqual([]);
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
    const spline = createSpline([at(2, 2), at(10, 2), at(18, 2)], false, 0);
    // Halfway along the second leg, which is between points 1 and 2.
    const pixel = cellToView({ x: 14, y: 2 }, VIEW);
    expect(curveAt(spline, pixel.x, pixel.y, VIEW)).toBe(2);
  });

  it("misses a press nowhere near the curve", () => {
    const spline = createSpline([at(2, 2), at(10, 2)], false, 0);
    const pixel = cellToView({ x: 6, y: 9 }, VIEW);
    expect(splineAt([spline], pixel.x, pixel.y, VIEW)).toBeNull();
  });

  it("closes the ring, so the span back to the first point can be hit", () => {
    const spline = createSpline([at(2, 2), at(10, 2), at(10, 8), at(2, 8)], true, 0);
    const pixel = cellToView({ x: 2, y: 5 }, VIEW);
    expect(curveAt(spline, pixel.x, pixel.y, VIEW)).toBe(4);
  });

  it("takes the spline drawn last, which is the one in front", () => {
    const under = createSpline([at(2, 2), at(10, 2)], false, 0);
    const over = createSpline([at(2, 2), at(10, 2)], false, 0);
    const pixel = cellToView({ x: 2, y: 2 }, VIEW);
    expect(splineAt([under, over], pixel.x, pixel.y, VIEW)?.id).toBe(over.id);
  });
});

describe("edits", () => {
  it("moves one point and leaves the rest", () => {
    const spline = createSpline([at(1, 1), at(5, 5), at(9, 1)]);
    const moved = movePoint(spline, 1, { x: 6, y: 2 });
    expect(moved.points[1]).toEqual({ x: 6, y: 2, corner: false });
    expect(moved.points[0]).toEqual(spline.points[0]);
  });

  it("keeps a point's corner flag when it is moved", () => {
    const spline = setCorner(createSpline([at(1, 1), at(5, 5), at(9, 1)]), 1, true);
    expect(movePoint(spline, 1, { x: 6, y: 2 }).points[1]!.corner).toBe(true);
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

  it("translates every point by the same amount", () => {
    const spline = createSpline([at(4, 4), at(8, 2)]);
    expect(translateSpline(spline, -3, 1).points).toEqual([
      { x: 1, y: 5, corner: false },
      { x: 5, y: 3, corner: false },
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
