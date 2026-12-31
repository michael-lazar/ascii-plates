/**
 * Preference storage.
 *
 * Preferences are read defensively: a missing, stale or corrupt entry falls
 * back to the defaults rather than preventing the editor from starting.
 */

import { SKIN_TONES } from "@/core/characters";
import { type Theme, toDefaultColor } from "@/core/colors";
import { deserializeFont, deserializeFrame } from "@/core/format";
import {
  builtInHotkeySetNamed,
  createHotkeySet,
  DEFAULT_HOTKEY_SET_ID,
  type HotkeySet,
  isBuiltInHotkeySet,
  normalizeBindings,
  sameBindings,
} from "@/core/hotkeys";
import {
  BUILT_IN_DEFAULTS,
  cloneDefaults,
  MAX_WIDTH,
  MIN_DIMENSION,
  maxHeightFor,
  type NewDocumentDefaults,
} from "@/core/plate";
import { isBuiltInTheme, readPalette, userThemeId } from "@/core/themes";
import { BACKDROPS, type Backdrop, CURSOR_STYLES, type CursorStyle } from "@/render/renderer";
import { defaultPanelLayout } from "@/state/panels";
import {
  clampPreviewHeight,
  clampPreviewWidth,
  DEFAULT_PREVIEW_WIDTH,
} from "@/state/previewWindow";
import {
  APPEARANCE_SETTINGS,
  type AppearanceSetting,
  GUIDE_DIVISIONS,
  type GuideDivisions,
  type Preferences,
} from "@/state/types";

/**
 * Preferences are kept in two parts, because a window is its own page and
 * the two parts behave differently between windows.
 *
 * The library is what you have saved: themes, hotkey sets and the keys
 * rebound in the built-in ones, and two settings that are yours rather
 * than a window's. Every window shares it, and a change in one reaches the
 * rest as it is made (see `LIBRARY_KEY` and the store's `reloadLibrary`).
 *
 * The rest is how a window is set up: which hotkey set is in use, the
 * recent characters, the view switches, the panels. Each window keeps its
 * own. A change is written down only as where the next window -- or the
 * next launch -- starts, and never reaches a window already open.
 */
export const LIBRARY_KEY = "ascii-plates.library.v1";
const WINDOW_KEY = "ascii-plates.window.v1";
/** Both parts in one, as they were kept before the split. Read when a part is missing. */
const LEGACY_KEY = "ascii-plates.preferences.v1";

/** The preferences every window shares. */
export const LIBRARY_PREFS = [
  "themes",
  "hotkeySets",
  "hotkeyEdits",
  "cursorStyle",
  "animateBlink",
  "appearance",
  "backdrop",
  "collapseSidebar",
  "penSeen",
  "newDocument",
] as const satisfies readonly (keyof Preferences)[];

type LibraryPref = (typeof LIBRARY_PREFS)[number];

/** The shared part of the preferences. */
export type Library = Pick<Preferences, LibraryPref>;

function isLibraryPref(key: string): key is LibraryPref {
  return (LIBRARY_PREFS as readonly string[]).includes(key);
}

/**
 * The preferences that last only while the app runs.
 *
 * Never saved and never read back, so every launch and every new window
 * starts them from the defaults: the panels docked in their usual order,
 * the preview and the lookup closed, the splines, the ruler marks and the
 * reference image shown, pasting transparent, and the canvas and the preview in Standard and
 * unflipped. Each is a moment in a session rather than a choice, and kept,
 * it turned up later looking like a fault -- a panel left floating over
 * the canvas, a paste landing under the art, a document whose reference
 * image seemed to have gone, a canvas gone grey. Where the preview was
 * put and its size are still kept, so it opens there again; where the
 * lookup was put is not.
 *
 * A browser tab does keep them across a reload, which is the same session
 * going on: see tabSession.ts.
 */
export const SESSION_PREFS = [
  "showSplines",
  "showRulerMarks",
  "showReference",
  "showPreview",
  "showLookup",
  "lookupPosition",
  "canvasView",
  "previewFlipH",
  "previewFlipV",
  "pasteMode",
  "panels",
] as const satisfies readonly (keyof Preferences)[];

export type SessionPref = (typeof SESSION_PREFS)[number];

function isSessionPref(key: string): boolean {
  return (SESSION_PREFS as readonly string[]).includes(key);
}

export function defaultPreferences(): Preferences {
  return {
    showGrid: false,
    showGuides: false,
    guideDivisions: 3,
    showMask: true,
    canvasView: "color",
    showSplines: true,
    showRulerMarks: true,
    // Off with no picture, which is how every session starts; opening one
    // turns it on.
    showReference: false,
    showPreview: false,
    previewPosition: null,
    previewWidth: DEFAULT_PREVIEW_WIDTH,
    previewHeight: null,
    previewSmooth: true,
    previewFlipH: false,
    previewFlipV: false,
    showLookup: false,
    lookupPosition: null,
    hotkeySets: [],
    activeHotkeySetId: DEFAULT_HOTKEY_SET_ID,
    hotkeyEdits: {},
    recentChars: [],
    skinTone: null,
    themes: [],
    pasteMode: "transparent",
    cursorStyle: "blinking-underline",
    animateBlink: true,
    appearance: "system",
    backdrop: "paper",
    collapseSidebar: false,
    penSeen: false,
    panels: defaultPanelLayout(),
    newDocument: cloneDefaults(BUILT_IN_DEFAULTS),
  };
}

function asAppearance(value: unknown): AppearanceSetting {
  return (APPEARANCE_SETTINGS as readonly unknown[]).includes(value)
    ? (value as AppearanceSetting)
    : "system";
}

/**
 * Anything else is read as Adapt to color theme (`paper`), the default:
 * `canvas`, its old name, and `appearance`, the Match appearance that was
 * dropped.
 */
function asBackdrop(value: unknown): Backdrop {
  return (BACKDROPS as readonly unknown[]).includes(value) ? (value as Backdrop) : "paper";
}

function asCursorStyle(value: unknown): CursorStyle {
  return (CURSOR_STYLES as readonly unknown[]).includes(value)
    ? (value as CursorStyle)
    : "blinking-underline";
}

function asSkinTone(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < SKIN_TONES.length
    ? value
    : null;
}

function asPreviewWidth(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? clampPreviewWidth(value)
    : DEFAULT_PREVIEW_WIDTH;
}

/** Null, the plate's shape, unless a height was stored. */
function asPreviewHeight(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? clampPreviewHeight(value) : null;
}

/**
 * Where the preview was left, or null. Kept on screen when it is drawn,
 * so any finite point will do. One kept from before it floated, as a
 * corner of the canvas, has none, and opens in the canvas's bottom right.
 */
function asPreviewPosition(value: unknown): { x: number; y: number } | null {
  if (typeof value !== "object" || value === null) return null;
  const { x, y } = value as Record<string, unknown>;
  return typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)
    ? { x: Math.round(x), y: Math.round(y) }
    : null;
}

/**
 * The saved themes, each read on its own.
 *
 * One that is not a name, sixteen colours and two default colours is dropped
 * rather than repaired: a theme with a guessed colour in it is worse than
 * a theme that is gone. The id is rebuilt from the name, so two entries
 * cannot share one and none can pass for a built-in theme.
 */
function readThemes(value: unknown): Theme[] {
  const themes = new Map<string, Theme>();
  for (const raw of Array.isArray(value) ? value : []) {
    if (typeof raw !== "object" || raw === null) continue;
    const obj = raw as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const palette = readPalette(obj.palette);
    const defaultColors = (obj.defaultColors ?? {}) as Record<string, unknown>;
    if (name === "" || palette === null) continue;
    // A slot, as themes saved before default colours stood apart from the
    // palette have it, is read as the colour it holds.
    const own = (value: unknown) =>
      typeof value === "number" ? toDefaultColor(value, palette) : null;
    const fg = own(defaultColors.fg);
    const bg = own(defaultColors.bg);
    if (fg === null || bg === null) continue;
    const id = userThemeId(name);
    if (isBuiltInTheme(id)) continue;
    themes.set(id, { id, name, palette, defaultColors: { fg, bg } });
  }
  return [...themes.values()];
}

/** A whole number of cells, kept in range, or the fallback for anything else. */
function asDimension(value: unknown, fallback: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(MIN_DIMENSION, Math.min(max, Math.round(value)))
    : fallback;
}

/**
 * The defaults for a new document, read the way a .plate file is.
 *
 * The theme is kept by id even when it names nothing: a saved theme may
 * be in the library a moment later, and one that has gone falls back
 * where a plate is made, not here.
 */
function readNewDocument(value: unknown): NewDocumentDefaults {
  if (typeof value !== "object" || value === null) return cloneDefaults(BUILT_IN_DEFAULTS);
  const obj = value as Record<string, unknown>;
  const width = asDimension(obj.width, BUILT_IN_DEFAULTS.width, MAX_WIDTH);
  return {
    width,
    height: asDimension(obj.height, BUILT_IN_DEFAULTS.height, maxHeightFor(width)),
    font: deserializeFont(obj.font),
    themeId: typeof obj.themeId === "string" ? obj.themeId : BUILT_IN_DEFAULTS.themeId,
    frame: deserializeFrame(obj.frame, BUILT_IN_DEFAULTS.frame),
  };
}

interface StoredHotkeys {
  hotkeySets: HotkeySet[];
  hotkeyEdits: Record<string, string[]>;
  activeHotkeySetId: string;
}

/** A binding list as stored, or null for anything that is not one. */
function readBindings(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return normalizeBindings(value.filter((entry): entry is string => typeof entry === "string"));
}

/**
 * The saved sets, the edits to built-in ones, and which is active.
 *
 * A saved set keeps its stored id, so a window's choice of set still
 * names it after another window has saved the list. One with no id, an
 * id another set already has or a built-in set's id is issued a new one,
 * and the active set is followed to it. A saved set
 * named for a built-in one is from before the starter sets were built in,
 * when they were stored like any other: it becomes that set's edits if
 * its keys were changed, and nothing if they were not.
 */
function readHotkeys(obj: Record<string, unknown>): StoredHotkeys {
  const hotkeySets: HotkeySet[] = [];
  const hotkeyEdits: Record<string, string[]> = {};
  const idFor = new Map<string, string>();
  const taken = new Set<string>();

  if (typeof obj.hotkeyEdits === "object" && obj.hotkeyEdits !== null) {
    for (const [id, value] of Object.entries(obj.hotkeyEdits)) {
      const bindings = readBindings(value);
      if (bindings && isBuiltInHotkeySet(id)) hotkeyEdits[id] = bindings;
    }
  }

  for (const raw of Array.isArray(obj.hotkeySets) ? obj.hotkeySets : []) {
    if (typeof raw !== "object" || raw === null) continue;
    const entry = raw as Record<string, unknown>;
    const name = typeof entry.name === "string" ? entry.name : "Set";
    const bindings = readBindings(entry.bindings) ?? normalizeBindings([]);
    const builtIn = builtInHotkeySetNamed(name);
    let id: string;
    if (builtIn) {
      if (!sameBindings(builtIn.bindings, bindings)) hotkeyEdits[builtIn.id] ??= bindings;
      id = builtIn.id;
    } else {
      const set = createHotkeySet(name, bindings);
      const stored = typeof entry.id === "string" ? entry.id : "";
      if (stored.startsWith("set-") && !isBuiltInHotkeySet(stored) && !taken.has(stored)) {
        set.id = stored;
      }
      taken.add(set.id);
      hotkeySets.push(set);
      id = set.id;
    }
    if (typeof entry.id === "string") idFor.set(entry.id, id);
  }

  const stored = typeof obj.activeHotkeySetId === "string" ? obj.activeHotkeySetId : "";
  const activeHotkeySetId = isBuiltInHotkeySet(stored)
    ? stored
    : (idFor.get(stored) ?? DEFAULT_HOTKEY_SET_ID);
  return { hotkeySets, hotkeyEdits, activeHotkeySetId };
}

/** One stored part as an object, or null when it is missing or unreadable. */
function readPart(storage: Storage, key: string): Record<string, unknown> | null {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function loadPreferences(storage: Storage | null): Preferences {
  const defaults = defaultPreferences();
  if (!storage) return defaults;

  const legacy = readPart(storage, LEGACY_KEY);
  const library = readPart(storage, LIBRARY_KEY) ?? legacy;
  const own = readPart(storage, WINDOW_KEY) ?? legacy;
  if (!library && !own) return defaults;

  // The two parts name different keys, so one object can be read as before.
  const shared: Record<string, unknown> = {};
  for (const key of LIBRARY_PREFS) shared[key] = library?.[key];
  // Read once, for penSeen, which took its place.
  shared.penOnly = library?.penOnly;
  const obj: Record<string, unknown> = { ...own, ...shared };

  const hotkeys = readHotkeys(obj);

  return {
    ...defaults,
    showGrid: typeof obj.showGrid === "boolean" ? obj.showGrid : defaults.showGrid,
    showGuides: typeof obj.showGuides === "boolean" ? obj.showGuides : defaults.showGuides,
    guideDivisions: (GUIDE_DIVISIONS as readonly unknown[]).includes(obj.guideDivisions)
      ? (obj.guideDivisions as GuideDivisions)
      : defaults.guideDivisions,
    showMask: typeof obj.showMask === "boolean" ? obj.showMask : defaults.showMask,
    previewPosition: asPreviewPosition(obj.previewPosition),
    previewWidth: asPreviewWidth(obj.previewWidth),
    previewHeight: asPreviewHeight(obj.previewHeight),
    previewSmooth:
      typeof obj.previewSmooth === "boolean" ? obj.previewSmooth : defaults.previewSmooth,
    ...hotkeys,
    recentChars: Array.isArray(obj.recentChars)
      ? (obj.recentChars as unknown[]).filter((c): c is string => typeof c === "string")
      : [],
    skinTone: asSkinTone(obj.skinTone),
    themes: readThemes(obj.themes),
    cursorStyle: asCursorStyle(obj.cursorStyle),
    animateBlink: typeof obj.animateBlink === "boolean" ? obj.animateBlink : defaults.animateBlink,
    appearance: asAppearance(obj.appearance),
    backdrop: asBackdrop(obj.backdrop),
    collapseSidebar:
      typeof obj.collapseSidebar === "boolean" ? obj.collapseSidebar : defaults.collapseSidebar,
    // Was penOnly, a setting: on once a pen had touched the canvas.
    penSeen: typeof obj.penSeen === "boolean" ? obj.penSeen : obj.penOnly === true,
    newDocument: readNewDocument(obj.newDocument),
  };
}

/** The shared part, as it stands in storage now. Null when there is none. */
export function loadLibrary(storage: Storage | null): Library | null {
  if (!storage || readPart(storage, LIBRARY_KEY) === null) return null;
  const prefs = loadPreferences(storage);
  const library = {} as Record<LibraryPref, unknown>;
  for (const key of LIBRARY_PREFS) library[key] = prefs[key];
  return library as Library;
}

/**
 * Save the part or parts a change touched.
 *
 * Only those: a window writing its view switches must not write its copy
 * of the library over one another window has just saved, and a window
 * saving a theme must not write its view switches as where the next
 * window starts.
 */
export function savePreferences(
  prefs: Preferences,
  storage: Storage | null,
  changed: readonly (keyof Preferences)[] = Object.keys(prefs) as (keyof Preferences)[],
): void {
  if (!storage) return;
  const write = (key: string, part: Partial<Preferences>) => {
    try {
      storage.setItem(key, JSON.stringify(part));
    } catch {
      // A full or disabled store is not worth interrupting the user over.
    }
  };
  const library: Partial<Preferences> = {};
  const own: Partial<Preferences> = {};
  for (const [key, value] of Object.entries(prefs)) {
    if (isSessionPref(key)) continue;
    Object.assign(isLibraryPref(key) ? library : own, { [key]: value });
  }
  if (changed.some((key) => isLibraryPref(key))) write(LIBRARY_KEY, library);
  if (changed.some((key) => !isLibraryPref(key) && !isSessionPref(key))) write(WINDOW_KEY, own);
}
