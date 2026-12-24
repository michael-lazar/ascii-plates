/**
 * What a browser tab is in the middle of, kept across a reload.
 *
 * Preferences are kept for good or not at all (see persistence.ts), and
 * what is not kept was left out because it surprised a later launch: a
 * hidden reference image, a paste mode, a panel left floating. A reload
 * is not a later launch. The browser brings the same document back a
 * moment afterwards, and everything round it starting over reads as a
 * fault the other way.
 *
 * So the session preferences, the tool in hand and how it is set, and
 * where the view was are kept for as long as the tab lasts, in
 * sessionStorage, and put back only when the page reopens the tab's own
 * document (see browserCopy.ts). A new tab, and every launch, still
 * starts them over.
 *
 * Read defensively, as the preferences are: anything missing or wrong
 * falls back to how the editor stands.
 */

import { isValidColorRef } from "@/core/colors";
import { ATTR_MASK } from "@/core/grid";
import { clampNibShape, clampNibSize } from "@/core/nib";
import type { PasteMode } from "@/core/paint";
import type { ShapeStyle } from "@/core/shapes";
import { TEXT_STYLES } from "@/core/textStyles";
import { MAX_ZOOM, MIN_ZOOM } from "@/render/metrics";
import { restack } from "@/state/panels";
import { SESSION_PREFS, type SessionPref } from "@/state/persistence";
import {
  type ApplyFlags,
  type Brush,
  CANVAS_VIEWS,
  type CanvasView,
  type EditorState,
  PAINT_MODES,
  PANEL_IDS,
  type PanelLayout,
  type Point,
  type Preferences,
  SHOWN_TOOLS,
} from "@/state/types";

export const SESSION_KEY = "ascii-plates.session.v1";

/** The editor's own state that a tab keeps, beside the session preferences. */
const SESSION_STATE = [
  "tool",
  "brush",
  "shapeStyle",
  "nib",
  "paintMode",
  "apply",
  "eraseApply",
  "pickApply",
  "fillContiguous",
  "sidebarCollapsed",
  "foldedPanels",
  "pickerShelf",
  "pickerLarge",
  "textStylesDraft",
  "viewport",
  "cursor",
] as const satisfies readonly (keyof EditorState)[];

export type TabSession = Pick<EditorState, (typeof SESSION_STATE)[number]> & {
  prefs: Pick<Preferences, SessionPref>;
};

/** What the tab would keep of the editor as it stands. */
export function sessionOf(state: EditorState): TabSession {
  const session = { prefs: {} } as Record<string, unknown> & { prefs: Record<string, unknown> };
  for (const key of SESSION_STATE) session[key] = state[key];
  for (const key of SESSION_PREFS) session.prefs[key] = state.prefs[key];
  return session as unknown as TabSession;
}

/**
 * Whether two sessions are the same, part by part. The store replaces a
 * part rather than writing into it, so the parts are compared as they are.
 */
export function sameSession(a: TabSession, b: TabSession): boolean {
  return (
    SESSION_STATE.every((key) => a[key] === b[key]) &&
    SESSION_PREFS.every((key) => a.prefs[key] === b.prefs[key])
  );
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asOneOf<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return (choices as readonly unknown[]).includes(value) ? (value as T) : fallback;
}

function asPoint(value: unknown, fallback: Point): Point {
  const obj = asObject(value);
  return { x: asNumber(obj.x, fallback.x), y: asNumber(obj.y, fallback.y) };
}

function readApply(value: unknown, fallback: ApplyFlags): ApplyFlags {
  const obj = asObject(value);
  return {
    char: asBool(obj.char, fallback.char),
    fg: asBool(obj.fg, fallback.fg),
    bg: asBool(obj.bg, fallback.bg),
    attr: asBool(obj.attr, fallback.attr),
  };
}

function readBrush(value: unknown, fallback: Brush): Brush {
  const obj = asObject(value);
  const color = (raw: unknown, or: number) =>
    typeof raw === "number" && isValidColorRef(raw) ? raw : or;
  return {
    char: typeof obj.char === "string" && obj.char !== "" ? obj.char : fallback.char,
    fg: color(obj.fg, fallback.fg),
    bg: color(obj.bg, fallback.bg),
    attrs: Number.isInteger(obj.attrs) ? (obj.attrs as number) & ATTR_MASK : fallback.attrs,
  };
}

function readPanels(value: unknown, fallback: PanelLayout): PanelLayout {
  const obj = asObject(value);
  const panels = { ...fallback };
  for (const id of PANEL_IDS) {
    const raw = asObject(obj[id]);
    const was = fallback[id];
    panels[id] = {
      floating: asBool(raw.floating, was.floating),
      x: asNumber(raw.x, was.x),
      y: asNumber(raw.y, was.y),
      z: asNumber(raw.z, was.z),
      growX: Math.max(0, asNumber(raw.growX, was.growX)),
      growY: Math.max(0, asNumber(raw.growY, was.growY)),
    };
  }
  return restack(panels, null);
}

const PASTE_MODES: readonly PasteMode[] = ["transparent", "over", "under"];
const SHAPE_STYLES: readonly ShapeStyle[] = ["fill", "outline"];

/**
 * A session as it was kept, with anything missing or wrong taken from
 * `fallback`. Null when there is none to read.
 */
export function readSession(raw: string | null, fallback: TabSession): TabSession | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;
  const prefs = asObject(obj.prefs);
  const was = fallback.prefs;

  const panels = readPanels(prefs.panels, was.panels);
  const viewport = asObject(obj.viewport);
  const draft = asObject(obj.textStylesDraft);
  const nib = asObject(obj.nib);
  const lookupPosition = prefs.lookupPosition;

  return {
    tool: asOneOf(
      obj.tool,
      SHOWN_TOOLS.map((tool) => tool.id),
      fallback.tool,
    ),
    brush: readBrush(obj.brush, fallback.brush),
    shapeStyle: asOneOf(obj.shapeStyle, SHAPE_STYLES, fallback.shapeStyle),
    nib: {
      shape: typeof nib.shape === "string" ? clampNibShape(nib.shape) : fallback.nib.shape,
      size: clampNibSize(asNumber(nib.size, fallback.nib.size)),
    },
    paintMode: asOneOf(obj.paintMode, PAINT_MODES, fallback.paintMode),
    apply: readApply(obj.apply, fallback.apply),
    eraseApply: readApply(obj.eraseApply, fallback.eraseApply),
    pickApply: readApply(obj.pickApply, fallback.pickApply),
    fillContiguous: asBool(obj.fillContiguous, fallback.fillContiguous),
    sidebarCollapsed: asBool(obj.sidebarCollapsed, fallback.sidebarCollapsed),
    // A floating panel does not fold.
    foldedPanels: PANEL_IDS.filter(
      (id) =>
        Array.isArray(obj.foldedPanels) && obj.foldedPanels.includes(id) && !panels[id].floating,
    ),
    pickerShelf: typeof obj.pickerShelf === "string" ? obj.pickerShelf : null,
    pickerLarge: asBool(obj.pickerLarge, fallback.pickerLarge),
    textStylesDraft: {
      text: typeof draft.text === "string" ? draft.text : fallback.textStylesDraft.text,
      styleId: asOneOf(
        draft.styleId,
        TEXT_STYLES.map((style) => style.id),
        fallback.textStylesDraft.styleId,
      ),
    },
    viewport: {
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, asNumber(viewport.zoom, fallback.viewport.zoom))),
      offsetX: asNumber(viewport.offsetX, fallback.viewport.offsetX),
      offsetY: asNumber(viewport.offsetY, fallback.viewport.offsetY),
    },
    cursor: asPoint(obj.cursor, fallback.cursor),
    prefs: {
      showSplines: asBool(prefs.showSplines, was.showSplines),
      showRulerMarks: asBool(prefs.showRulerMarks, was.showRulerMarks),
      showReference: asBool(prefs.showReference, was.showReference),
      showPreview: asBool(prefs.showPreview, was.showPreview),
      showLookup: asBool(prefs.showLookup, was.showLookup),
      lookupPosition:
        typeof lookupPosition === "object" && lookupPosition !== null
          ? asPoint(lookupPosition, { x: 0, y: 0 })
          : null,
      canvasView: asOneOf<CanvasView>(prefs.canvasView, CANVAS_VIEWS, was.canvasView),
      previewFlipH: asBool(prefs.previewFlipH, was.previewFlipH),
      previewFlipV: asBool(prefs.previewFlipV, was.previewFlipV),
      pasteMode: asOneOf(prefs.pasteMode, PASTE_MODES, was.pasteMode),
      panels,
    },
  };
}
