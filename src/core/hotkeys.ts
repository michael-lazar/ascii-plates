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

let nextSetSeq = 1;

export function newHotkeySetId(): string {
  return `set-${nextSetSeq++}`;
}

/** Reset the id counter. Test-only, so ids are deterministic per case. */
export function resetHotkeySetIds(): void {
  nextSetSeq = 1;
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
 * Starter sets.
 *
 * These are a scaffold to replace, not a house style: a few obvious
 * groupings so the keys do something useful before any are bound by hand.
 */
export function defaultHotkeySets(): HotkeySet[] {
  return [
    createHotkeySet("Box Drawing", ["─", "│", "┌", "┐", "└", "┘", "├", "┤", "┬", "┴", "┼", "╌"]),
    createHotkeySet("Blocks", ["█", "▀", "▄", "▌", "▐", "░", "▒", "▓", "▖", "▗", "▘", "▝"]),
    createHotkeySet("Shapes", ["●", "○", "◆", "◇", "■", "□", "▲", "△", "▼", "▽", "★", "☆"]),
    createHotkeySet("Scene", ["🌊", "⛰", "🌲", "🏛", "⚓", "🔥", "☁", "☀", "🌙", "⭐", "🕊", "🏺"]),
  ];
}
