/**
 * How much of compositing is the loop's own overhead: the real
 * compositePlate against a bare loop over the typed arrays, with no masks
 * and no frame, which is a floor for any rewrite of the same full pass,
 * and against recompositing only the few cells a stroke step touches.
 */
import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { createGrid, EMPTY, type Grid, STYLE_BLINK, setCell } from "@/core/grid";
import { createHistory } from "@/core/history";
import { compositeCell } from "@/core/layer";
import * as ops from "@/core/ops";
import { compositePlate, createPlate, type Plate } from "@/core/plate";

function fill(plate: Plate, li: number): void {
  const grid = plate.layers[li]!.grid;
  let s = li + 1;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      if (s % 3)
        setCell(grid, x, y, {
          char: String.fromCharCode(33 + (s % 94)),
          fg: s % 16,
          bg: COLOR_DEFAULT,
        });
    }
}

function bareComposite(plate: Plate): Grid {
  const out = createGrid(plate.width, plate.height);
  const grids = plate.layers.filter((l) => l.visible).map((l) => l.grid);
  for (let i = 0; i < out.chars.length; i++) {
    let char = EMPTY;
    let fg = COLOR_DEFAULT;
    let bg = COLOR_DEFAULT;
    let haveBg = false;
    let style = 0;
    for (let g = grids.length - 1; g >= 0; g--) {
      const grid = grids[g]!;
      if (char === EMPTY && grid.chars[i] !== EMPTY) {
        char = grid.chars[i]!;
        fg = grid.fg[i] === COLOR_INHERIT ? COLOR_DEFAULT : grid.fg[i]!;
        style = grid.style[i]!;
      }
      if (!haveBg && grid.bg[i] !== COLOR_INHERIT) {
        bg = grid.bg[i]!;
        haveBg = true;
      }
      if (char !== EMPTY && haveBg) break;
    }
    out.chars[i] = char;
    out.fg[i] = fg;
    out.bg[i] = bg;
    out.style[i] = style;
  }
  return out;
}

function hasBlinkLoop(grid: Grid): boolean {
  const s = grid.style;
  for (let i = 0; i < s.length; i++) if (s[i]! & STYLE_BLINK) return true;
  return false;
}

const t = (fn: () => unknown, reps: number) => {
  fn();
  const t0 = performance.now();
  for (let i = 0; i < reps; i++) fn();
  return Math.round(((performance.now() - t0) / reps) * 100) / 100;
};

it("composite floor", () => {
  const out = [];
  for (const [w, h] of [
    [200, 100],
    [1000, 1000],
    [1000, 5000],
  ] as const) {
    let plate = createPlate(w, h);
    for (let i = 1; i < 3; i++) plate = ops.addLayer(createHistory(), plate);
    for (let i = 0; i < 3; i++) fill(plate, i);
    const reps = w * h > 1e6 ? 2 : 5;
    const full = compositePlate(plate);
    const stack = plate.layers;
    const defaults = { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT };
    out.push({
      size: `${w}×${h}`,
      compositePlate_ms: t(() => compositePlate(plate), reps),
      bareLoop_ms: t(() => bareComposite(plate), reps),
      // One stroke step with a 3×3 nib touches about 9 cells, plus a column each side.
      dirtyRect15cells_ms: t(() => {
        for (let y = 10; y < 13; y++)
          for (let x = 9; x < 14; x++) setCell(full, x, y, compositeCell(stack, x, y, defaults));
      }, 200),
      blinkSome_ms: t(() => full.style.some((v) => (v & STYLE_BLINK) !== 0), reps),
      blinkLoop_ms: t(() => hasBlinkLoop(full), reps),
    });
  }
  console.table(out);
  writeFileSync("perf/results/composite.json", JSON.stringify(out, null, 2));
});
