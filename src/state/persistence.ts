/**
 * Preference storage.
 *
 * Preferences are read defensively: a missing, stale or corrupt entry falls
 * back to the defaults rather than preventing the editor from starting.
 */

import { SKIN_TONES } from "@/core/characters";
import { isConcreteColor, type Theme } from "@/core/colors";
import {
  createHotkeySet,
  defaultHotkeySets,
  type HotkeySet,
  normalizeBindings,
} from "@/core/hotkeys";
import type { PasteMode } from "@/core/paint";
import { isBuiltInTheme, readPalette, userThemeId } from "@/core/themes";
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

const STORAGE_KEY = "ascii-plates.preferences.v1";

export function defaultPreferences(): Preferences {
  const sets = defaultHotkeySets();
  return {
    showGrid: false,
    showGuides: false,
    showSplines: true,
    showRulers: true,
    showReference: true,
    showPreview: false,
    previewCorner: "bottom-right",
    previewWidth: DEFAULT_PREVIEW_WIDTH,
    previewSmooth: true,
    hotkeySets: sets,
    activeHotkeySetId: sets[0]!.id,
    recentChars: [],
    skinTone: null,
    themes: [],
    pasteMode: "transparent",
    panels: defaultPanelLayout(),
    panelOrder: defaultPanelOrder(),
  };
}

function asPasteMode(value: unknown): PasteMode {
  return value === "over" || value === "under" || value === "transparent" ? value : "transparent";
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

function readHotkeySets(value: unknown): HotkeySet[] {
  if (!Array.isArray(value) || value.length === 0) return defaultHotkeySets();
  const sets: HotkeySet[] = [];
  for (const raw of value) {
    if (typeof raw !== "object" || raw === null) continue;
    const obj = raw as Record<string, unknown>;
    const bindings = Array.isArray(obj.bindings) ? (obj.bindings as string[]) : [];
    // Ids are reissued so a stale file can never collide with a new set.
    sets.push(
      createHotkeySet(typeof obj.name === "string" ? obj.name : "Set", normalizeBindings(bindings)),
    );
  }
  return sets.length > 0 ? sets : defaultHotkeySets();
}

export function loadPreferences(storage: Storage | null): Preferences {
  const defaults = defaultPreferences();
  if (!storage) return defaults;

  let parsed: unknown;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return defaults;
    parsed = JSON.parse(raw);
  } catch {
    return defaults;
  }
  if (typeof parsed !== "object" || parsed === null) return defaults;
  const obj = parsed as Record<string, unknown>;

  const hotkeySets = readHotkeySets(obj.hotkeySets);
  const storedActive = obj.activeHotkeySetId;
  // Ids were reissued, so match the stored selection by position instead.
  const activeIndex =
    typeof storedActive === "string" && Array.isArray(obj.hotkeySets)
      ? (obj.hotkeySets as Array<Record<string, unknown>>).findIndex((s) => s?.id === storedActive)
      : -1;

  return {
    showGrid: typeof obj.showGrid === "boolean" ? obj.showGrid : defaults.showGrid,
    showGuides: typeof obj.showGuides === "boolean" ? obj.showGuides : defaults.showGuides,
    showSplines: typeof obj.showSplines === "boolean" ? obj.showSplines : defaults.showSplines,
    showRulers: typeof obj.showRulers === "boolean" ? obj.showRulers : defaults.showRulers,
    showReference:
      typeof obj.showReference === "boolean" ? obj.showReference : defaults.showReference,
    showPreview: typeof obj.showPreview === "boolean" ? obj.showPreview : defaults.showPreview,
    previewCorner: asPreviewCorner(obj.previewCorner),
    previewWidth: asPreviewWidth(obj.previewWidth),
    previewSmooth:
      typeof obj.previewSmooth === "boolean" ? obj.previewSmooth : defaults.previewSmooth,
    hotkeySets,
    activeHotkeySetId: hotkeySets[Math.max(0, activeIndex)]?.id ?? hotkeySets[0]!.id,
    recentChars: Array.isArray(obj.recentChars)
      ? (obj.recentChars as unknown[]).filter((c): c is string => typeof c === "string")
      : [],
    skinTone: asSkinTone(obj.skinTone),
    themes: readThemes(obj.themes),
    pasteMode: asPasteMode(obj.pasteMode),
    panels: readPanels(obj.panels),
    panelOrder: readPanelOrder(obj.panelOrder),
  };
}

export function savePreferences(prefs: Preferences, storage: Storage | null): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // A full or disabled store is not worth interrupting the user over.
  }
}
