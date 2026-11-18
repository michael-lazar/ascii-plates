/**
 * Function-key hotkey sets.
 *
 * Each set binds F1-F12 to a character or a short sequence, and sets can be
 * switched so a different cast of characters is under the keys for each
 * scene. Bindings hold whole strings, not single graphemes, so a run like
 * a shoreline can go down in one key press.
 */

import { toGraphemes } from "@/core/unicode";

export const HOTKEY_COUNT = 12;

/** The keys a binding can sit on, in display order. */
export const HOTKEY_KEYS: readonly string[] = Array.from(
  { length: HOTKEY_COUNT },
  (_, i) => `F${i + 1}`,
);

export interface HotkeySet {
  id: string;
  name: string;
  /** One entry per function key; "" means unbound. */
  bindings: string[];
}

/**
 * A new set's id, unique across every window.
 *
 * Saved sets are shared between windows, and each window is its own
 * process, so a counter would hand two windows the same id for two
 * different sets. The id is kept when the set is read back, so a window's
 * choice of set still names it after another window has saved the list.
 */
export function newHotkeySetId(): string {
  return `set-${crypto.randomUUID()}`;
}

export function createHotkeySet(name: string, bindings: readonly string[] = []): HotkeySet {
  return { id: newHotkeySetId(), name, bindings: normalizeBindings(bindings) };
}

/** Pad or trim a binding list to exactly HOTKEY_COUNT entries. */
export function normalizeBindings(bindings: readonly string[]): string[] {
  const out = new Array<string>(HOTKEY_COUNT).fill("");
  for (let i = 0; i < HOTKEY_COUNT; i++) {
    const value = bindings[i];
    if (typeof value === "string") out[i] = value;
  }
  return out;
}

/** The index a key name maps to, or -1 when it is not a hotkey. */
export function hotkeyIndex(key: string): number {
  const match = /^F(\d{1,2})$/.exec(key);
  if (!match) return -1;
  const n = Number(match[1]);
  return n >= 1 && n <= HOTKEY_COUNT ? n - 1 : -1;
}

export function getBinding(set: HotkeySet | undefined, index: number): string {
  if (!set || index < 0 || index >= HOTKEY_COUNT) return "";
  return set.bindings[index] ?? "";
}

export function setBinding(set: HotkeySet, index: number, value: string): HotkeySet {
  if (index < 0 || index >= HOTKEY_COUNT) return set;
  const bindings = set.bindings.slice();
  bindings[index] = value;
  return { ...set, bindings };
}

/** Graphemes a binding types, in order. */
export function bindingGraphemes(binding: string): string[] {
  return binding === "" ? [] : toGraphemes(binding);
}

/** A compact label for a binding, trimmed so the key cap stays readable. */
export function bindingLabel(binding: string, maxGraphemes = 3): string {
  const graphemes = bindingGraphemes(binding);
  if (graphemes.length <= maxGraphemes) return binding;
  return `${graphemes.slice(0, maxGraphemes).join("")}…`;
}

/**
 * The built-in sets, as the themes are built in: always there, never
 * stored, with fixed ids so a choice of one survives a restart.
 *
 * F11 holds the character each set can best spare, since the system
 * often has that key first: Show Desktop on a Mac, Full Screen on
 * Windows and Linux. It can still be clicked on the bar.
 *
 * They can be rebound all the same. What is stored then is only the
 * edited bindings, by the set's id (see `HotkeyEdits`), and the set reads
 * as modified until it is put back.
 */
export const HOTKEY_SETS: readonly HotkeySet[] = [
  {
    id: "box-drawing",
    name: "Box Drawing",
    bindings: ["─", "│", "┌", "┐", "└", "┘", "├", "┤", "┬", "┴", "╌", "┼"],
  },
  {
    id: "blocks",
    name: "Blocks",
    bindings: ["█", "▀", "▄", "▌", "▐", "░", "▒", "▓", "▖", "▗", "▘", "▝"],
  },
  {
    id: "shapes",
    name: "Shapes",
    bindings: ["●", "○", "◆", "◇", "■", "□", "▲", "△", "▼", "▽", "★", "☆"],
  },
  {
    id: "scene",
    name: "Scene",
    bindings: ["🌊", "⛰", "🌲", "🏛", "⚓", "🔥", "☁", "☀", "🌙", "⭐", "🕊", "🏺"],
  },
];

export const DEFAULT_HOTKEY_SET_ID = "box-drawing";

const HOTKEY_SET_BY_ID = new Map(HOTKEY_SETS.map((set) => [set.id, set]));

/** A built-in set's bindings as edited, by its id; absent when it is as shipped. */
export type HotkeyEdits = Readonly<Record<string, readonly string[]>>;

export function isBuiltInHotkeySet(id: string): boolean {
  return HOTKEY_SET_BY_ID.has(id);
}

/** The built-in set with that name, ignoring case, or undefined. */
export function builtInHotkeySetNamed(name: string): HotkeySet | undefined {
  const wanted = name.trim().toLowerCase();
  return HOTKEY_SETS.find((set) => set.name.toLowerCase() === wanted);
}

/** True when two binding lists bind every key the same. */
export function sameBindings(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/** Whether a built-in set has been rebound away from how it ships. */
export function isHotkeySetModified(id: string, edits: HotkeyEdits): boolean {
  const builtIn = HOTKEY_SET_BY_ID.get(id);
  const edited = edits[id];
  return builtIn !== undefined && edited !== undefined && !sameBindings(builtIn.bindings, edited);
}

/**
 * A set as it stands, by id: a built-in one with its edits applied, or a
 * saved one. Undefined for an id that is neither.
 */
export function findHotkeySet(
  id: string,
  saved: readonly HotkeySet[],
  edits: HotkeyEdits,
): HotkeySet | undefined {
  const builtIn = HOTKEY_SET_BY_ID.get(id);
  if (builtIn) {
    const edited = edits[id];
    return edited ? { ...builtIn, bindings: normalizeBindings(edited) } : builtIn;
  }
  return saved.find((set) => set.id === id);
}
