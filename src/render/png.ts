/**
 * PNG export.
 *
 * Renders the flattened plate to an offscreen canvas at a multiple of the
 * on-screen size, with none of the editor chrome, so what lands in the file
 * is only the artwork. A plate whose Background is hidden exports without its
 * paper: the background is transparent wherever nothing painted one.
 *
 * A plate with something blinking on it exports as an animated PNG of two
 * frames, lit and dark, at the rate the canvas blinks. Lit comes first,
 * because the first frame is also the still image a viewer without APNG
 * shows, and that should be the whole picture. Asked for a still, it
 * writes that lit frame alone.
 */

import { ATTR_BLINK, type Grid, gridHasAttr } from "@/core/grid";
import type { Plate } from "@/core/plate";
import { compositePlate, plateTheme } from "@/core/plate";
import { BLINK_HALF_MS } from "@/render/blink";
import { type FontSpec, measureCell } from "@/render/metrics";
import { type Canvas2D, renderScene } from "@/render/renderer";

/** 2x is retina; 3x and 4x are there for printing. */
export const PNG_SCALES = [1, 2, 3, 4] as const;
export const DEFAULT_PNG_SCALE = 2;

export interface PngOptions {
  scale?: number;
  /** Whether blinking cells animate. Off, the file is the lit frame alone. */
  animate?: boolean;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Render a plate to a canvas sized for the requested scale. */
export function renderPlateToCanvas(
  plate: Plate,
  font: FontSpec,
  options: PngOptions = {},
): HTMLCanvasElement {
  return renderGridToCanvas(plate, compositePlate(plate), font, options, true);
}

/** Whether a plate exports animated: something visible on it blinks. */
export function plateBlinks(plate: Plate): boolean {
  return gridHasAttr(compositePlate(plate), ATTR_BLINK);
}

function renderGridToCanvas(
  plate: Plate,
  grid: Grid,
  font: FontSpec,
  options: PngOptions,
  blinkLit: boolean,
): HTMLCanvasElement {
  const scale = options.scale ?? DEFAULT_PNG_SCALE;
  const theme = plateTheme(plate);

  const probe = createCanvas(1, 1).getContext("2d");
  const metrics = measureCell(font, probe);

  const width = Math.max(1, Math.ceil(grid.width * metrics.cellWidth * scale));
  const height = Math.max(1, Math.ceil(grid.height * metrics.cellHeight * scale));

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create a 2D drawing context");

  // With the Background hidden nothing paints the paper, and the cells no
  // layer gave a background to stay clear: the PNG comes out transparent
  // there, which is what hiding the sheet means in a file.
  renderScene(
    ctx as unknown as Canvas2D,
    {
      grid,
      theme,
      defaultColors: plate.defaultColors,
      paper: plate.backgroundVisible,
      checker: false,
      metrics,
      viewport: { zoom: scale, offsetX: 0, offsetY: 0 },
      selection: null,
      cursor: null,
      blinkLit,
      showGrid: false,
      showCanvasEdge: false,
      backdrop: null,
    },
    width,
    height,
  );
  return canvas;
}

function encodePng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode PNG"));
    }, "image/png");
  });
}

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Render a plate to PNG bytes: animated when something on it blinks and
 * animation was not turned off, still otherwise.
 */
export async function plateToPngBlob(
  plate: Plate,
  font: FontSpec,
  options: PngOptions = {},
): Promise<Blob> {
  const grid = compositePlate(plate);
  const lit = await encodePng(renderGridToCanvas(plate, grid, font, options, true));
  if (options.animate === false || !gridHasAttr(grid, ATTR_BLINK)) return lit;

  const dark = await encodePng(renderGridToCanvas(plate, grid, font, options, false));
  const animated = assembleApng([await bytesOf(lit), await bytesOf(dark)], BLINK_HALF_MS);
  return new Blob([animated], { type: "image/png" });
}

/* --- animated PNG -------------------------------------------------------- */

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

interface Chunk {
  type: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC a PNG chunk carries, over its type and its data. */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Split a PNG into its chunks, in order. */
export function readChunks(png: Uint8Array): Chunk[] {
  if (!SIGNATURE.every((byte, i) => png[i] === byte)) throw new Error("Not a PNG");
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const chunks: Chunk[] = [];
  let at = SIGNATURE.length;
  while (at + 8 <= png.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    chunks.push({ type, data: png.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
    if (type === "IEND") break;
  }
  return chunks;
}

function writeChunks(chunks: readonly Chunk[]): Uint8Array<ArrayBuffer> {
  const size = SIGNATURE.length + chunks.reduce((sum, c) => sum + 12 + c.data.length, 0);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  out.set(SIGNATURE);
  let at = SIGNATURE.length;
  for (const { type, data } of chunks) {
    view.setUint32(at, data.length);
    for (let i = 0; i < 4; i++) out[at + 4 + i] = type.charCodeAt(i);
    out.set(data, at + 8);
    view.setUint32(at + 8 + data.length, crc32(out.subarray(at + 4, at + 8 + data.length)));
    at += 12 + data.length;
  }
  return out;
}

/** A chunk's data built field by field: each field a big-endian integer of 1, 2 or 4 bytes. */
function fields(...values: Array<[value: number, bytes: 1 | 2 | 4]>): Uint8Array {
  const out = new Uint8Array(values.reduce((sum, [, bytes]) => sum + bytes, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [value, bytes] of values) {
    if (bytes === 1) view.setUint8(at, value);
    else if (bytes === 2) view.setUint16(at, value);
    else view.setUint32(at, value);
    at += bytes;
  }
  return out;
}

/**
 * Put still PNGs of one size together as the frames of an animated PNG,
 * each shown for `delayMs`, looping for ever.
 *
 * The first frame keeps its IDAT, so it is also the still image; every
 * later frame's IDAT becomes fdAT, numbered in one sequence with the frame
 * controls. Each frame replaces the one before outright rather than being
 * laid over it, or with the Background hidden the lit glyphs would show
 * through the transparent cells of the dark frame.
 */
export function assembleApng(
  frames: readonly Uint8Array[],
  delayMs: number,
): Uint8Array<ArrayBuffer> {
  const parsed = frames.map(readChunks);
  const header = parsed[0]?.find((c) => c.type === "IHDR");
  if (!header) throw new Error("No frames to animate");
  const same = (c: Chunk | undefined) =>
    c !== undefined &&
    c.data.length === header.data.length &&
    c.data.every((b, i) => b === header.data[i]);
  if (!parsed.every((chunks) => same(chunks.find((c) => c.type === "IHDR")))) {
    throw new Error("Frames differ in size or format");
  }

  const view = new DataView(header.data.buffer, header.data.byteOffset, header.data.byteLength);
  const width = view.getUint32(0);
  const height = view.getUint32(4);
  const APNG_DISPOSE_NONE = 0;
  const APNG_BLEND_SOURCE = 0;

  // Anything the encoder put before the image data, a colour profile or a
  // pixel density, is kept from the first frame.
  const first = parsed[0]!;
  const preamble = first.slice(
    0,
    first.findIndex((c) => c.type === "IDAT"),
  );
  const out: Chunk[] = [...preamble, { type: "acTL", data: fields([frames.length, 4], [0, 4]) }];

  let sequence = 0;
  parsed.forEach((chunks, index) => {
    out.push({
      type: "fcTL",
      data: fields(
        [sequence++, 4],
        [width, 4],
        [height, 4],
        [0, 4],
        [0, 4],
        [delayMs, 2],
        [1000, 2],
        [APNG_DISPOSE_NONE, 1],
        [APNG_BLEND_SOURCE, 1],
      ),
    });
    for (const chunk of chunks) {
      if (chunk.type !== "IDAT") continue;
      if (index === 0) {
        out.push(chunk);
        continue;
      }
      const data = new Uint8Array(4 + chunk.data.length);
      new DataView(data.buffer).setUint32(0, sequence++);
      data.set(chunk.data, 4);
      out.push({ type: "fdAT", data });
    }
  });
  out.push({ type: "IEND", data: new Uint8Array(0) });
  return writeChunks(out);
}
