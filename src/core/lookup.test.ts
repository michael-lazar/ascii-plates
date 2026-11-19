import { describe, expect, it } from "vitest";
import {
  CELL_COLUMNS,
  CELL_ROWS,
  chamfer,
  colorScore,
  distanceMap,
  downsample,
  type Frame,
  frameOf,
  type GlyphTemplate,
  GRID_SCALE,
  histogram,
  LEVELS,
  measure,
  oklab,
  packChunk,
  rankByColor,
  rankByShape,
  SHAPE_SIDE,
  unpackChunk,
} from "@/core/lookup";

/** A cell bitmap with the given columns and rows inked. */
function cellBits(
  width: 1 | 2,
  ink: (x: number, y: number) => boolean,
  columns = CELL_COLUMNS * width,
): Uint8Array {
  const bits = new Uint8Array(columns * CELL_ROWS);
  for (let y = 0; y < CELL_ROWS; y++) {
    for (let x = 0; x < columns; x++) bits[y * columns + x] = ink(x, y) ? LEVELS : 0;
  }
  return bits;
}

function squareBits(ink: (x: number, y: number) => boolean): Uint8Array {
  const bits = new Uint8Array(SHAPE_SIDE * SHAPE_SIDE);
  for (let y = 0; y < SHAPE_SIDE; y++) {
    for (let x = 0; x < SHAPE_SIDE; x++) bits[y * SHAPE_SIDE + x] = ink(x, y) ? LEVELS : 0;
  }
  return bits;
}

function template(char: string, partial: Partial<GlyphTemplate> = {}): GlyphTemplate {
  return {
    char,
    width: 1,
    own: false,
    cell: cellBits(1, () => false),
    shape: squareBits(() => false),
    hist: null,
    ...partial,
  };
}

const leftBar = (x: number) => x < 3;
const rightBar = (x: number) => x >= CELL_COLUMNS - 3;
const fullSquare = () => true;

describe("downsample", () => {
  it("keeps how much of each block is covered, as a level", () => {
    const width = GRID_SCALE * 2;
    const height = GRID_SCALE;
    const alpha = new Uint8Array(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < GRID_SCALE; x++) alpha[y * width + x] = 255;
    expect([...downsample(alpha, width, height)]).toEqual([LEVELS, 0]);
  });
});

describe("distanceMap", () => {
  it("is zero on the ink and grows away from it", () => {
    const bits = new Uint8Array([1, 0, 0, 0]);
    expect([...distanceMap(bits, 4, 1)]).toEqual([0, 3, 6, 9]);
  });
});

describe("chamfer", () => {
  it("grows with the distance between marks", () => {
    const a = frameOf(cellBits(1, leftBar), CELL_COLUMNS, CELL_ROWS);
    const b = frameOf(cellBits(1, rightBar), CELL_COLUMNS, CELL_ROWS);
    expect(chamfer(a, b)).toBeGreaterThan(chamfer(a, a) + 0.3);
  });

  it("is infinite when either side has no ink", () => {
    const a = frameOf(cellBits(1, leftBar), CELL_COLUMNS, CELL_ROWS);
    expect(chamfer(a, null)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("direction", () => {
  // A crossbar sits where an upright crosses it, so the plain distance
  // between them is small; running the other way is what makes them apart.
  const upright = squareBits((x) => Math.abs(x - 16) <= 1);
  const crossbar = squareBits((_x, y) => Math.abs(y - 16) <= 1);

  /** The chamfer distance without direction, for comparison: the nearest ink running any way. */
  function plain(a: Frame | null, b: Frame | null): number {
    if (!a || !b) return Number.POSITIVE_INFINITY;
    const nearest = (near: number) =>
      Math.min(near & 15, (near >> 4) & 15, (near >> 8) & 15, near >> 12);
    const mean = (x: Frame, y: Frame) =>
      [...x.ink].reduce((sum, entry) => sum + nearest(y.map[entry >> 6]!), 0) / x.ink.length;
    return (mean(a, b) + mean(b, a)) / 2 / a.height;
  }

  it("charges for a stroke running another way", () => {
    const a = frameOf(upright, SHAPE_SIDE, SHAPE_SIDE);
    const b = frameOf(crossbar, SHAPE_SIDE, SHAPE_SIDE);
    expect(chamfer(a, b)).toBeGreaterThan(plain(a, b) + 0.05);
    expect(chamfer(a, a)).toBeLessThan(chamfer(a, b));
  });

  it("reads the inside of a fill as running no way", () => {
    const fill = frameOf(
      squareBits(() => true),
      SHAPE_SIDE,
      SHAPE_SIDE,
    );
    expect(fill?.ink.some((entry) => (entry & 63) === 63)).toBe(true);
  });

  it("keeps its distances at half the grid's resolution", () => {
    const frame = frameOf(cellBits(1, leftBar), CELL_COLUMNS, CELL_ROWS);
    expect(frame?.map.length).toBe(Math.ceil(CELL_COLUMNS / 2) * (CELL_ROWS / 2));
  });
});

describe("packChunk", () => {
  it("gives back the glyphs it was given", () => {
    const glyphs = [
      measure(template("▏", { cell: cellBits(1, leftBar), shape: squareBits(fullSquare) })),
      measure(template(" ")),
      measure(template("🍎", { own: true, width: 2, hist: Float32Array.of(0.6, 0.2, 0.1, 1) })),
    ];
    const back = unpackChunk(structuredClone(packChunk(glyphs)));
    expect(back.map((glyph) => [glyph.char, glyph.width, glyph.own])).toEqual([
      ["▏", 1, false],
      [" ", 1, false],
      ["🍎", 2, true],
    ]);
    expect([...back[0]!.cell!.ink]).toEqual([...glyphs[0]!.cell!.ink]);
    expect([...back[0]!.shape!.map]).toEqual([...glyphs[0]!.shape!.map]);
    expect(back[1]!.cell).toBeNull();
    expect([...back[2]!.hist!]).toEqual([...glyphs[2]!.hist!]);
  });
});

describe("rankByShape", () => {
  // Cropped, a bar on the left and a bar on the right are the same bar:
  // only the in-cell frame can tell them apart.
  const bar = squareBits((x) => x >= 14 && x < 18);
  const glyphs = [
    measure(template("▏", { cell: cellBits(1, leftBar), shape: bar })),
    measure(template("▕", { cell: cellBits(1, rightBar), shape: bar })),
    measure(template("█", { cell: cellBits(1, fullSquare), shape: squareBits(fullSquare) })),
  ];

  it("tells apart marks that differ only by where they sit in the cell", () => {
    const query = {
      width: 1 as const,
      cell: frameOf(cellBits(1, leftBar), CELL_COLUMNS, CELL_ROWS),
      shape: frameOf(bar, SHAPE_SIDE, SHAPE_SIDE),
    };
    const order = rankByShape(glyphs, query, 3).map((glyph) => glyph.char);
    expect(order[0]).toBe("▏");
    expect(order.indexOf("▏")).toBeLessThan(order.indexOf("▕"));
  });

  it("puts them in the order scoring every one of them would", () => {
    const bars = Array.from({ length: 12 }, (_, i) =>
      measure(
        template(String.fromCharCode(0x41 + i), {
          cell: cellBits(1, (x) => x === i),
          shape: squareBits((x) => x >= i * 2 && x < i * 2 + 3),
        }),
      ),
    );
    const query = {
      width: 1 as const,
      cell: frameOf(
        cellBits(1, (x) => x === 5),
        CELL_COLUMNS,
        CELL_ROWS,
      ),
      shape: frameOf(
        squareBits((x) => x >= 10 && x < 13),
        SHAPE_SIDE,
        SHAPE_SIDE,
      ),
    };
    const everyOne = bars
      .map((glyph) => ({
        char: glyph.char,
        score: 0.3 * chamfer(query.cell, glyph.cell) + 0.7 * chamfer(query.shape, glyph.shape),
      }))
      .sort((a, b) => a.score - b.score)
      .map((entry) => entry.char);
    expect(rankByShape(bars, query, 4).map((glyph) => glyph.char)).toEqual(everyOne.slice(0, 4));
  });

  it("finds only glyphs of the sketch's width", () => {
    const wide = measure(template("Ｉ", { width: 2, cell: cellBits(2, leftBar), shape: bar }));
    const query = {
      width: 2 as const,
      cell: frameOf(cellBits(2, leftBar), CELL_COLUMNS * 2, CELL_ROWS),
      shape: frameOf(bar, SHAPE_SIDE, SHAPE_SIDE),
    };
    expect(rankByShape([...glyphs, wide], query, 5).map((glyph) => glyph.char)).toEqual(["Ｉ"]);
  });
});

describe("color", () => {
  const red = oklab(255, 0, 0);
  const green = oklab(0, 160, 0);

  function solid(r: number, g: number, b: number, pixels = 64): Uint8ClampedArray {
    const rgba = new Uint8ClampedArray(pixels * 4);
    for (let i = 0; i < pixels; i++) rgba.set([r, g, b, 255], i * 4);
    return rgba;
  }

  it("scores a glyph by the share of it that is the color", () => {
    const hist = histogram(solid(255, 0, 0));
    expect(colorScore(hist, red)).toBeCloseTo(-1);
    expect(colorScore(hist, green)).toBeGreaterThan(1);
  });

  it("keeps the colors of a glyph apart rather than averaging them", () => {
    const half = new Uint8ClampedArray([...solid(255, 0, 0, 32), ...solid(0, 160, 0, 32)]);
    expect(colorScore(histogram(half), green)).toBeCloseTo(-0.5);
  });

  it("ranks only glyphs with colors of their own, of any width", () => {
    const glyphs = [
      template("🍎", { own: true, width: 2, hist: histogram(solid(255, 0, 0)) }),
      template("🥒", { own: true, width: 2, hist: histogram(solid(0, 160, 0)) }),
      template("⛹", { own: true, width: 1, hist: histogram(solid(0, 150, 0)) }),
      template("A", { hist: null }),
    ].map(measure);
    expect(rankByColor(glyphs, green, 10).map((glyph) => glyph.char)).toEqual(["🥒", "⛹", "🍎"]);
  });
});
