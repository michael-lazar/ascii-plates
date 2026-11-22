/**
 * How the document model scales with the canvas: every operation that
 * touches the whole plate, timed at sizes from a terminal screen to the
 * largest canvas allowed. Prints a table and writes perf/results/node.json.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { COLOR_DEFAULT } from "@/core/colors";
import { deserializePlate, serializePlate } from "@/core/format";
import { gridHasStyle, STYLE_BLINK, setCell } from "@/core/grid";
import { createHistory, type Transaction } from "@/core/history";
import * as ops from "@/core/ops";
import { floodFill } from "@/core/paint";
import { clonePlate, compositePlate, createPlate, type Plate, plateTheme } from "@/core/plate";
import { selectAll } from "@/core/selection";
import { plateToAnsi, plateToText } from "@/core/transfer";
import { type Canvas2D, type RenderScene, renderScene } from "@/render/renderer";
import { pointerDown, pointerMove, pointerUp } from "@/state/interactions";
import { EditorStore } from "@/state/store";

const SIZES: Array<[number, number]> = [
  [80, 24],
  [200, 100],
  [500, 500],
  [1000, 1000],
  [1000, 5000],
];

const gc = (globalThis as { gc?: () => void }).gc ?? (() => {});
const heap = () => {
  gc();
  gc();
  const m = process.memoryUsage();
  return m.heapUsed + m.arrayBuffers;
};
const MB = (b: number) => Math.round((b / 1048576) * 10) / 10;

function time<T>(fn: () => T, reps = 1): { ms: number; value: T } {
  let value!: T;
  const t0 = performance.now();
  for (let i = 0; i < reps; i++) value = fn();
  return { ms: (performance.now() - t0) / reps, value };
}

/** Fill a layer with ASCII and palette colours, as busy as art gets. */
function fillDense(plate: Plate, layerIndex = 0, seed = 1): void {
  let s = seed;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
  const grid = plate.layers[layerIndex]!.grid;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      const r = rnd();
      setCell(grid, x, y, {
        char: String.fromCharCode(33 + (r % 94)),
        fg: (r >>> 8) % 16,
        bg: (r >>> 12) % 3 === 0 ? (r >>> 16) % 16 : COLOR_DEFAULT,
      });
    }
}

/** Lines of text with runs of space, coloured in bands: what drawn art looks like. */
function fillTypical(plate: Plate): void {
  const grid = plate.layers[0]!.grid;
  const words = ["/\\__/\\", "(o.o)", "~~~~~", "|||", "#####", "+--+", ".:;:."];
  for (let y = 0; y < grid.height; y++) {
    let x = (y * 7) % 13;
    let k = y;
    while (x < grid.width) {
      const word = words[k++ % words.length]!;
      for (const ch of word) {
        if (x >= grid.width) break;
        setCell(grid, x++, y, { char: ch, fg: (y >> 3) % 16, bg: COLOR_DEFAULT });
      }
      x += 3 + (k % 9);
    }
  }
}

class NullCtx implements Canvas2D {
  canvas = { width: 1600, height: 1000 };
  calls = 0;
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  lineDashOffset = 0;
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = "source-over";
  font = "";
  textAlign: CanvasTextAlign = "start";
  textBaseline: CanvasTextBaseline = "alphabetic";
  save() {}
  restore() {}
  clearRect() {}
  fillRect() {
    this.calls++;
  }
  strokeRect() {}
  fillText() {
    this.calls++;
  }
  beginPath() {}
  closePath() {}
  moveTo() {}
  lineTo() {
    this.calls++;
  }
  stroke() {}
  fill() {}
  setLineDash() {}
  drawImage() {}
}

function scene(plate: Plate, grid: ReturnType<typeof compositePlate>, zoom: number): RenderScene {
  return {
    grid,
    theme: plateTheme(plate),
    defaultColors: plate.defaultColors,
    paper: true,
    checker: true,
    metrics: {
      cellWidth: 9.6,
      cellHeight: 19,
      baseline: 15,
      fontSize: 16,
      fontString: "16px monospace",
    },
    viewport: { zoom, offsetX: 0, offsetY: 0 },
    selection: null,
    cursor: null,
    showGrid: false,
    showCanvasEdge: true,
    backdrop: "#808080",
  } as RenderScene;
}

const pointer = (x: number, y: number) => ({
  cell: { x, y },
  px: 0,
  py: 0,
  button: 0,
  shiftKey: false,
  altKey: false,
  accelKey: false,
  spaceKey: false,
  cellSize: { width: 9.6, height: 19 },
});

type Row = Record<string, string | number>;
const rows: Row[] = [];

it("scales with the canvas", () => {
  for (const [w, h] of SIZES) {
    const cells = w * h;
    const row: Row = { size: `${w}×${h}`, cells };
    const reps = cells < 100_000 ? 20 : cells < 1_000_000 ? 3 : 1;

    // Memory: one empty plate, then a dense layer.
    const h0 = heap();
    let plate = createPlate(w, h);
    row["emptyLayerMB"] = MB(heap() - h0);
    fillDense(plate);
    row["denseLayerMB"] = MB(heap() - h0);

    // Compositing: what every stroke step pays (the canvas asks each revision).
    row["composite1L_ms"] = time(() => compositePlate(plate), reps).ms;
    for (let i = 1; i < 4; i++) plate = ops.addLayer(createHistory(), plate);
    fillDense(plate, 2, 7);
    row["composite4L_ms"] = time(() => compositePlate(plate), reps).ms;

    // Snapshot history: add layer costs before + after + clone of after.
    const history = createHistory();
    const h1 = heap();
    const t = time(() => {
      plate = ops.addLayer(history, plate);
    });
    row["addLayer_ms"] = t.ms;
    row["addLayerRetainedMB"] = MB(heap() - h1);
    row["clonePlate_ms"] = time(() => clonePlate(plate), reps).ms;

    // Files: the dense five-layer plate (worst case), and one layer of
    // typical art, pretty-printed as saved and compact for comparison.
    try {
      const ser = time(() => serializePlate(plate));
      row["save5Dense_ms"] = ser.ms;
      row["file5DenseMB"] = MB(ser.value.length);
      row["open5Dense_ms"] = time(() => deserializePlate(ser.value)).ms;
    } catch (e) {
      row["save5Dense_ms"] = `FAILS: ${(e as Error).message}`;
    }
    {
      const typical = createPlate(w, h);
      fillTypical(typical);
      const ser = time(() => serializePlate(typical));
      row["saveTypical_ms"] = ser.ms;
      row["fileTypicalMB"] = MB(ser.value.length);
      row["fileTypicalCompactMB"] = MB(JSON.stringify(JSON.parse(ser.value)).length);
      row["openTypical_ms"] = time(() => deserializePlate(ser.value)).ms;
    }
    row["exportText_ms"] = time(() => plateToText(plate)).ms;
    row["exportAnsi_ms"] = time(() => plateToAnsi(plate)).ms;
    const composited = compositePlate(plate);
    row["blinkScan_ms"] = time(() => gridHasStyle(composited, STYLE_BLINK), reps).ms;

    // Drawing: a viewport at 100% (only visible cells) vs zoomed right out.
    const ctx = new NullCtx();
    row["frame100_ms"] = time(
      () => renderScene(ctx, scene(plate, composited, 1), 1600, 1000),
      reps,
    ).ms;
    ctx.calls = 0;
    row["frame25_ms"] = time(() => renderScene(ctx, scene(plate, composited, 0.25), 1600, 1000)).ms;
    row["frame25_calls"] = ctx.calls;
    // Select all: marching ants walk the whole selection every frame.
    const sel = { ...scene(plate, composited, 1), selection: selectAll(w, h), antPhase: 1 };
    row["frameSelAll_ms"] = time(() => renderScene(ctx, sel, 1600, 1000), reps).ms;
    // The preview window draws the whole plate (capped at 4096px).
    const whole = Math.min(1, 4096 / Math.max(w * 9.6, h * 19));
    ctx.calls = 0;
    row["previewFull_ms"] = time(() =>
      renderScene(
        ctx,
        { ...scene(plate, composited, whole), backdrop: null },
        w * 9.6 * whole,
        h * 19 * whole,
      ),
    ).ms;
    row["previewFull_calls"] = ctx.calls;

    rows.push(row);
    console.log(row);
  }

  // Interactions through the store, as the canvas drives them.
  for (const [w, h] of SIZES) {
    const row = rows.find((r) => r.size === `${w}×${h}`)!;
    const store = new EditorStore();
    store.newDocument(w, h);
    fillDense(store.getState().plate);
    store.touch({});
    store.composited();
    store.setTool("brush");
    // A brush stroke of 30 moves, each followed by the canvas asking for the composite.
    pointerDown(store, pointer(5, 5));
    store.composited();
    const moves = time(() => {
      for (let i = 1; i <= 30; i++) {
        pointerMove(store, pointer(5 + i, 5 + (i % 3)));
        store.composited();
      }
    });
    row["strokeMove_ms"] = moves.ms / 30;
    row["strokeCommit_ms"] = time(() => pointerUp(store, pointer(35, 5))).ms;

    // Flood fill of the whole canvas on a blank layer, then undo it.
    store.addLayer();
    const before = heap();
    const fill = time(() =>
      store.edit("Fill", (tx: Transaction, ctx) => {
        floodFill(tx, ctx, 0, 0, { char: "#", fg: 1, bg: COLOR_DEFAULT });
      }),
    );
    row["fillAll_ms"] = fill.ms;
    row["fillAllHistoryMB"] = MB(heap() - before);
    row["undoFill_ms"] = time(() => store.undo()).ms;
    row["selectAllDelete_ms"] = time(() => {
      store.selectAll();
      store.deleteSelection();
    }).ms;
    console.log(row);
  }

  for (const r of rows)
    for (const k of Object.keys(r))
      if (typeof r[k] === "number" && k.endsWith("_ms"))
        r[k] = Math.round((r[k] as number) * 100) / 100;
  mkdirSync("perf/results", { recursive: true });
  writeFileSync("perf/results/node.json", JSON.stringify(rows, null, 2));
  console.table(rows);
});
