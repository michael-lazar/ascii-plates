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
  isDirectColor,
  isExtendedColor,
  isValidColorRef,
  toDefaultColor,
} from "@/core/colors";
import { ATTR_MASK, ATTR_NONE, createGrid, EMPTY, type Grid } from "@/core/grid";
import { type Layer, newLayerId } from "@/core/layer";
import { clampInset, clampSize } from "@/core/ops";
import {
  createPlate,
  createTextBlock,
  type FrameSpec,
  MAX_HEIGHT,
  MAX_SWATCHES,
  MAX_WIDTH,
  type Plate,
  type TextBlock,
} from "@/core/plate";
import { type ReferenceImage, readReference } from "@/core/reference";
import { fitRulerMarks, readRulerMarks, serializeRulerMarks } from "@/core/rulerMarks";
import {
  clampReach,
  createSpline,
  MIN_SPLINE_POINTS,
  type Point,
  type Spline,
} from "@/core/spline";
import { getTheme, readPalette } from "@/core/themes";
import { clampFont, DEFAULT_FONT, type FontSpec } from "@/render/metrics";

export const FORMAT_NAME = "ascii-plates";
/**
 * Bumped when the shape of the file changes. Every earlier version must
 * still open: a field that is renamed is read under its old name too, and
 * one that is missing takes the value that gives the picture it had. Each
 * version has a frozen file in `fixtures/`, and the tests open them all.
 */
export const FORMAT_VERSION = 11;
export const FILE_EXTENSION = ".plate";

/** One run of identical values: [value, count]. */
type Run<T> = [T, number];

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

/** A number read as one, where rounding it would be wrong -- a font size. */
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

function deserializeGrid(raw: unknown, width: number, height: number): Grid {
  const grid = createGrid(width, height);
  const size = width * height;
  if (typeof raw !== "object" || raw === null) return grid;
  const cells = raw as Record<string, unknown>;

  const chars = decodeRuns((cells.chars ?? []) as Array<Run<string>>, size, "");
  const fg = decodeRuns<unknown>((cells.fg ?? []) as Array<Run<unknown>>, size, COLOR_INHERIT);
  const bg = decodeRuns<unknown>((cells.bg ?? []) as Array<Run<unknown>>, size, COLOR_INHERIT);
  // Absent before version 4, when every cell was plain.
  const attrs = decodeRuns((cells.attrs ?? []) as Array<Run<number>>, size, ATTR_NONE);

  for (let i = 0; i < size; i++) {
    grid.chars[i] = typeof chars[i] === "string" ? chars[i]! : "";
    grid.fg[i] = decodeColor(fg[i]);
    grid.bg[i] = decodeColor(bg[i]);
    const bits = attrs[i]!;
    grid.attrs[i] =
      grid.chars[i] !== EMPTY && Number.isInteger(bits) ? bits & ATTR_MASK : ATTR_NONE;
  }
  return grid;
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

/**
 * Read the default colours; one that is not a colour takes the theme's.
 * A slot, as files before default colours stood apart from the palette
 * wrote them, reads as the colour it held in the file's palette.
 */
function deserializeDefaultColors(
  raw: unknown,
  palette: readonly string[],
  theme: DefaultColors,
): DefaultColors {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const concrete = (value: unknown, fallback: ColorRef): ColorRef =>
    toDefaultColor(decodeColor(value), palette) ?? fallback;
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
  const clamp = (v: unknown, d: number, max: number) => Math.max(0, Math.min(max, asInt(v, d)));
  return { x: clamp(obj.x, fallback.x, MAX_WIDTH), y: clamp(obj.y, fallback.y, MAX_HEIGHT) };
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
    // Absent before version 10, when the font drew them.
    blocks: obj.blocks === "font" ? "font" : "app",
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
 * Points go out as `[x, y]` pairs rather than objects: a spline is a
 * dozen numbers, and it should read as a dozen numbers in a diff.
 */
function serializeSpline(spline: Spline): Record<string, unknown> {
  return {
    points: spline.points.map((p) => [round(p.x), round(p.y)]),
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
 * pair that is not numbers. A malformed guide is dropped rather than
 * failing the whole document -- it is a construction line, and a plate
 * without it is still the plate.
 *
 * Files from when guides could curve also carry a `tension`, and a third
 * corner flag on each point. Both are ignored: every guide is straight.
 * Older files also carry a `closed` flag, from when a path could join
 * back to its start; that is ignored too.
 */
function deserializeSpline(raw: unknown): Spline | null {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawPoints = Array.isArray(obj.points) ? obj.points : [];

  const points: Point[] = [];
  for (const entry of rawPoints) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [x, y] = entry as unknown[];
    if (typeof x !== "number" || typeof y !== "number") continue;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    points.push({ x: clampReach(x), y: clampReach(y) });
  }
  if (points.length < MIN_SPLINE_POINTS) return null;

  return createSpline(points);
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

/** How many cells go by between the pauses of a plate written in steps. */
const CELLS_PER_STEP = 16_384;

/**
 * A run of values written as the JSON for its runs, `[[value,count],...]`,
 * pausing every so many values. The same text as `JSON.stringify` makes
 * of the runs, a slice at a time.
 */
function* runsInSteps<T, U>(
  values: ArrayLike<T>,
  encode: (value: T) => U,
): Generator<void, string> {
  const parts: string[] = [];
  let runs: Array<Run<U>> = [];
  let value: U | undefined;
  let count = 0;
  const flush = () => {
    if (runs.length > 0) parts.push(JSON.stringify(runs).slice(1, -1));
    runs = [];
  };
  for (let i = 0; i < values.length; i++) {
    const next = encode(values[i]!);
    if (count > 0 && next === value) count++;
    else {
      if (count > 0) runs.push([value!, count]);
      value = next;
      count = 1;
    }
    if (i % CELLS_PER_STEP === CELLS_PER_STEP - 1) {
      flush();
      yield;
    }
  }
  if (count > 0) runs.push([value!, count]);
  flush();
  return `[${parts.join(",")}]`;
}

const same = <T>(value: T): T => value;

function* layerInSteps(layer: Layer): Generator<void, string> {
  const { grid } = layer;
  const head = JSON.stringify({
    name: layer.name,
    visible: layer.visible,
    locked: layer.locked,
    maskEnabled: layer.maskEnabled,
  });
  const mask = layer.mask ? yield* runsInSteps(layer.mask, same) : "null";
  const chars = yield* runsInSteps(grid.chars, same);
  const fg = yield* runsInSteps(grid.fg, encodeColor);
  const bg = yield* runsInSteps(grid.bg, encodeColor);
  const attrs = yield* runsInSteps(grid.attrs, same);
  const cells = `{"chars":${chars},"fg":${fg},"bg":${bg},"attrs":${attrs}}`;
  return `${head.slice(0, -1)},"mask":${mask},"cells":${cells}}`;
}

/**
 * Write a plate, a slice at a time: each `next()` does a few thousand
 * cells' worth and returns, and the last hands back the file's text.
 *
 * So a large plate can be written without holding everything else up --
 * the recovery copy is written this way, between strokes. The plate must
 * not change until it is done, or the text is of no one moment.
 *
 * The text is what `JSON.stringify` makes of the document, with the
 * layers' cells, which are nearly all of it, put in piece by piece.
 */
export function* serializePlateInSteps(plate: Plate): Generator<void, string> {
  const activeIndex = plate.layers.findIndex((l) => l.id === plate.activeLayerId);
  const head = {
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
  };
  const layers: string[] = [];
  for (const layer of plate.layers) layers.push(yield* layerInSteps(layer));
  const tail = JSON.stringify({
    splines: plate.splines.map(serializeSpline),
    rulerMarks: serializeRulerMarks(plate.rulerMarks),
    reference: plate.reference ? serializeReference(plate.reference) : null,
  });
  return `${JSON.stringify(head).slice(0, -1)},"layers":[${layers.join(",")}],${tail.slice(1)}\n`;
}

/** Write a plate in one go. */
export function serializePlate(plate: Plate): string {
  const steps = serializePlateInSteps(plate);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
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
    throw new PlateVersionError(`File is version ${version}, which this build does not understand`);
  }

  const defaults = createPlate();
  const themeId = asString(doc.themeId, defaults.themeId);
  const { width, height } = clampSize(
    asInt(doc.width, defaults.width),
    asInt(doc.height, defaults.height),
  );

  const rawLayers = Array.isArray(doc.layers) ? doc.layers : [];
  const layers = rawLayers.map((raw, i) => deserializeLayer(raw, width, height, i));
  if (layers.length === 0) layers.push(deserializeLayer({}, width, height, 0));

  const activeIndex = Math.max(0, Math.min(layers.length - 1, asInt(doc.activeLayer, 0)));
  const palette = readPalette(doc.palette) ?? [...getTheme(themeId).palette];

  const plate: Plate = {
    width,
    height,
    layers,
    activeLayerId: layers[activeIndex]!.id,
    defaultColors: deserializeDefaultColors(
      doc.defaultColors,
      palette,
      getTheme(themeId).defaultColors,
    ),
    backgroundVisible: asBool(doc.backgroundVisible, true),
    // Called border before version 9. A file that does not say whether it
    // has one is from when every plate did.
    frame: deserializeFrame(doc.frame ?? doc.border, { ...defaults.frame, enabled: true }),
    title: deserializeTextBlock(doc.title),
    caption: deserializeTextBlock(doc.caption),
    font: deserializeFont(doc.font),
    themeId,
    // Absent before version 6, when a plate took its colours from the theme.
    palette,
    // Called recentColors for a while before it was a set kept on purpose.
    swatches: deserializeSwatches(doc.swatches ?? doc.recentColors),
    splines: (Array.isArray(doc.splines) ? doc.splines : [])
      .map(deserializeSpline)
      .filter((s): s is Spline => s !== null),
    // Absent before version 11, when the rulers took no marks.
    rulerMarks: fitRulerMarks(readRulerMarks(doc.rulerMarks), width, height),
    // Absent before version 5, when there was no reference image.
    reference: readReference(doc.reference),
  };
  // A margin written by hand, or before the plate it was on was resized
  // down, would otherwise put the border off the plate or eat all of it.
  clampInset(plate);
  return plate;
}
