/**
 * The native .plate file format.
 *
 * Plain JSON, versioned, with the four cell channels run-length encoded so
 * a mostly-empty canvas stays small and a diff stays readable. Reading is
 * defensive throughout: a malformed file reports an error rather than
 * producing a half-built plate.
 */

import type { Inset } from "@/core/border";
import {
  COLOR_INHERIT,
  type ColorRef,
  type DefaultColors,
  directFromHex,
  extendedHex,
  isConcreteColor,
  isDirectColor,
  isExtendedColor,
  isValidColorRef,
} from "@/core/colors";
import { createGrid, EMPTY, type Grid, STYLE_MASK, STYLE_NONE } from "@/core/grid";
import { type Layer, newLayerId } from "@/core/layer";
import { clampDimension } from "@/core/ops";
import {
  createPlate,
  createTextBlock,
  type FrameSpec,
  MAX_DIMENSION,
  MAX_SWATCHES,
  type Plate,
  type TextBlock,
} from "@/core/plate";
import { type ReferenceImage, readReference } from "@/core/reference";
import {
  clampReach,
  clampTension,
  createSpline,
  DEFAULT_TENSION,
  MIN_SPLINE_POINTS,
  type Spline,
  type SplinePoint,
} from "@/core/spline";
import { getTheme, readPalette } from "@/core/themes";
import { clampFont, DEFAULT_FONT, type FontSpec } from "@/render/metrics";

export const FORMAT_NAME = "ascii-plates";
/**
 * Bumped when the shape of the file changes. Nothing reads an older
 * shape: no plate was saved before the format settled, so each field is
 * read as it is written today and a missing one takes its default.
 */
export const FORMAT_VERSION = 9;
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

/** A file written by a newer format than this build reads. */
export class PlateVersionError extends PlateFormatError {
  constructor(message: string) {
    super(message);
    this.name = "PlateVersionError";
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

/**
 * A colour as the file holds it.
 *
 * A slot, a fixed colour and the two specials go out as the numbers they
 * are. A direct colour goes out as "#rrggbb": it is an RGB value, and it
 * should read as one in a diff rather than as the integer it is packed
 * into.
 */
function encodeColor(color: ColorRef): number | string {
  return isDirectColor(color) ? extendedHex(color)! : color;
}

/** Read a colour back; anything that is not one comes in Transparent. */
function decodeColor(value: unknown): ColorRef {
  if (typeof value === "string") return directFromHex(value) ?? COLOR_INHERIT;
  // A direct colour is only ever written as a string, so a number that
  // large is not one of ours.
  if (typeof value !== "number" || !isValidColorRef(value) || isDirectColor(value)) {
    return COLOR_INHERIT;
  }
  return value;
}

function serializeGrid(grid: Grid): Record<string, unknown> {
  return {
    chars: encodeRuns(grid.chars),
    fg: encodeRuns(Array.from(grid.fg, encodeColor)),
    bg: encodeRuns(Array.from(grid.bg, encodeColor)),
    style: encodeRuns(Array.from(grid.style)),
  };
}

function deserializeGrid(raw: unknown, width: number, height: number): Grid {
  const grid = createGrid(width, height);
  const size = width * height;
  if (typeof raw !== "object" || raw === null) return grid;
  const cells = raw as Record<string, unknown>;

  const chars = decodeRuns((cells.chars ?? []) as Array<Run<string>>, size, "");
  const fg = decodeRuns<unknown>((cells.fg ?? []) as Array<Run<unknown>>, size, COLOR_INHERIT);
  const bg = decodeRuns<unknown>((cells.bg ?? []) as Array<Run<unknown>>, size, COLOR_INHERIT);
  // Absent before version 4, when every cell was plain.
  const style = decodeRuns((cells.style ?? []) as Array<Run<number>>, size, STYLE_NONE);

  for (let i = 0; i < size; i++) {
    grid.chars[i] = typeof chars[i] === "string" ? chars[i]! : "";
    grid.fg[i] = decodeColor(fg[i]);
    grid.bg[i] = decodeColor(bg[i]);
    const bits = style[i]!;
    grid.style[i] =
      grid.chars[i] !== EMPTY && Number.isInteger(bits) ? bits & STYLE_MASK : STYLE_NONE;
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

function deserializeTextBlock(raw: unknown): TextBlock {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return { text: asString(obj.text, createTextBlock().text) };
}

/** Read the default colours; one that is not a colour takes the theme's. */
function deserializeDefaultColors(raw: unknown, theme: DefaultColors): DefaultColors {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const concrete = (value: unknown, fallback: ColorRef): ColorRef => {
    const color = decodeColor(value);
    return isConcreteColor(color) ? color : fallback;
  };
  return {
    fg: concrete(obj.fg, theme.fg),
    bg: concrete(obj.bg, theme.bg),
  };
}

/** The swatches: extended colours only, each once, as many as the panel holds. */
function deserializeSwatches(raw: unknown): ColorRef[] {
  const colors: ColorRef[] = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const color = decodeColor(entry);
    if (!isExtendedColor(color) || colors.includes(color)) continue;
    colors.push(color);
  }
  return colors.slice(0, MAX_SWATCHES);
}

/** The border is centred, so the margin is one value per axis. */
function deserializeInset(raw: unknown, fallback: Inset): Inset {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const clamp = (v: unknown, d: number) => Math.max(0, Math.min(MAX_DIMENSION, asInt(v, d)));
  return { x: clamp(obj.x, fallback.x), y: clamp(obj.y, fallback.y) };
}

/** A font as stored, clamped to what the editor allows. Also how Settings reads one back. */
export function deserializeFont(raw: unknown): FontSpec {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return clampFont({
    family: asString(obj.family, DEFAULT_FONT.family),
    size: asNumber(obj.size, DEFAULT_FONT.size),
    letterSpacing: asNumber(obj.letterSpacing, DEFAULT_FONT.letterSpacing),
    lineHeight: asNumber(obj.lineHeight, DEFAULT_FONT.lineHeight),
    // Absent before version 7, when ambiguous characters were always narrow.
    ambiguousWidth: obj.ambiguousWidth === 2 ? 2 : 1,
  });
}

/** A frame as stored, with anything missing taken from `fallback`. Also how Settings reads one back. */
export function deserializeFrame(raw: unknown, fallback: FrameSpec): FrameSpec {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    enabled: asBool(obj.enabled, fallback.enabled),
    masked: asBool(obj.masked, fallback.masked),
    // Called styleId before version 9, when the frame was the border.
    border: asString(obj.border ?? obj.styleId, fallback.border),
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

/**
 * The picture being traced from, whole.
 *
 * On the desktop the picture goes in by the name the app keeps it under;
 * in the browser, as the data URL it was loaded as. Its place is in
 * fractional cells, rounded like a guide's points.
 */
function serializeReference(ref: ReferenceImage): Record<string, unknown> {
  return {
    src: ref.src,
    naturalWidth: ref.naturalWidth,
    naturalHeight: ref.naturalHeight,
    x: round(ref.x),
    y: round(ref.y),
    width: round(ref.width),
    height: round(ref.height),
    opacity: round(ref.opacity),
  };
}

export function serializePlate(plate: Plate): string {
  const activeIndex = plate.layers.findIndex((l) => l.id === plate.activeLayerId);
  const document = {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    width: plate.width,
    height: plate.height,
    themeId: plate.themeId,
    palette: [...plate.palette],
    swatches: plate.swatches.map(encodeColor),
    font: { ...plate.font },
    defaultColors: {
      fg: encodeColor(plate.defaultColors.fg),
      bg: encodeColor(plate.defaultColors.bg),
    },
    backgroundVisible: plate.backgroundVisible,
    frame: { ...plate.frame, inset: { ...plate.frame.inset } },
    title: serializeTextBlock(plate.title),
    caption: serializeTextBlock(plate.caption),
    // Layer ids are reassigned on load, so the active layer travels as an index.
    activeLayer: Math.max(0, activeIndex),
    layers: plate.layers.map(serializeLayer),
    splines: plate.splines.map(serializeSpline),
    reference: plate.reference ? serializeReference(plate.reference) : null,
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
    throw new PlateFormatError("Not a 『\u2009🎨\u2009Ascii Plates\u2009』 file");
  }
  const version = asInt(doc.version, 0);
  if (version > FORMAT_VERSION) {
    throw new PlateVersionError(`File is version ${version}, which this build does not understand`);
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
    defaultColors: deserializeDefaultColors(doc.defaultColors, getTheme(themeId).defaultColors),
    backgroundVisible: asBool(doc.backgroundVisible, true),
    // Called border before version 9.
    frame: deserializeFrame(doc.frame ?? doc.border, defaults.frame),
    title: deserializeTextBlock(doc.title),
    caption: deserializeTextBlock(doc.caption),
    font: deserializeFont(doc.font),
    themeId,
    // Absent before version 6, when a plate took its colours from the theme.
    palette: readPalette(doc.palette) ?? [...getTheme(themeId).palette],
    // Called recentColors for a while before it was a set kept on purpose.
    swatches: deserializeSwatches(doc.swatches ?? doc.recentColors),
    splines: (Array.isArray(doc.splines) ? doc.splines : [])
      .map(deserializeSpline)
      .filter((s): s is Spline => s !== null),
    // Absent before version 5, when there was no reference image.
    reference: readReference(doc.reference),
  };
}
