/**
 * Preference storage.
 *
 * Preferences are read defensively: a missing, stale or corrupt entry falls
 * back to the defaults rather than preventing the editor from starting.
 */

import {
  createHotkeySet,
  defaultHotkeySets,
  type HotkeySet,
  normalizeBindings,
} from "@/core/hotkeys";
import type { PasteMode } from "@/core/paint";
import { clampFont, DEFAULT_FONT } from "@/render/metrics";
import { defaultPanelLayout, defaultPanelOrder, defaultPlacement, restack } from "@/state/panels";
import { PANEL_IDS, type PanelId, type PanelLayout, type Preferences } from "@/state/types";

const STORAGE_KEY = "ascii-plates.preferences.v1";

export function defaultPreferences(): Preferences {
  const sets = defaultHotkeySets();
  return {
    font: { ...DEFAULT_FONT },
    showGrid: false,
    showGuides: true,
    showSplines: true,
    showRulers: true,
    showReference: true,
    hotkeySets: sets,
    activeHotkeySetId: sets[0]!.id,
    recentChars: [],
    pasteMode: "transparent",
    panels: defaultPanelLayout(),
    panelOrder: defaultPanelOrder(),
  };
}

function asPasteMode(value: unknown): PasteMode {
  return value === "over" || value === "under" || value === "transparent" ? value : "transparent";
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
    font: clampFont({ ...defaults.font, ...(obj.font as object) }),
    showGrid: typeof obj.showGrid === "boolean" ? obj.showGrid : defaults.showGrid,
    showGuides: typeof obj.showGuides === "boolean" ? obj.showGuides : defaults.showGuides,
    showSplines: typeof obj.showSplines === "boolean" ? obj.showSplines : defaults.showSplines,
    showRulers: typeof obj.showRulers === "boolean" ? obj.showRulers : defaults.showRulers,
    showReference:
      typeof obj.showReference === "boolean" ? obj.showReference : defaults.showReference,
    hotkeySets,
    activeHotkeySetId: hotkeySets[Math.max(0, activeIndex)]?.id ?? hotkeySets[0]!.id,
    recentChars: Array.isArray(obj.recentChars)
      ? (obj.recentChars as unknown[]).filter((c): c is string => typeof c === "string")
      : [],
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
