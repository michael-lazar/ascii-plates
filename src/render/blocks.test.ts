import { describe, expect, it } from "vitest";
import { blockRects, dotSize, isBlockOrShade, shadeTile } from "@/render/blocks";

/** The area a character's rectangles cover, as a fraction of the cell. */
function area(char: string): number {
  const rects = blockRects(char);
  if (!rects) throw new Error(`${char} is not a block`);
  return rects.reduce((total, [, , w, h]) => total + w * h, 0);
}

describe("blockRects", () => {
  it("fills the whole cell for FULL BLOCK", () => {
    expect(blockRects("█")).toEqual([[0, 0, 1, 1]]);
  });

  it("leaves characters the font should draw alone", () => {
    for (const char of ["A", " ", "─", "│", "☃"]) expect(blockRects(char)).toBeNull();
  });

  it("has no rectangles for the shades, which are dots", () => {
    for (const char of ["░", "▒", "▓"]) expect(blockRects(char)).toBeNull();
  });

  it("grows the lower eighths an eighth at a time", () => {
    const steps = [...["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"]].map(area);
    expect(steps).toEqual([1 / 8, 2 / 8, 3 / 8, 4 / 8, 5 / 8, 6 / 8, 7 / 8, 1]);
  });

  it("shrinks the left eighths an eighth at a time", () => {
    const steps = [...["█", "▉", "▊", "▋", "▌", "▍", "▎", "▏"]].map(area);
    expect(steps).toEqual([1, 7 / 8, 6 / 8, 5 / 8, 4 / 8, 3 / 8, 2 / 8, 1 / 8]);
  });

  it("stands the lower eighths on the floor and hangs the upper one from the ceiling", () => {
    expect(blockRects("▁")).toEqual([[0, 7 / 8, 1, 1 / 8]]);
    expect(blockRects("▔")).toEqual([[0, 0, 1, 1 / 8]]);
  });

  it("puts the left eighths against the left edge and the right one against the right", () => {
    expect(blockRects("▏")).toEqual([[0, 0, 1 / 8, 1]]);
    expect(blockRects("▕")).toEqual([[7 / 8, 0, 1 / 8, 1]]);
  });

  it("covers every quadrant combination, each to its own fraction of the cell", () => {
    const quarters = ["▖", "▗", "▘", "▝"];
    const halves = ["▀", "▄", "▌", "▐", "▚", "▞"];
    const threes = ["▙", "▛", "▜", "▟"];
    for (const char of quarters) expect(area(char)).toBe(1 / 4);
    for (const char of halves) expect(area(char)).toBe(1 / 2);
    for (const char of threes) expect(area(char)).toBe(3 / 4);
  });

  it("gives a block and its complement the whole cell between them, and no overlap", () => {
    const pairs = [
      ["▀", "▄"],
      ["▌", "▐"],
      ["▚", "▞"],
      ["▘", "▟"],
      ["▗", "▛"],
    ];
    for (const [a, b] of pairs) expect(area(a!) + area(b!)).toBe(1);
  });

  it("keeps every rectangle inside its cell", () => {
    for (let code = 0x2580; code <= 0x259f; code++) {
      const char = String.fromCodePoint(code);
      for (const [x, y, w, h] of blockRects(char) ?? []) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(1);
        expect(y + h).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("the mosaics", () => {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));

  it("gives each sextant a sixth of the cell for every part it names", () => {
    // U+1FB00 is BLOCK SEXTANT-1, U+1FB3B is BLOCK SEXTANT-23456.
    expect(area("🬀")).toBeCloseTo(1 / 6);
    expect(area("🬻")).toBeCloseTo(5 / 6);
    expect(blockRects("🬀")).toEqual([[0, 0, 1 / 2, 1 / 3]]);
  });

  it("skips the sextant patterns that are already block elements", () => {
    const shapes = range(0x1fb00, 0x1fb3b).map((char) => JSON.stringify(blockRects(char)));
    expect(new Set(shapes).size).toBe(60);
    expect(shapes).not.toContain(JSON.stringify(blockRects("▌")));
  });

  it("numbers the octants along each row, as their names do", () => {
    // U+1CD00 is BLOCK OCTANT-3, the left of the second row down.
    expect(blockRects(String.fromCodePoint(0x1cd00))).toEqual([[0, 1 / 4, 1 / 2, 1 / 4]]);
    // U+1CDE5 is BLOCK OCTANT-2345678.
    expect(area(String.fromCodePoint(0x1cde5))).toBeCloseTo(7 / 8);
  });

  it("draws every octant as a different pattern", () => {
    const shapes = range(0x1cd00, 0x1cde5).map((char) => JSON.stringify(blockRects(char)));
    expect(new Set(shapes).size).toBe(230);
  });

  it("puts the one-eighth lines between the edges, in order", () => {
    expect(blockRects("🭰")).toEqual([[1 / 8, 0, 1 / 8, 1]]);
    expect(blockRects("🭻")).toEqual([[0, 6 / 8, 1, 1 / 8]]);
  });

  it("fills the upper and right blocks from their own edge", () => {
    expect(blockRects("🮂")).toEqual([[0, 0, 1, 2 / 8]]);
    expect(blockRects("🮋")).toEqual([[1 / 8, 0, 7 / 8, 1]]);
  });

  it("keeps every rectangle inside its cell", () => {
    for (const char of [
      ...range(0x1fb00, 0x1fb3b),
      ...range(0x1fb70, 0x1fb8b),
      ...range(0x1cd00, 0x1cde5),
    ]) {
      const rects = blockRects(char);
      expect(rects, char).not.toBeNull();
      for (const [x, y, w, h] of rects!) {
        expect(x + w).toBeLessThanOrEqual(1);
        expect(y + h).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("shadeTile", () => {
  const share = (char: string) => {
    const tile = shadeTile(char)!;
    return tile.flat().reduce((sum, dot) => sum + dot, 0) / 8;
  };

  it("lights a quarter, a half and three quarters of the dots", () => {
    expect(["░", "▒", "▓"].map(share)).toEqual([0.25, 0.5, 0.75]);
  });

  it("makes the medium shade a checkerboard", () => {
    const [even, odd] = shadeTile("▒")!;
    expect(even.map((dot) => 1 - dot)).toEqual(odd);
  });

  it("is nothing for a block or a letter", () => {
    for (const char of ["█", "▄", "A", " "]) expect(shadeTile(char)).toBeNull();
  });
});

describe("isBlockOrShade", () => {
  it("is the blocks and the shades and nothing else", () => {
    for (const char of ["█", "▁", "▚", "░", "▒", "▓"]) expect(isBlockOrShade(char)).toBe(true);
    for (const char of ["A", " ", "─", "☃"]) expect(isBlockOrShade(char)).toBe(false);
  });
});

describe("dotSize", () => {
  it("is an eighth of the cell, in whole device pixels", () => {
    expect(dotSize(9.63)).toBe(1);
    expect(dotSize(19.27)).toBe(2);
    expect(dotSize(24.1)).toBe(3);
  });

  it("is never less than a pixel, however far out", () => {
    expect(dotSize(2)).toBe(1);
  });
});
