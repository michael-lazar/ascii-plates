import { describe, expect, it } from "vitest";
import { type CellDots, type CellShape, evenCell, partLine } from "@/render/cellShapes";
import { cellShapes, isDrawnByApp } from "@/render/drawn";

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));

/** A cell as the renderer measures one: nine dots by nineteen. */
const CELL: CellDots = {
  across: 9,
  down: 19,
  width: 9.2,
  height: 19.4,
  x: (at) => partLine(at, 9, 9.2),
  y: (at) => partLine(at, 19, 19.4),
};

/** Which dots of the cell a character's shapes cover, from its rectangles. */
function lit(char: string, cell = CELL): boolean[][] {
  const out = Array.from({ length: cell.down }, () => Array<boolean>(cell.across).fill(false));
  for (const shape of cellShapes(char, cell) ?? []) {
    if (!("rect" in shape)) throw new Error(`${char} is not rectangles`);
    const [x, y, w, h] = shape.rect;
    for (let row = y; row < y + h; row++) {
      for (let column = x; column < x + w; column++) out[row]![column] = true;
    }
  }
  return out;
}

const column = (dots: boolean[][], x: number) => dots.map((row) => row[x]!);

function bounds(shapes: readonly CellShape[]): [number, number, number, number] {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const shape of shapes) {
    if ("rect" in shape) {
      const [x, y, w, h] = shape.rect;
      xs.push(x, x + w);
      ys.push(y, y + h);
    } else {
      for (const [x, y] of shape.rings.flat()) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

describe("isDrawnByApp", () => {
  it("is the set terminals draw themselves", () => {
    for (const char of ["█", "░", "─", "╬", "╭", "╳", "🬀", "🭇", "🭻", "◢", "◸", "⠁", "⣿"]) {
      expect(isDrawnByApp(char), char).toBe(true);
    }
    expect(isDrawnByApp(String.fromCodePoint(0x1cd00))).toBe(true);
  });

  it("leaves the lines no terminal draws to the font", () => {
    for (const char of ["_", "‾", "‗", "¯", "―", "—", "|", "⎺", "A", " ", "○", "▶"]) {
      expect(isDrawnByApp(char), char).toBe(false);
    }
  });
});

describe("cellShapes", () => {
  it("keeps every shape inside its cell", () => {
    const chars = [...range(0x2500, 0x257f), ...range(0x1fb3c, 0x1fb6f), ...range(0x2800, 0x28ff)];
    for (const char of [...chars, ..."◢◣◤◥◸◹◺◿"]) {
      const shapes = cellShapes(char, CELL);
      expect(shapes, char).not.toBeNull();
      if (shapes!.length === 0) continue;
      const [x0, y0, x1, y1] = bounds(shapes!);
      expect(x0, char).toBeGreaterThanOrEqual(-1e-9);
      expect(y0, char).toBeGreaterThanOrEqual(-1e-9);
      expect(x1, char).toBeLessThanOrEqual(CELL.across + 1e-9);
      expect(y1, char).toBeLessThanOrEqual(CELL.down + 1e-9);
    }
  });

  it("is nothing for the blocks, which have their own table, or a letter", () => {
    for (const char of ["█", "▒", "🬀", "A"]) expect(cellShapes(char, CELL)).toBeNull();
  });
});

describe("box drawing", () => {
  it("runs a light rule from edge to edge, one dot thick", () => {
    const dots = lit("─");
    const rows = dots.filter((row) => row.some(Boolean));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.every(Boolean)).toBe(true);
  });

  it("puts the vertical and the horizontal rule on the same slot in every character", () => {
    // The row lit at an edge the horizontal reaches, the column lit at the top or bottom.
    const across = (char: string) => lit(char).findIndex((row) => row[0] || row[CELL.across - 1]);
    const down = (char: string) => {
      const dots = lit(char);
      return Math.max(dots[0]!.indexOf(true), dots[CELL.down - 1]!.indexOf(true));
    };
    expect(new Set(["─", "┼", "├", "┤", "┬", "┴"].map(across)).size).toBe(1);
    expect(new Set(["│", "┼", "├", "┤", "┌", "┐"].map(down)).size).toBe(1);
  });

  it("turns a corner with no spur past either arm", () => {
    const dots = lit("┌");
    const y = dots.findIndex((row) => row.some(Boolean));
    const x = dots[y]!.indexOf(true);
    // Nothing above the horizontal arm, nothing left of the vertical one.
    expect(dots.slice(0, y).flat().some(Boolean)).toBe(false);
    expect(dots.flatMap((row) => row.slice(0, x)).some(Boolean)).toBe(false);
    expect(column(dots, x).slice(y).every(Boolean)).toBe(true);
    expect(dots[y]!.slice(x).every(Boolean)).toBe(true);
  });

  it("draws a heavy rule twice as thick as a light one", () => {
    const thickness = (char: string) => lit(char).filter((row) => row.some(Boolean)).length;
    expect(thickness("━")).toBe(2 * thickness("─"));
  });

  it("draws a double rule as two lines with a dot between", () => {
    const rows = lit("═").map((row) => row.every(Boolean));
    const first = rows.indexOf(true);
    expect(rows.slice(first, first + 3)).toEqual([true, false, true]);
  });

  it("runs a light rule through the gap of a double one", () => {
    const light = lit("─").findIndex((row) => row.some(Boolean));
    const double = lit("═").findIndex((row) => row.some(Boolean));
    expect(light).toBe(double + 1);
  });

  it("draws a double corner as two corners, one inside the other", () => {
    const dots = lit("╔");
    const top = dots.findIndex((row) => row.some(Boolean));
    const outer = dots[top]!.indexOf(true);
    const inner = dots[top + 2]!.indexOf(true, outer + 1);
    expect(inner).toBe(outer + 2);
    // The gap between the two lines is open all the way round.
    expect(dots[top + 1]![outer + 1]).toBe(false);
    expect(dots[top + 1]![CELL.across - 1]).toBe(false);
  });

  it("breaks both lines of a double cross where the other crosses them", () => {
    const dots = lit("╬");
    const y = dots.findIndex((row) => row.some((dot, x) => dot && x === 0));
    const x = dots[0]!.indexOf(true);
    // Every line stops at the gap, so the middle of the cross is open.
    expect(dots[y + 1]![x + 1]).toBe(false);
    expect(dots[y]![x + 1]).toBe(false);
    expect(dots[y + 1]![x]).toBe(false);
  });

  it("joins a single rule to both lines of a double it turns into", () => {
    // ╒: down single, right double. The vertical reaches the upper line.
    const dots = lit("╒");
    const upper = dots.findIndex((row) => row.some(Boolean));
    const x = dots[CELL.down - 1]!.indexOf(true);
    expect(column(dots, x).slice(upper).every(Boolean)).toBe(true);
  });

  it("stops a single rule at the near line of a double it meets side on", () => {
    // ╟: the single right arm reaches only the right line of the double.
    const dots = lit("╟");
    const y = dots.findIndex((row) => row[CELL.across - 1]);
    const left = dots[0]!.indexOf(true);
    expect(dots[y]![left + 1]).toBe(false);
  });

  it("leaves even gaps between the dashes of a dashed rule", () => {
    const row = lit("┈").find((r) => r.some(Boolean))!;
    const dashes = row
      .join("")
      .split("false")
      .filter((run) => run.includes("true"));
    expect(dashes).toHaveLength(4);
  });

  it("draws the rounded corners and the diagonals as outlines", () => {
    for (const char of ["╭", "╮", "╯", "╰", "╱", "╲"]) {
      const shapes = cellShapes(char, CELL)!;
      expect(shapes.every((shape) => "rings" in shape)).toBe(true);
    }
    expect(cellShapes("╳", CELL)).toHaveLength(2);
  });

  it("starts a rounded corner's arms where the straight rules are", () => {
    const [x0, y0, x1, y1] = bounds(cellShapes("╭", CELL)!);
    const slot = lit("│")[0]!.indexOf(true);
    expect(x0).toBeCloseTo(slot);
    expect(y0).toBeCloseTo(lit("─").findIndex((row) => row.some(Boolean)));
    expect(x1).toBe(CELL.across);
    expect(y1).toBe(CELL.down);
  });
});

describe("wedges and triangles", () => {
  it("fills the corner each wedge's name gives", () => {
    // 🭇: LOWER RIGHT BLOCK DIAGONAL LOWER CENTRE TO LOWER MIDDLE RIGHT.
    const [shape] = cellShapes("🭇", evenCell(6, 6))!;
    expect("rings" in shape! && shape.rings[0]).toEqual(
      expect.arrayContaining([
        [6, 6],
        [3, 6],
        [6, 4],
      ]),
    );
  });

  it("meets the sextant grid on the same dots the sextants use", () => {
    const [shape] = cellShapes("🭂", CELL)!;
    const ys = "rings" in shape! ? shape.rings[0]!.map(([, y]) => y) : [];
    expect(ys).toContain(CELL.y(1 / 3));
  });

  it("fills a triangle to three corners of the cell", () => {
    const [shape] = cellShapes("◢", CELL)!;
    expect("rings" in shape! && shape.rings).toEqual([
      [
        [9, 0],
        [9, 19],
        [0, 19],
      ],
    ]);
  });

  it("draws an outline triangle as a ring with a hole", () => {
    const [shape] = cellShapes("◸", CELL)!;
    expect("rings" in shape! && shape.rings).toHaveLength(2);
  });
});

describe("braille", () => {
  it("draws a dot for each bit of the pattern", () => {
    expect(cellShapes("⠀", CELL)).toEqual([]);
    expect(cellShapes("⠁", CELL)).toHaveLength(1);
    expect(cellShapes("⣿", CELL)).toHaveLength(8);
  });

  it("puts dots 7 and 8 on the bottom row", () => {
    const [seven] = cellShapes("⡀", CELL)!;
    const [one] = cellShapes("⠁", CELL)!;
    expect("rect" in seven! && "rect" in one!).toBe(true);
    if ("rect" in seven! && "rect" in one!) {
      expect(seven.rect[0]).toBe(one.rect[0]);
      expect(seven.rect[1]).toBeGreaterThan(CELL.down * 0.75);
    }
  });

  it("makes every dot square", () => {
    for (const shape of cellShapes("⣿", CELL)!) {
      if ("rect" in shape) expect(shape.rect[2]).toBe(shape.rect[3]);
    }
  });
});
