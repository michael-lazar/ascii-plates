import { describe, expect, it } from "vitest";
import { measureInk } from "./ink";

/** A white picture with black rectangles painted on it. */
function picture(width: number, height: number, inked: [number, number, number, number][]) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x0, y0, x1, y1] of inked) {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) data.set([0, 0, 0, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

describe("measureInk", () => {
  // A 10 by 20 cell, with a clear cell's margin all round.
  const cell = { x: 10, y: 20, width: 10, height: 20 };

  it("says where the ink sits as fractions of the cell", () => {
    // Small and high in the left of its cell, as a halfwidth sound mark is.
    const ink = measureInk(picture(30, 60, [[10, 20, 15, 25]]), cell);
    expect(ink.box).toEqual({ left: 0, top: 0, right: 0.5, bottom: 0.25 });
    expect(ink.cover).toBe(0.13);
    expect(ink.spills).toBe(false);
  });

  it("has no box for a blank cell", () => {
    expect(measureInk(picture(30, 60, []), cell)).toEqual({ box: null, cover: 0, spills: false });
  });

  it("tells ink past the cell's edges", () => {
    const ink = measureInk(picture(30, 60, [[8, 20, 20, 40]]), cell);
    expect(ink.spills).toBe(true);
    expect(ink.box?.left).toBe(-0.2);
    expect(ink.cover).toBe(1);
  });

  it("draws the cell as a bitmap, eight samples a column", () => {
    const ink = measureInk(picture(30, 60, [[10, 30, 20, 40]]), cell, { bitmap: true });
    expect(ink.bitmap).toHaveLength(16);
    expect(ink.bitmap?.[0]).toBe("........");
    expect(ink.bitmap?.[15]).toBe("########");
  });
});
