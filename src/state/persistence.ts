/**
 * Preference storage.
 *
 * Preferences are read defensively: a missing, stale or corrupt entry falls
 * back to the defaults rather than preventing the editor from starting.
 */

import { SKIN_TONES } from "@/core/characters";
import { isConcreteColor, type Theme } from "@/core/colors";
import {
  builtInHotkeySetNamed,
  createHotkeySet,
  DEFAULT_HOTKEY_SET_ID,
  type HotkeySet,
  isBuiltInHotkeySet,
  normalizeBindings,
  sameBindings,
} from "@/core/hotkeys";
import type { PasteMode } from "@/core/paint";
import { isBuiltInTheme, readPalette, userThemeId } from "@/core/themes";
import { CURSOR_STYLES, type CursorStyle } from "@/render/renderer";
import { defaultPanelLayout, defaultPanelOrder, defaultPlacement, restack } from "@/state/panels";
import { clampPreviewWidth, DEFAULT_PREVIEW_WIDTH } from "@/state/previewWindow";
import {
  PANEL_IDS,
  type PanelId,
  type PanelLayout,
  PREVIEW_CORNERS,
  type Preferences,
  type PreviewCorner,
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
] as const satisfies readonly (keyof Preferences)[];

type LibraryPref = (typeof LIBRARY_PREFS)[number];

/** The shared part of the preferences. */
export type Library = Pick<Preferences, LibraryPref>;

function isLibraryPref(key: string): key is LibraryPref {
  return (LIBRARY_PREFS as readonly string[]).includes(key);
}

export function defaultPreferences(): Preferences {
  return {
    showGrid: false,
    showGuides: false,
    showSplines: true,
    showReference: true,
    showPreview: false,
    previewCorner: "bottom-right",
    previewWidth: DEFAULT_PREVIEW_WIDTH,
    previewSmooth: true,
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
    panels: defaultPanelLayout(),
    panelOrder: defaultPanelOrder(),
  };
}

function asPosition(value: unknown): { x: number; y: number } | null {
  if (typeof value !== "object" || value === null) return null;
  const { x, y } = value as Record<string, unknown>;
  return typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)
    ? { x: Math.round(x), y: Math.round(y) }
    : null;
}

function asPasteMode(value: unknown): PasteMode {
  return value === "over" || value === "under" || value === "transparent" ? value : "transparent";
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

function asPreviewCorner(value: unknown): PreviewCorner {
  return (PREVIEW_CORNERS as readonly unknown[]).includes(value)
    ? (value as PreviewCorner)
    : "bottom-right";
}

function asPreviewWidth(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? clampPreviewWidth(value)
    : DEFAULT_PREVIEW_WIDTH;
}

function isPanelId(value: unknown): value is PanelId {
  return typeof value === "string" && (PANEL_IDS as readonly string[]).includes(value);
}

/**
 * A stored column order, taken as a preference rather than as a fact.
 *
 * Whatever the file names is honoured in the order it names it; anything
 * unrecognised or repeated is dropped, and any panel the file never
 * mentioned -- a new one, most likely -- goes on the end, which is the
 * only place that cannot disturb an order someone chose.
 */
function readPanelOrder(value: unknown): PanelId[] {
  const seen = new Set<PanelId>();
  const order: PanelId[] = [];
  for (const raw of Array.isArray(value) ? value : []) {
    if (!isPanelId(raw) || seen.has(raw)) continue;
    seen.add(raw);
    order.push(raw);
  }
  for (const id of PANEL_IDS) if (!seen.has(id)) order.push(id);
  return order;
}

/**
 * A stored panel layout, read one panel at a time.
 *
 * Anything missing or the wrong shape falls back to docked, so a layout
 * written by an older build -- or by a build that knew a panel this one
 * does not -- still opens with every panel somewhere.
 */
function readPanels(value: unknown): PanelLayout {
  const stored =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const panels = defaultPanelLayout();
  for (const id of PANEL_IDS) {
    const raw = stored[id];
    if (typeof raw !== "object" || raw === null) continue;
    const obj = raw as Record<string, unknown>;
    const at = (key: "x" | "y" | "z") =>
      typeof obj[key] === "number" && Number.isFinite(obj[key]) ? obj[key] : 0;
    panels[id] = {
      ...defaultPlacement(),
      floating: obj.floating === true,
      x: Math.max(0, at("x")),
      y: Math.max(0, at("y")),
      z: Math.max(0, at("z")),
    };
  }
  // Stored z values are only a ranking; renumber them into a tight ladder.
  return restack(panels, null);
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
    const { fg, bg } = defaultColors;
    if (name === "" || palette === null) continue;
    if (typeof fg !== "number" || typeof bg !== "number") continue;
    if (!isConcreteColor(fg) || !isConcreteColor(bg)) continue;
    const id = userThemeId(name);
    if (isBuiltInTheme(id)) continue;
    themes.set(id, { id, name, palette, defaultColors: { fg, bg } });
  }
  return [...themes.values()];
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
  const obj: Record<string, unknown> = { ...own, ...shared };

  const hotkeys = readHotkeys(obj);

  return {
    showGrid: typeof obj.showGrid === "boolean" ? obj.showGrid : defaults.showGrid,
    showGuides: typeof obj.showGuides === "boolean" ? obj.showGuides : defaults.showGuides,
    showSplines: typeof obj.showSplines === "boolean" ? obj.showSplines : defaults.showSplines,
    showReference:
      typeof obj.showReference === "boolean" ? obj.showReference : defaults.showReference,
    showPreview: typeof obj.showPreview === "boolean" ? obj.showPreview : defaults.showPreview,
    previewCorner: asPreviewCorner(obj.previewCorner),
    previewWidth: asPreviewWidth(obj.previewWidth),
    previewSmooth:
      typeof obj.previewSmooth === "boolean" ? obj.previewSmooth : defaults.previewSmooth,
    showLookup: typeof obj.showLookup === "boolean" ? obj.showLookup : defaults.showLookup,
    lookupPosition: asPosition(obj.lookupPosition),
    ...hotkeys,
    recentChars: Array.isArray(obj.recentChars)
      ? (obj.recentChars as unknown[]).filter((c): c is string => typeof c === "string")
      : [],
    skinTone: asSkinTone(obj.skinTone),
    themes: readThemes(obj.themes),
    pasteMode: asPasteMode(obj.pasteMode),
    cursorStyle: asCursorStyle(obj.cursorStyle),
    animateBlink: typeof obj.animateBlink === "boolean" ? obj.animateBlink : defaults.animateBlink,
    panels: readPanels(obj.panels),
    panelOrder: readPanelOrder(obj.panelOrder),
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
    Object.assign(isLibraryPref(key) ? library : own, { [key]: value });
  }
  if (changed.some((key) => isLibraryPref(key))) write(LIBRARY_KEY, library);
  if (changed.some((key) => !isLibraryPref(key))) write(WINDOW_KEY, own);
}
