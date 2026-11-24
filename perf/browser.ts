// biome-ignore-all lint/suspicious/noExplicitAny: drives the page through untyped globals
/**
 * The same sizes in Chromium, through the real app: how long a redraw,
 * a brush stroke and a select-all take on screen, and what the heap holds.
 *
 * Run with: npm run perf:browser. Serves the app from Vite (dev mode, so
 * React's own share is larger than in the packaged app) and drives the
 * editor store directly, which is the same module instance the app uses.
 * Writes perf/results/browser.json.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SIZES: Array<[number, number]> = [
  [80, 24],
  [200, 100],
  [500, 500],
  [1000, 1000],
  [1000, 5000],
];

const server = await createServer({ root: ROOT, logLevel: "error", server: { port: 5298 } });
await server.listen();
const url = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch({ args: ["--js-flags=--max-old-space-size=8192"] });
const page = await browser.newPage({
  viewport: { width: 1600, height: 1000 },
  deviceScaleFactor: 2,
});
const cdp = await page.context().newCDPSession(page);
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto(url);
await page.waitForSelector("canvas");
await page.waitForTimeout(1500);

await page.evaluate(async () => {
  const w = window as unknown as Record<string, unknown>;
  w.__store = (await import("/src/state/store.ts")).store;
  w.__grid = await import("/src/core/grid.ts");
  w.__events = [] as Array<{ name: string; duration: number; processing: number }>;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as PerformanceEventTiming[]) {
      (w.__events as unknown[]).push({
        name: e.name,
        duration: e.duration,
        processing: e.processingEnd - e.processingStart,
      });
    }
  }).observe({ type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
});

async function heapMB(): Promise<number> {
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize } = (await cdp.send("Runtime.getHeapUsage")) as { usedSize: number };
  return Math.round(usedSize / 1048576);
}

/** Run a store call and time it through React's render and the canvas draw. */
async function timed(expr: string, reps = 5): Promise<number> {
  return page.evaluate(
    async ({ expr, reps }) => {
      const store = (window as unknown as { __store: unknown }).__store;
      const run = new Function("store", expr) as (s: unknown) => void;
      const times: number[] = [];
      for (let i = 0; i < reps; i++) {
        const t0 = performance.now();
        run(store);
        await new Promise((r) => setTimeout(r, 0));
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      return Math.round(times[Math.floor(times.length / 2)]! * 10) / 10;
    },
    { expr, reps },
  );
}

const rows: Array<Record<string, number | string>> = [];
for (const [w, h] of SIZES) {
  const row: Record<string, number | string> = { size: `${w}×${h}` };
  const base = await heapMB();
  row.newDoc_ms = await timed(`store.newDocument(${w}, ${h})`, 1);
  // Dense art, written straight into the layer, then one render.
  await page.evaluate(() => {
    const win = window as unknown as Record<string, any>;
    const { setCell } = win.__grid;
    const grid = win.__store.getState().plate.layers[0].grid;
    let s = 1;
    for (let y = 0; y < grid.height; y++)
      for (let x = 0; x < grid.width; x++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        setCell(grid, x, y, {
          char: String.fromCharCode(33 + (s % 94)),
          fg: (s >>> 8) % 16,
          bg: -1,
        });
      }
  });
  row.firstDraw_ms = await timed("store.touch({})", 1);
  row.heapDocMB = (await heapMB()) - base;

  await timed("store.setZoom(1); store.setViewport({ zoom: 1, offsetX: 0, offsetY: 0 })", 1);
  row.redraw100_ms = await timed("store.panBy(-1, 0)");
  await timed("store.setZoom(0.25)", 1);
  row.redraw25_ms = await timed("store.panBy(-1, 0)");
  await timed("store.setViewport({ zoom: 1, offsetX: 0, offsetY: 0 })", 1);

  // A brush stroke with the real mouse: event timing gives each move's
  // latency to the next paint.
  await timed("store.setTool('brush')", 1);
  await page.evaluate(() => {
    (window as unknown as { __events: unknown[] }).__events.length = 0;
  });
  const box = (await page.locator(".canvas-area canvas").first().boundingBox())!;
  const x0 = box.x + 40;
  const y0 = box.y + 40;
  const t0 = Date.now();
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(x0 + i * 10, y0 + (i % 3) * 19);
  await page.mouse.up();
  row.stroke20moves_ms = Date.now() - t0;
  await page.waitForTimeout(300);
  const events = await page.evaluate(
    () => (window as unknown as { __events: Array<{ name: string; duration: number }> }).__events,
  );
  const moves = events.filter((e) => e.name === "pointermove").map((e) => e.duration);
  moves.sort((a, b) => a - b);
  row.moveLatencyMedian_ms = moves.length ? moves[Math.floor(moves.length / 2)]! : "<16";
  row.moveLatencyMax_ms = moves.length ? moves[moves.length - 1]! : "<16";

  // Select all: the ants' redraw.
  await timed("store.selectAll()", 1);
  row.redrawSelAll_ms = await timed("store.set({})");
  await timed("store.clearSelection()", 1);

  // The preview window redraws the whole plate after a change.
  await timed("if (!store.getState().prefs.showPreview) store.togglePreview()", 1);
  await page.waitForTimeout(500);
  row.redrawWithPreview_ms = await page.evaluate(async () => {
    const store = (window as unknown as { __store: any }).__store;
    const t0 = performance.now();
    store.touch({});
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    return Math.round(performance.now() - t0);
  });
  await timed("store.togglePreview()", 1);

  row.addLayer_ms = await timed("store.addLayer()", 3);
  row.heapAfter3LayersMB = (await heapMB()) - base;
  row.undo_ms = await timed("store.undo()", 3);

  rows.push(row);
  console.log(row);
  await timed("store.newDocument(50, 16)", 1);
}

mkdirSync(`${ROOT}perf/results`, { recursive: true });
writeFileSync(`${ROOT}perf/results/browser.json`, JSON.stringify(rows, null, 2));
console.table(rows);
await browser.close();
await server.close();
