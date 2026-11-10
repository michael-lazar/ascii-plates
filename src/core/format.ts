/**
 * The native .plate file format.
 *
 * Plain JSON, versioned, with the three cell channels run-length encoded so
 * a mostly-empty canvas stays small and a diff stays readable. Reading is
 * defensive throughout: a malformed file reports an error rather than
 * producing a half-built plate.
 */

import { BORDER_NONE_ID, type Inset } from "@/core/border";
import {
  COLOR_INHERIT,
  type ColorRef,
  type Ground,
  isPaletteIndex,
  isValidColorRef,
} from "@/core/colors";
import { createGrid, type Grid } from "@/core/grid";
import { type Layer, newLayerId } from "@/core/layer";
import { clampDimension } from "@/core/ops";
import {
  type BorderSpec,
  createPlate,
  createTextBlock,
  type GroundSpec,
  MAX_DIMENSION,
  type Plate,
  type TextBlock,
} from "@/core/plate";
import {
  clampReach,
  clampTension,
  createSpline,
  DEFAULT_TENSION,
  MIN_SPLINE_POINTS,
  type Spline,
  type SplinePoint,
} from "@/core/spline";
import { getTheme } from "@/core/themes";
import { clampFont, DEFAULT_FONT, type FontSpec } from "@/render/metrics";

export const FORMAT_NAME = "ascii-plates";
/**
 * Version 2 made the ground a thing of its own: two palette slots and an
 * eye, where version 1 had canvas defaults that could defer to the theme,
 * a border with a Show flag and colours of its own, and a title and
 * caption with alignments and colours of their own. All of that still
 * reads; see `deserializeGround` and `deserializeBorder` for how.
 *
 * Version 3 put the font in the file. A plate from before it opens in
 * whatever font the reader is given as the default -- the preference,
 * which is the font it was being shown in anyway.
 */
export const FORMAT_VERSION = 3;

/** What a reader fills in for a file that predates a field. */
export interface ReadDefaults {
  /** The font a plate saved before version 3 opens in. */
  font?: FontSpec;
}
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
  return { text: block.text };
}

/**
 * Read a title or caption. Only the text survives: a version 1 block also
 * carried an alignment and two colours, and the lettering is centred in
 * the ground's ink now, so those are read past.
 */
function deserializeTextBlock(raw: unknown): TextBlock {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return { text: asString(obj.text, createTextBlock().text) };
}

/**
 * Read the ground.
 *
 * Version 2 writes it as `ground`. A version 1 file has `defaultFg` and
 * `defaultBg` instead, either of which may be the old "defer to the
 * theme" value; the theme's own ground stands in for that, which is the
 * colour the plate was showing.
 */
function deserializeGround(doc: Record<string, unknown>, theme: Ground): GroundSpec {
  const raw = doc.ground;
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const slot = (value: unknown, legacy: unknown, fallback: ColorRef): ColorRef => {
    const n = asInt(value ?? legacy, fallback);
    return isPaletteIndex(n) ? n : fallback;
  };
  return {
    fg: slot(obj.fg, doc.defaultFg, theme.fg),
    bg: slot(obj.bg, doc.defaultBg, theme.bg),
    visible: asBool(obj.visible, true),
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

/** Read the font, or fall back to the one the reader was given. */
function deserializeFont(raw: unknown, fallback: FontSpec): FontSpec {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
  if (!obj) return { ...fallback };
  return clampFont({
    family: asString(obj.family, fallback.family),
    size: asNumber(obj.size, fallback.size),
    letterSpacing: asNumber(obj.letterSpacing, fallback.letterSpacing),
    lineHeight: asNumber(obj.lineHeight, fallback.lineHeight),
  });
}

/**
 * Read the border.
 *
 * A version 1 border had a Show flag beside its style; a plate saved with
 * it off opens with a style of none, which is what that flag has become.
 * Its colours are read past: the rule is drawn in the ground's ink now.
 */
function deserializeBorder(raw: unknown, fallback: BorderSpec): BorderSpec {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const shown = asBool(obj.enabled, true);

  return {
    styleId: shown ? asString(obj.styleId, fallback.styleId) : BORDER_NONE_ID,
    inset: deserializeInset(obj.inset, fallback.inset),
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

  return createSpline(
    points,
    asBool(obj.closed, false),
    clampTension(asNumber(obj.tension, DEFAULT_TENSION)),
  );
}

export function serializePlate(plate: Plate): string {
  const activeIndex = plate.layers.findIndex((l) => l.id === plate.activeLayerId);
  const document = {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    width: plate.width,
    height: plate.height,
    themeId: plate.themeId,
    font: { ...plate.font },
    ground: { ...plate.ground },
    border: { styleId: plate.border.styleId, inset: { ...plate.border.inset } },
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
export function deserializePlate(text: string, readDefaults: ReadDefaults = {}): Plate {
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
  const themeId = asString(doc.themeId, defaults.themeId);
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
    ground: deserializeGround(doc, getTheme(themeId).ground),
    border: deserializeBorder(doc.border, defaults.border),
    title: deserializeTextBlock(doc.title),
    caption: deserializeTextBlock(doc.caption),
    font: deserializeFont(doc.font, readDefaults.font ?? DEFAULT_FONT),
    themeId,
    splines: (Array.isArray(doc.splines) ? doc.splines : [])
      .map(deserializeSpline)
      .filter((s): s is Spline => s !== null),
  };
}
