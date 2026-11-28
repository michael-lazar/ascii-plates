import { describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import { diffGrids, findCells, maskRegions, maskRuns } from "@/core/find";
import { ATTR_BOLD, cloneGrid, createGrid, type Grid, setCell } from "@/core/grid";

function gridOf(rows: string[]): Grid {
  const grid = createGrid(rows[0]!.length, rows.length);
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      if (char !== " ") setCell(grid, x, y, { char, fg: 1, bg: COLOR_INHERIT });
    });
  });
  return grid;
}

describe("findCells", () => {
  const grid = gridOf(["##  #", "#   x", "     "]);

  it("finds a character, with the box around every match", () => {
    const found = findCells(grid, { char: "#" });
    expect(found.count).toBe(4);
    expect(found.bounds).toEqual({ x: 0, y: 0, width: 5, height: 2 });
  });

  it("finds any of several characters", () => {
    expect(findCells(grid, { char: ["#", "x"] }).count).toBe(5);
  });

  it("finds by color and by attribute", () => {
    const styled = cloneGrid(grid);
    setCell(styled, 2, 2, { char: "b", fg: 4, bg: COLOR_INHERIT, attrs: ATTR_BOLD });
    expect(findCells(styled, { fg: 4 }).count).toBe(1);
    expect(findCells(styled, { attrs: ATTR_BOLD }).bounds).toEqual({
      x: 2,
      y: 2,
      width: 1,
      height: 1,
    });
  });

  it("tells empty cells from drawn ones", () => {
    expect(findCells(grid, { empty: false }).count).toBe(5);
    expect(findCells(grid, { empty: true }).count).toBe(10);
  });

  it("looks only inside a rectangle", () => {
    expect(findCells(grid, { char: "#" }, { x: 0, y: 0, width: 2, height: 1 }).count).toBe(2);
  });

  it("does not count the right half of a wide character", () => {
    const wide = createGrid(4, 1);
    setCell(wide, 0, 0, { char: "漢", fg: 1, bg: COLOR_INHERIT });
    expect(findCells(wide, { empty: false }).count).toBe(1);
  });

  it("reports matches as runs and as touching regions, largest first", () => {
    const found = findCells(grid, { char: "#" });
    expect(maskRuns(found.mask, grid.width, grid.height)).toEqual([
      { x: 0, y: 0, length: 2 },
      { x: 4, y: 0, length: 1 },
      { x: 0, y: 1, length: 1 },
    ]);
    expect(maskRegions(found.mask, grid.width, grid.height)).toEqual([
      { bounds: { x: 0, y: 0, width: 2, height: 2 }, count: 3 },
      { bounds: { x: 4, y: 0, width: 1, height: 1 }, count: 1 },
    ]);
  });
});

describe("diffGrids", () => {
  it("counts and boxes the cells that differ", () => {
    const before = gridOf(["abc", "   "]);
    const after = cloneGrid(before);
    setCell(after, 2, 1, { char: "z", fg: 1, bg: COLOR_INHERIT });
    setCell(after, 1, 0, { char: "b", fg: 3, bg: COLOR_INHERIT });
    expect(diffGrids(before, after)).toEqual({
      count: 2,
      bounds: { x: 1, y: 0, width: 2, height: 2 },
      rows: [0, 1],
    });
  });

  it("finds nothing between a grid and its copy", () => {
    const grid = gridOf(["abc"]);
    expect(diffGrids(grid, cloneGrid(grid))).toEqual({ count: 0, bounds: null, rows: [] });
  });
});
