/**
 * Measures Character Lookup's shape search against the sketches in
 * sketches.ts, with the app's own code.
 *
 * Run with: npm run bench:lookup            (add -- --misses for every miss)
 *
 * It starts the dev server, opens the app in Playwright's Chromium, builds
 * a fresh index there exactly as the window would, and searches it with
 * every sketch as drawn and redrawn three ways: a little larger or
 * smaller, moved, tilted and wobbled, the same three ways every run. What
 * it reports:
 *
 * - how often the right character comes first, in the first row of eight,
 *   and in the first twenty-four, of 160 searches;
 * - how long the index took to build, how many glyphs it holds and how
 *   many megabytes, and how long a search takes.
 *
 * Accuracy is the number to hold: a change to how glyphs are measured or
 * scored is worth having when it keeps it. One point is 1.6 searches, so a
 * point or two either way is noise. Timings here are Chromium's on this
 * machine, unbundled, and come out a little different from the packaged
 * app's; compare them run against run, not against docs/design.
 */

import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { SKETCHES, type Stroke } from "./sketches.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** How many results the window asks for. */
const LIMIT = 96;

/** A seeded generator, so the redrawn sketches are the same every run. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** A sketch redrawn as a person might: a little smaller or larger, moved, tilted, wobbly. */
function redraw(strokes: Stroke[], next: () => number): Stroke[] {
  const scale = 1 + (next() - 0.5) * 0.25;
  const turn = (next() - 0.5) * 0.12;
  const dx = (next() - 0.5) * 0.12;
  const dy = (next() - 0.5) * 0.08;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return strokes.map((stroke) =>
    stroke.map(([x, y]) => {
      // Turned in square units: across the cell is half as far as down it.
      const X = (x - 0.5) * 0.5;
      const Y = y - 0.5;
      const rx = X * Math.cos(turn) - Y * Math.sin(turn);
      const ry = X * Math.sin(turn) + Y * Math.cos(turn);
      return [
        clamp((rx * scale) / 0.5 + 0.5 + dx + (next() - 0.5) * 0.03),
        clamp(ry * scale + 0.5 + dy + (next() - 0.5) * 0.015),
      ];
    }),
  );
}

interface Search {
  id: string;
  drawn: boolean;
  strokes: Stroke[];
  accept: string;
}

const searches: Search[] = SKETCHES.flatMap((sketch) => {
  const next = random(sketch.id.length * 7919);
  return [0, 1, 2, 3].map((n) => ({
    id: sketch.id,
    drawn: n === 0,
    strokes: n === 0 ? sketch.strokes : redraw(sketch.strokes, next),
    accept: sketch.accept.source,
  }));
});

const server = await createServer({ root: ROOT, logLevel: "error", server: { port: 5299 } });
await server.listen();
const url = server.resolvedUrls?.local[0];
const browser = await chromium.launch();
try {
  if (!url) throw new Error("The dev server did not say where it is");
  const page = await browser.newPage();
  await page.goto(url);
  const report = await page.evaluate(
    async ({ searches, limit }) => {
      const { lookupIndex } = await import("/src/ui/lookupIndex.ts");
      const { rankByShape } = await import("/src/core/lookup.ts");
      const { createSketcher, documentSurface } = await import("/src/render/glyphTemplates.ts");
      const { characterNames, loadCatalog } = await import("/src/core/characters.ts");
      const catalog = await loadCatalog();
      const names = characterNames(catalog);
      const seen = new Set();
      const chars = [];
      for (const entry of catalog.entries) {
        if (seen.has(entry.char)) continue;
        seen.add(entry.char);
        chars.push([entry.char, entry.width]);
      }

      // Built afresh, under a key nothing was kept under.
      await lookupIndex.clear();
      const start = performance.now();
      lookupIndex.open(`bench:${Date.now()}`, chars);
      while (lookupIndex.phase.kind !== "ready") {
        if (lookupIndex.phase.kind === "unavailable") throw new Error("The index cannot be built");
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const build = performance.now() - start;
      const glyphs = lookupIndex.glyphs;
      let bytes = 0;
      for (const glyph of glyphs) {
        for (const frame of [glyph.cell, glyph.shape]) {
          if (frame) bytes += frame.ink.byteLength + frame.map.byteLength;
        }
        if (glyph.hist) bytes += glyph.hist.byteLength;
      }

      const sketcher = createSketcher(documentSurface);
      const results = [];
      for (const search of searches) {
        const query = sketcher(search.strokes, 1);
        const begin = performance.now();
        const found = rankByShape(glyphs, query, limit);
        const ms = performance.now() - begin;
        const accept = new RegExp(search.accept);
        const rank = found.findIndex((glyph) =>
          accept.test((names.get(glyph.char) ?? "").toLowerCase()),
        );
        results.push({
          id: search.id,
          drawn: search.drawn,
          rank,
          ms,
          first: found
            .slice(0, 8)
            .map((g) => g.char)
            .join(" "),
        });
      }
      return { build, glyphs: glyphs.length, bytes, results };
    },
    { searches, limit: LIMIT },
  );

  const { results } = report;
  const within = (n: number) => results.filter((r) => r.rank >= 0 && r.rank < n).length;
  const percent = (n: number) => `${((100 * n) / results.length).toFixed(0)}%`;
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const median = times[times.length >> 1] ?? 0;
  console.log(
    `${results.length} searches (${SKETCHES.length} sketches, as drawn and redrawn three ways)`,
  );
  console.log(`  right character first      ${percent(within(1))}`);
  console.log(`  in the first row of eight  ${percent(within(8))}`);
  console.log(`  in the first twenty-four   ${percent(within(24))}`);
  console.log(
    `index: ${report.glyphs} glyphs, ${(report.bytes / 1e6).toFixed(1)} MB, built in ${(report.build / 1000).toFixed(1)} s`,
  );
  console.log(
    `search: median ${median.toFixed(1)} ms, slowest ${(times.at(-1) ?? 0).toFixed(1)} ms`,
  );

  const all = process.argv.includes("--misses");
  const missed = results.filter((r) => r.rank !== 0 && (all || r.drawn));
  console.log(`\n${all ? "Every miss" : "Misses as drawn"} (rank, then the first eight):`);
  for (const r of missed) {
    const where = r.rank < 0 ? `not in ${LIMIT}` : `#${r.rank + 1}`;
    console.log(`  ${r.id.padEnd(18)} ${r.drawn ? "" : "redrawn "}${where.padEnd(10)} ${r.first}`);
  }
} finally {
  await browser.close();
  await server.close();
}
