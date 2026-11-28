import { describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT, directColor } from "@/core/colors";
import { createGrid, setCell } from "@/core/grid";
import { cellRows, viewGrid } from "./view";

function sample() {
  const grid = createGrid(12, 2);
  setCell(grid, 0, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
  setCell(grid, 11, 0, { char: "z", fg: COLOR_DEFAULT, bg: 4 });
  setCell(grid, 2, 1, { char: "漢", fg: 10, bg: directColor(1, 2, 3) });
  return grid;
}

describe("viewGrid", () => {
  it("numbers the rows and columns and rules both edges", () => {
    expect(viewGrid(sample())).toBe(
      ["  0         10", "  012345678901", "0│a          z│", "1│  漢        │"].join("\n"),
    );
  });

  it("gives a wide character two columns, so the rulers stay true", () => {
    const row = viewGrid(sample(), { rulers: false }).split("\n")[1]!;
    // Ten characters for twelve columns: the wide one stands for two.
    expect([...row]).toHaveLength(11);
  });

  it("numbers a part of the grid by where it is in the whole", () => {
    expect(viewGrid(sample(), { rect: { x: 9, y: 0, width: 3, height: 1 } })).toBe(
      ["   10", "  901", "0│  z│"].join("\n"),
    );
  });

  it("stands in for half of a wide character the edge cuts through", () => {
    const left = viewGrid(sample(), { rect: { x: 3, y: 1, width: 2, height: 1 }, rulers: false });
    const right = viewGrid(sample(), { rect: { x: 1, y: 1, width: 2, height: 1 }, rulers: false });
    expect(left).toBe("▯ ");
    expect(right).toBe(" ▯");
  });

  it("adds the colors as blocks of the same shape, both halves of a wide character colored", () => {
    const text = viewGrid(sample(), { colors: true, rulers: false });
    const [chars, fg, bg] = text.split("\n\n");
    expect(chars).toBe("a          z\n  漢        ");
    expect(fg!.split("\n").slice(1)).toEqual(["1          .", "  aa        "]);
    expect(bg!.split("\n").slice(1)).toEqual(["           4", "  ##        "]);
  });
});

describe("cellRows", () => {
  it("gives each cell exactly, with null for the right half of a wide character", () => {
    const rows = cellRows(sample(), { x: 1, y: 1, width: 3, height: 1 });
    expect(rows).toEqual([
      [
        ["", COLOR_INHERIT, COLOR_INHERIT, 0],
        ["漢", 10, directColor(1, 2, 3), 0],
        [null, 10, directColor(1, 2, 3), 0],
      ],
    ]);
  });
});
