import { describe, expect, it } from "vitest";
import {
  CELL_COLUMNS,
  CELL_ROWS,
  chamfer,
  colorScore,
  distanceMap,
  downsample,
  frameOf,
  type GlyphTemplate,
  GRID_SCALE,
  histogram,
  LEVELS,
  oklab,
  packLevels,
  prepare,
  rankByColor,
  rankByShade,
  rankByShape,
  SHAPE_SIDE,
  shadeScale,
  unpackLevels,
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
    dark: 0.3,
    cy: 0.5,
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

  /** The chamfer distance without direction, for comparison. */
  function plain(a: ReturnType<typeof frameOf>, b: ReturnType<typeof frameOf>): number {
    if (!a || !b) return Number.POSITIVE_INFINITY;
    const mean = (x: NonNullable<typeof a>, y: NonNullable<typeof a>) =>
      [...x.ink].reduce((sum, i) => sum + y.dist[i]!, 0) / x.ink.length / 3;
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
    expect(fill?.heading.some((h) => h === 255)).toBe(true);
  });
});

describe("packLevels", () => {
  it("keeps every level through a round trip", () => {
    const levels = Uint8Array.from({ length: 31 }, (_, i) => i % 16);
    expect([...unpackLevels(packLevels(levels), levels.length)]).toEqual([...levels]);
  });
});

describe("rankByShape", () => {
  // Cropped, a bar on the left and a bar on the right are the same bar:
  // only the in-cell frame can tell them apart.
  const bar = squareBits((x) => x >= 14 && x < 18);
  const glyphs = [
    prepare(template("▏", { cell: cellBits(1, leftBar), shape: bar })),
    prepare(template("▕", { cell: cellBits(1, rightBar), shape: bar })),
    prepare(template("█", { cell: cellBits(1, fullSquare), shape: squareBits(fullSquare) })),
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

  it("finds only glyphs of the sketch's width", () => {
    const wide = prepare(template("Ｉ", { width: 2, cell: cellBits(2, leftBar), shape: bar }));
    const query = {
      width: 2 as const,
      cell: frameOf(cellBits(2, leftBar), CELL_COLUMNS * 2, CELL_ROWS),
      shape: frameOf(bar, SHAPE_SIDE, SHAPE_SIDE),
    };
    expect(rankByShape([...glyphs, wide], query, 5).map((glyph) => glyph.char)).toEqual(["Ｉ"]);
  });
});

describe("shadeScale and rankByShade", () => {
  const glyphs = [
    template("·", { dark: 0.02, cy: 0.5 }),
    template("░", { dark: 0.25, cy: 0.5 }),
    template("▒", { dark: 0.5, cy: 0.5 }),
    template("▀", { dark: 0.5, cy: 0.25 }),
    template("▄", { dark: 0.5, cy: 0.75 }),
    template("█", { dark: 1, cy: 0.5 }),
    template("😀", { dark: 0.9, cy: 0.5, own: true, width: 2 }),
  ].map(prepare);
  const scale = shadeScale(glyphs);

  it("runs from 0 to 1 across, and grows with coverage", () => {
    expect(scale.x(0)).toBe(0);
    expect(scale.x(1)).toBe(1);
    expect(scale.x(0.25)).toBeLessThan(scale.x(0.5));
  });

  it("separates marks at the same shade by where they sit", () => {
    expect(rankByShade(glyphs, scale, 1, [scale.x(0.5), 0], 1)[0]?.char).toBe("▀");
    expect(rankByShade(glyphs, scale, 1, [scale.x(0.5), 1], 1)[0]?.char).toBe("▄");
  });

  it("leaves out glyphs with colors of their own", () => {
    const found = rankByShade(glyphs, scale, 2, [1, 0.5], 10);
    expect(found).toEqual([]);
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
    ].map(prepare);
    expect(rankByColor(glyphs, green, 10).map((glyph) => glyph.char)).toEqual(["🥒", "⛹", "🍎"]);
  });
});
