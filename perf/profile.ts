// biome-ignore-all lint/suspicious/noExplicitAny: drives the page through untyped globals
/**
 * CPU profile of one store call on the largest canvas, as the top
 * functions by self time. Run with: node perf/profile.ts "<expr>" [setup]
 */
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const expr = process.argv[2] ?? "store.panBy(-1, 0)";
const setup = process.argv[3] ?? "";
const server = await createServer({ root: ROOT, logLevel: "error", server: { port: 5297 } });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1600, height: 1000 },
  deviceScaleFactor: 2,
});
const cdp = await page.context().newCDPSession(page);
await page.goto(server.resolvedUrls!.local[0]!);
await page.waitForSelector("canvas");
await page.waitForTimeout(1500);
await page.evaluate(async (setup) => {
  const w = window as unknown as Record<string, any>;
  w.__store = (await import("/src/state/store.ts")).store;
  const { setCell } = await import("/src/core/grid.ts");
  w.__ix = await import("/src/state/interactions.ts");
  w.__p = (x: number, y: number) => ({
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
  const store = w.__store;
  store.newDocument(1000, 5000);
  const grid = store.getState().plate.layers[0].grid;
  let s = 1;
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      setCell(grid, x, y, { char: String.fromCharCode(33 + (s % 94)), fg: (s >>> 8) % 16, bg: -1 });
    }
  store.touch({});
  store.setViewport({ zoom: 1, offsetX: 0, offsetY: 0 });
  new Function("store", setup)(store);
  await new Promise((r) => setTimeout(r, 300));
}, setup);
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 100 });
await cdp.send("Profiler.start");
await page.evaluate(async (expr) => {
  const store = (window as unknown as Record<string, any>).__store;
  for (let i = 0; i < 3; i++) {
    new Function("store", expr)(store);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  }
}, expr);
const { profile } = (await cdp.send("Profiler.stop")) as any;
const self = new Map<string, number>();
const dt = profile.timeDeltas as number[];
const byId = new Map(profile.nodes.map((n: any) => [n.id, n]));
profile.samples.forEach((id: number, i: number) => {
  const n: any = byId.get(id);
  const f = n.callFrame;
  const key = `${f.functionName || "(anon)"} ${f.url.replace(/.*\/src\//, "src/").replace(/\?.*/, "")}:${f.lineNumber + 1}`;
  self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
});
const total = [...self.values()].reduce((a, b) => a + b, 0);
console.log(`total sampled ${Math.round(total)}ms over 3 runs`);
for (const [k, v] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18))
  console.log(`${v.toFixed(0).padStart(7)}ms  ${k}`);
await browser.close();
await server.close();
