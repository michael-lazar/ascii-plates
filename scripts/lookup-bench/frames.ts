/**
 * Times how long Character Lookup takes to measure a glyph, and prints a
 * fingerprint of what it measured.
 *
 * Run with: npm run bench:lookup-frames
 *
 * Measuring is most of what building the index costs after drawing. This
 * runs `frameOf` over two thousand glyph-like bitmaps, the same ones every
 * run, in node. A change meant only to make it faster has to leave the
 * fingerprint as it was: the same bytes, so the same search, with no need
 * to run the accuracy benchmark again. A change that moves the fingerprint
 * changes what the search sees, and does need it (npm run bench:lookup).
 */

import { CELL_COLUMNS, CELL_ROWS, frameOf, SHAPE_SIDE } from "../../src/core/lookup.ts";

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const next = random(1);

/** A few strokes of ink at sixteen levels, now and then a fill. */
function glyph(width: number, height: number): Uint8Array {
  const levels = new Uint8Array(width * height);
  const strokes = 1 + Math.floor(next() * 4);
  for (let s = 0; s < strokes; s++) {
    let x = next() * width;
    let y = next() * height;
    const dx = (next() - 0.5) * 1.2;
    const dy = (next() - 0.5) * 1.2;
    const length = 5 + next() * 30;
    for (let i = 0; i < length; i++) {
      x += dx;
      y += dy;
      for (const [ox, oy] of [
        [0, 0],
        [1, 0],
        [0, 1],
      ] as const) {
        const X = Math.round(x) + ox;
        const Y = Math.round(y) + oy;
        if (X >= 0 && Y >= 0 && X < width && Y < height) {
          levels[Y * width + X] = 10 + Math.floor(next() * 6);
        }
      }
    }
  }
  if (next() < 0.15) for (let i = 0; i < levels.length; i++) if (next() < 0.5) levels[i] = 15;
  return levels;
}

const COUNT = 2000;
const cells = Array.from({ length: COUNT }, () => glyph(CELL_COLUMNS, CELL_ROWS));
const shapes = Array.from({ length: COUNT }, () => glyph(SHAPE_SIDE, SHAPE_SIDE));

let hash = 0;
const mix = (values: ArrayLike<number>) => {
  for (let i = 0; i < values.length; i++) hash = Math.imul(hash ^ values[i]!, 0x01000193) >>> 0;
};

// Warmed up first, so the timing is of the code and not the compiler.
for (let i = 0; i < 200; i++) {
  frameOf(cells[i]!, CELL_COLUMNS, CELL_ROWS);
  frameOf(shapes[i]!, SHAPE_SIDE, SHAPE_SIDE);
}
const start = performance.now();
for (let i = 0; i < COUNT; i++) {
  const cell = frameOf(cells[i]!, CELL_COLUMNS, CELL_ROWS);
  const shape = frameOf(shapes[i]!, SHAPE_SIDE, SHAPE_SIDE);
  for (const frame of [cell, shape]) {
    if (!frame) continue;
    mix(frame.ink);
    mix(frame.map);
  }
}
const each = (performance.now() - start) / COUNT;
console.log(`${each.toFixed(3)} ms a glyph, both frames; fingerprint ${hash.toString(16)}`);
