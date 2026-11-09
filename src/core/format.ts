/**
 * The native .plate file format.
 *
 * Plain JSON, versioned, with the three cell channels run-length encoded so
 * a mostly-empty canvas stays small and a diff stays readable. Reading is
 * defensive throughout: a malformed file reports an error rather than
 * producing a half-built plate.
 */

import type { Inset } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef, isValidColorRef } from "@/core/colors";
import { createGrid, type Grid } from "@/core/grid";
import { type Layer, newLayerId } from "@/core/layer";
import { clampDimension } from "@/core/ops";
import {
  type BorderSpec,
  createPlate,
  createTextBlock,
  MAX_DIMENSION,
  type Plate,
  type TextBlock,
} from "@/core/plate";
import {
  clampReach,
  clampTension,
  createSpline,
  MIN_SPLINE_POINTS,
  type Spline,
  type SplinePoint,
} from "@/core/spline";
import type { Align } from "@/core/text";

export const FORMAT_NAME = "ascii-plates";
export const FORMAT_VERSION = 1;
export const FILE_EXTENSION = ".plate";

/** One run of identical values: [value, count]. */
type Run<T> = [T, number];

function encodeRuns<T>(values: ArrayLike<T>): Array<Run<T>> {
  const runs: Array<Run<T>> = [];
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    const last = runs[runs.length - 1];
    if (last && last[0] === value) last[1]++;
    else runs.push([value, 1]);
  }
  return runs;
}

function decodeRuns<T>(runs: ReadonlyArray<Run<T>>, expected: number, fallback: T): T[] {
  const out: T[] = [];
  for (const run of runs) {
    if (!Array.isArray(run) || run.length !== 2) continue;
    const [value, count] = run;
    if (typeof count !== "number" || count < 0) continue;
    for (let i = 0; i < count && out.length < expected; i++) out.push(value);
  }
  while (out.length < expected) out.push(fallback);
  return out;
}

export class PlateFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlateFormatError";
  }
}

function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new PlateFormatError(`Expected ${what} to be an object`);
  }
  return value as Record<string, unknown>;
}

function asInt(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
}

/** A number read as one, where rounding it would be wrong -- a tension. */
function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asColor(value: unknown, fallback: ColorRef): ColorRef {
  const n = asInt(value, fallback);
  return isValidColorRef(n) ? n : fallback;
}

function asAlign(value: unknown): Align {
  return value === "left" || value === "right" || value === "center" ? value : "center";
}

function serializeGrid(grid: Grid): Record<string, unknown> {
  return {
    chars: encodeRuns(grid.chars),
    fg: encodeRuns(Array.from(grid.fg)),
    bg: encodeRuns(Array.from(grid.bg)),
  };
}

function deserializeGrid(raw: unknown, width: number, height: number): Grid {
  const grid = createGrid(width, height);
  const size = width * height;
  if (typeof raw !== "object" || raw === null) return grid;
  const cells = raw as Record<string, unknown>;

  const chars = decodeRuns((cells.chars ?? []) as Array<Run<string>>, size, "");
  const fg = decodeRuns((cells.fg ?? []) as Array<Run<number>>, size, COLOR_INHERIT);
  const bg = decodeRuns((cells.bg ?? []) as Array<Run<number>>, size, COLOR_INHERIT);

  for (let i = 0; i < size; i++) {
    grid.chars[i] = typeof chars[i] === "string" ? chars[i]! : "";
    grid.fg[i] = isValidColorRef(fg[i]!) ? fg[i]! : COLOR_INHERIT;
    grid.bg[i] = isValidColorRef(bg[i]!) ? bg[i]! : COLOR_INHERIT;
  }
  return grid;
}

function serializeLayer(layer: Layer): Record<string, unknown> {
  return {
    name: layer.name,
    visible: layer.visible,
    locked: layer.locked,
    maskEnabled: layer.maskEnabled,
    mask: layer.mask ? encodeRuns(Array.from(layer.mask)) : null,
    cells: serializeGrid(layer.grid),
  };
}

function deserializeLayer(raw: unknown, width: number, height: number, index: number): Layer {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawMask = obj.mask;
  const mask = Array.isArray(rawMask)
    ? Uint8Array.from(decodeRuns(rawMask as Array<Run<number>>, width * height, 0), (v) =>
        v ? 1 : 0,
      )
    : null;

  return {
    id: newLayerId(),
    name: asString(obj.name, `Layer ${index + 1}`),
    visible: asBool(obj.visible, true),
    locked: asBool(obj.locked, false),
    maskEnabled: asBool(obj.maskEnabled, true),
    mask,
    grid: deserializeGrid(obj.cells, width, height),
  };
}

function serializeTextBlock(block: TextBlock): Record<string, unknown> {
  return { ...block };
}

function deserializeTextBlock(raw: unknown): TextBlock {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const base = createTextBlock();
  return {
    text: asString(obj.text, base.text),
    align: asAlign(obj.align),
    color: asColor(obj.color, base.color),
    background: asColor(obj.background, base.background),
  };
}

/**
 * Read a border inset.
 *
 * The inset used to carry all four sides. Files written then are still
 * read: the border is centred now, so each axis takes the smaller of the
 * two old margins, which is the one that still fits.
 */
function deserializeInset(raw: unknown, fallback: Inset): Inset {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const clamp = (v: unknown, d: number) => Math.max(0, Math.min(MAX_DIMENSION, asInt(v, d)));

  if (obj.x !== undefined || obj.y !== undefined) {
    return { x: clamp(obj.x, fallback.x), y: clamp(obj.y, fallback.y) };
  }
  if (obj.left !== undefined || obj.top !== undefined) {
    return {
      x: Math.min(clamp(obj.left, fallback.x), clamp(obj.right, fallback.x)),
      y: Math.min(clamp(obj.top, fallback.y), clamp(obj.bottom, fallback.y)),
    };
  }
  return { ...fallback };
}

function deserializeBorder(raw: unknown, fallback: BorderSpec): BorderSpec {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};

  return {
    enabled: asBool(obj.enabled, fallback.enabled),
    styleId: asString(obj.styleId, fallback.styleId),
    inset: deserializeInset(obj.inset, fallback.inset),
    color: asColor(obj.color, fallback.color),
    background: asColor(obj.background, fallback.background),
  };
}

/**
 * A guide, as the numbers it is.
 *
 * Points go out as `[x, y, corner]` triples rather than objects: a spline
 * is a dozen numbers, and it should read as a dozen numbers in a diff.
 * The flag is written as 0 or 1 for the same reason.
 */
function serializeSpline(spline: Spline): Record<string, unknown> {
  return {
    points: spline.points.map((p) => [round(p.x), round(p.y), p.corner ? 1 : 0]),
    closed: spline.closed,
    tension: spline.tension,
  };
}

/** Four decimals is finer than a cell is ever looked at, and keeps files short. */
function round(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}

/**
 * Read a guide, or report that there is no guide there.
 *
 * Null for anything that would not be a line: a point short of a pair, a
 * triple that is not numbers. A malformed guide is dropped rather than
 * failing the whole document -- it is a construction line, and a plate
 * without it is still the plate.
 */
function deserializeSpline(raw: unknown): Spline | null {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawPoints = Array.isArray(obj.points) ? obj.points : [];

  const points: SplinePoint[] = [];
  for (const entry of rawPoints) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [x, y, corner] = entry as unknown[];
    if (typeof x !== "number" || typeof y !== "number") continue;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    points.push({ x: clampReach(x), y: clampReach(y), corner: corner === 1 || corner === true });
  }
  if (points.length < MIN_SPLINE_POINTS) return null;

  return createSpline(points, asBool(obj.closed, false), clampTension(asNumber(obj.tension, 1)));
}

export function serializePlate(plate: Plate): string {
  const activeIndex = plate.layers.findIndex((l) => l.id === plate.activeLayerId);
  const document = {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    width: plate.width,
    height: plate.height,
    themeId: plate.themeId,
    defaultFg: plate.defaultFg,
    defaultBg: plate.defaultBg,
    border: { ...plate.border, inset: { ...plate.border.inset } },
    title: serializeTextBlock(plate.title),
    caption: serializeTextBlock(plate.caption),
    // Layer ids are reassigned on load, so the active layer travels as an index.
    activeLayer: Math.max(0, activeIndex),
    layers: plate.layers.map(serializeLayer),
    splines: plate.splines.map(serializeSpline),
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

/** Parse a .plate file. Throws PlateFormatError on anything unusable. */
export function deserializePlate(text: string): Plate {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PlateFormatError("File is not valid JSON");
  }

  const doc = asRecord(parsed, "the document");
  if (doc.format !== FORMAT_NAME) {
    throw new PlateFormatError("Not an Ascii Plates file");
  }
  const version = asInt(doc.version, 0);
  if (version > FORMAT_VERSION) {
    throw new PlateFormatError(`File is version ${version}, which this build does not understand`);
  }

  const defaults = createPlate();
  const width = clampDimension(asInt(doc.width, defaults.width));
  const height = clampDimension(asInt(doc.height, defaults.height));

  const rawLayers = Array.isArray(doc.layers) ? doc.layers : [];
  const layers = rawLayers.map((raw, i) => deserializeLayer(raw, width, height, i));
  if (layers.length === 0) layers.push(deserializeLayer({}, width, height, 0));

  const activeIndex = Math.max(0, Math.min(layers.length - 1, asInt(doc.activeLayer, 0)));

  return {
    width,
    height,
    layers,
    activeLayerId: layers[activeIndex]!.id,
    defaultFg: asColor(doc.defaultFg, COLOR_DEFAULT),
    defaultBg: asColor(doc.defaultBg, COLOR_DEFAULT),
    border: deserializeBorder(doc.border, defaults.border),
    title: deserializeTextBlock(doc.title),
    caption: deserializeTextBlock(doc.caption),
    themeId: asString(doc.themeId, defaults.themeId),
    splines: (Array.isArray(doc.splines) ? doc.splines : [])
      .map(deserializeSpline)
      .filter((s): s is Spline => s !== null),
  };
}
