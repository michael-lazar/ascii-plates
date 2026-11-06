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
import type { Preferences } from "@/state/types";

const STORAGE_KEY = "ascii-plates.preferences.v1";

export function defaultPreferences(): Preferences {
  const sets = defaultHotkeySets();
  return {
    font: { ...DEFAULT_FONT },
    showGrid: false,
    showGuides: true,
    hotkeySets: sets,
    activeHotkeySetId: sets[0]!.id,
    recentChars: [],
    pasteMode: "transparent",
  };
}

function asPasteMode(value: unknown): PasteMode {
  return value === "over" || value === "under" || value === "transparent" ? value : "transparent";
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
    hotkeySets,
    activeHotkeySetId: hotkeySets[Math.max(0, activeIndex)]?.id ?? hotkeySets[0]!.id,
    recentChars: Array.isArray(obj.recentChars)
      ? (obj.recentChars as unknown[]).filter((c): c is string => typeof c === "string")
      : [],
    pasteMode: asPasteMode(obj.pasteMode),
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
