/**
 * The character catalogue behind the picker.
 *
 * Data is generated from the Unicode Character Database by
 * scripts/generate-characters.ts and loaded on demand, since it is large
 * enough that it should not sit in the initial bundle.
 */

import { graphemeWidth } from "@/core/unicode";

export interface CharCategory {
  id: string;
  name: string;
  /** The heading it sits under in the picker's list. */
  group: string;
  /**
   * The Unicode blocks (or emoji groups) it is made of, in order. An entry
   * points into this by index; a category of one block has one section.
   */
  sections: string[];
}

export interface CharEntry {
  char: string;
  name: string;
  categoryId: string;
  /** Index into the category's sections. */
  section: number;
  /** Column width, 1 or 2. */
  width: 1 | 2;
  /** The same emoji in each skin tone, lightest first, when it takes one. */
  tones?: readonly string[];
}

type RawEntry =
  | [string, string, string, number, string]
  | [string, string, string, number, string, string[]];

interface RawData {
  unicodeVersion: string;
  categories: CharCategory[];
  /** [char, name, categoryId, section, keywords, tones?] */
  entries: RawEntry[];
}

export interface CharacterCatalog {
  unicodeVersion: string;
  categories: CharCategory[];
  entries: CharEntry[];
  /** Lowercased "name keywords" per entry, aligned with `entries`. */
  haystack: string[];
}

let pending: Promise<CharacterCatalog> | null = null;

/** Load the catalogue, reusing the in-flight or completed load. */
export function loadCatalog(): Promise<CharacterCatalog> {
  pending ??= import("@/data/characters.json").then((module) =>
    build(module.default as unknown as RawData),
  );
  return pending;
}

function build(raw: RawData): CharacterCatalog {
  const entries: CharEntry[] = [];
  const haystack: string[] = [];

  for (const [char, name, categoryId, section, keywords, tones] of raw.entries) {
    const entry: CharEntry = { char, name, categoryId, section, width: graphemeWidth(char) };
    if (tones) entry.tones = tones;
    entries.push(entry);
    haystack.push(keywords ? `${name} ${keywords}`.toLowerCase() : name.toLowerCase());
  }
  return { unicodeVersion: raw.unicodeVersion, categories: raw.categories, entries, haystack };
}

/** The skin tones an emoji can take, lightest first, by their Unicode names. */
export const SKIN_TONES = ["Light", "Medium-light", "Medium", "Medium-dark", "Dark"] as const;

/**
 * A skin tone by its index into SKIN_TONES, or null for the default --
 * the yellow an emoji has when nothing says otherwise.
 */
export type SkinTone = number | null;

/**
 * An entry as the picker shows it, in the chosen skin tone.
 *
 * Only an emoji that takes a tone changes; everything else comes back as
 * it is. The name gains the tone the way Unicode names its own variants,
 * so the toned emoji reads as what it is.
 */
export function withSkinTone(entry: CharEntry, tone: SkinTone): CharEntry {
  if (tone === null || !entry.tones) return entry;
  const char = entry.tones[tone];
  if (char === undefined) return entry;
  return {
    ...entry,
    char,
    name: `${entry.name}: ${SKIN_TONES[tone]!.toLowerCase()} skin tone`,
    width: graphemeWidth(char),
  };
}

/**
 * What each character in the catalogue is called, toned emoji included.
 *
 * The lists that are not drawn from the catalogue -- Recent, and the
 * plate's own characters -- and the status bar's readout still want the
 * real names, and a code point repeated where a name should be is no use
 * to anyone. Built once per catalogue.
 */
export function characterNames(catalog: CharacterCatalog): Map<string, string> {
  let names = nameIndexes.get(catalog);
  if (names) return names;
  names = new Map<string, string>();
  for (const entry of catalog.entries) {
    if (!names.has(entry.char)) names.set(entry.char, entry.name);
    entry.tones?.forEach((_, tone) => {
      const toned = withSkinTone(entry, tone);
      names!.set(toned.char, toned.name);
    });
  }
  nameIndexes.set(catalog, names);
  return names;
}

const nameIndexes = new WeakMap<CharacterCatalog, Map<string, string>>();

/**
 * A character in another skin tone: the same emoji, toned as asked.
 *
 * For the brush, which holds whichever tone was showing when it was picked
 * and would otherwise go on drawing it after the picker has moved on. The
 * character may be in any tone, the default included. One that takes no
 * tone comes back as it is.
 */
export function retone(catalog: CharacterCatalog, char: string, tone: SkinTone): string {
  let toned = tonedIndexes.get(catalog);
  if (!toned) {
    toned = new Map<string, CharEntry>();
    for (const entry of catalog.entries) {
      if (!entry.tones) continue;
      toned.set(entry.char, entry);
      for (const variant of entry.tones) toned.set(variant, entry);
    }
    tonedIndexes.set(catalog, toned);
  }
  const entry = toned.get(char);
  return entry ? withSkinTone(entry, tone).char : char;
}

const tonedIndexes = new WeakMap<CharacterCatalog, Map<string, CharEntry>>();

/**
 * Where a character is filed in the picker, as the picker heads it: the
 * category, and the block too where the category is made of several, as
 * "Arrows › Supplemental Arrows-C". A toned emoji is filed under its
 * untoned self. Null for a character the catalogue does not have.
 */
export function characterPlace(catalog: CharacterCatalog, char: string): string | null {
  let places = placeIndexes.get(catalog);
  if (!places) {
    places = new Map();
    const categories = new Map(catalog.categories.map((c) => [c.id, c]));
    for (const entry of catalog.entries) {
      const category = categories.get(entry.categoryId);
      if (!category) continue;
      const block = category.sections.length > 1 ? category.sections[entry.section] : undefined;
      const place = block ? `${category.name} › ${block}` : category.name;
      if (!places.has(entry.char)) places.set(entry.char, place);
      for (const toned of entry.tones ?? []) places.set(toned, place);
    }
    placeIndexes.set(catalog, places);
  }
  return places.get(char) ?? null;
}

const placeIndexes = new WeakMap<CharacterCatalog, Map<string, string>>();

/** Recognise a query that names a code point directly. */
export function parseCodePointQuery(query: string): string | null {
  const match = /^(?:u\+|0x|\\u)?([0-9a-f]{2,6})$/i.exec(query.trim());
  if (!match) return null;
  const cp = Number.parseInt(match[1]!, 16);
  if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff) return null;
  if (cp >= 0xd800 && cp <= 0xdfff) return null; // lone surrogate
  try {
    return String.fromCodePoint(cp);
  } catch {
    return null;
  }
}

export interface SearchOptions {
  /** Restrict to one category; omit to search everything. */
  categoryId?: string | undefined;
  limit?: number;
}

export const DEFAULT_SEARCH_LIMIT = 500;

const shelfIndexes = new WeakMap<CharacterCatalog, Map<string, string>>();

/**
 * Where an entry is shelved, lowercased for searching: its category's name
 * and its section's, "emoji people & body" for a waving hand. Worked out
 * once per category and section rather than kept per entry.
 */
function shelfOf(catalog: CharacterCatalog, entry: CharEntry): string {
  let index = shelfIndexes.get(catalog);
  if (!index) {
    index = new Map();
    for (const category of catalog.categories) {
      category.sections.forEach((section, i) => {
        index!.set(`${category.id}:${i}`, `${category.name} ${section}`.toLowerCase());
      });
    }
    shelfIndexes.set(catalog, index);
  }
  return index.get(`${entry.categoryId}:${entry.section}`) ?? "";
}

/**
 * Find characters whose name or aliases contain every search term.
 *
 * Matches that start with a term rank above ones that merely contain it, so
 * searching "wave" surfaces "Wavy Dash" before "Microwave Oven".
 *
 * A term can also be met by where the character is shelved: its category
 * or its section, so "emoji" finds every emoji and "people" the People &
 * Body ones. Those come after every match on the name alone, since a
 * shelf holds hundreds and a name match is the more particular answer.
 */
export function searchCatalog(
  catalog: CharacterCatalog,
  query: string,
  options: SearchOptions = {},
): CharEntry[] {
  const limit = options.limit ?? DEFAULT_SEARCH_LIMIT;
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const { entries, haystack } = catalog;

  if (terms.length === 0) {
    const out: CharEntry[] = [];
    for (let i = 0; i < entries.length && out.length < limit; i++) {
      const entry = entries[i]!;
      if (options.categoryId && entry.categoryId !== options.categoryId) continue;
      out.push(entry);
    }
    return out;
  }

  const exact: CharEntry[] = [];
  const prefix: CharEntry[] = [];
  const contains: CharEntry[] = [];
  const shelved: CharEntry[] = [];

  // A code point query is an exact answer; surface it first.
  const direct = parseCodePointQuery(query);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    if (options.categoryId && entry.categoryId !== options.categoryId) continue;

    const text = haystack[i]!;
    let matchesAll = true;
    let startsWithAny = false;
    let byShelf = false;
    for (const term of terms) {
      const at = text.indexOf(term);
      if (at >= 0) {
        if (at === 0 || text[at - 1] === " ") startsWithAny = true;
        continue;
      }
      if (shelfOf(catalog, entry).includes(term)) {
        byShelf = true;
        continue;
      }
      matchesAll = false;
      break;
    }
    if (!matchesAll) continue;

    if (direct !== null && entry.char === direct) exact.push(entry);
    else if (byShelf) shelved.push(entry);
    else if (startsWithAny) prefix.push(entry);
    else contains.push(entry);
  }

  if (direct !== null && exact.length === 0) {
    exact.push({
      char: direct,
      name: codePointLabel(direct),
      categoryId: "",
      section: 0,
      width: graphemeWidth(direct),
    });
  }
  return [...exact, ...prefix, ...contains, ...shelved].slice(0, limit);
}

export function codePointLabel(char: string): string {
  return Array.from(char)
    .map((c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`)
    .join(" ");
}

/**
 * Order two graphemes by code point.
 *
 * The full string breaks a tie, so a base character and the same character
 * with a modifier keep a stable order relative to each other rather than
 * swapping places from one render to the next.
 */
export function compareByCodePoint(a: string, b: string): number {
  const difference = (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0);
  return difference !== 0 ? difference : a.localeCompare(b);
}

export const MAX_RECENT_CHARS = 60;

/** Move a character to the front of the recents list, de-duplicating. */
export function pushRecent(
  recents: readonly string[],
  char: string,
  limit = MAX_RECENT_CHARS,
): string[] {
  if (char === "") return [...recents];
  return [char, ...recents.filter((c) => c !== char)].slice(0, limit);
}
