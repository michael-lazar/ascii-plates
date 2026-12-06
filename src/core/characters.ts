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
  /**
   * A second filing of characters that have a block of their own, as a
   * code page in its own order. Its entries are left out of a search
   * unless the category is named or asked for, and a character is never
   * said to be filed in one.
   */
  view?: boolean;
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
    name: `${entry.name}: ${SKIN_TONES[tone]!} Skin Tone`,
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

/** The ids of the catalogue's views, built once per catalogue. */
function viewIds(catalog: CharacterCatalog): Set<string> {
  let ids = viewIndexes.get(catalog);
  if (!ids) {
    ids = new Set(catalog.categories.filter((c) => c.view).map((c) => c.id));
    viewIndexes.set(catalog, ids);
  }
  return ids;
}

const viewIndexes = new WeakMap<CharacterCatalog, Set<string>>();

/**
 * Where a character is filed in the picker, as the picker heads it: the
 * category, and the block too where the category is made of several, as
 * "Arrows › Supplemental Arrows-C". A toned emoji is filed under its
 * untoned self; a character a view lists again is filed under its block.
 * Null for a character the catalogue does not have.
 */
export function characterPlace(catalog: CharacterCatalog, char: string): string | null {
  let places = placeIndexes.get(catalog);
  if (!places) {
    places = new Map();
    const categories = new Map(catalog.categories.map((c) => [c.id, c]));
    const views = viewIds(catalog);
    for (const entry of catalog.entries) {
      const category = categories.get(entry.categoryId);
      if (!category || views.has(category.id)) continue;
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
 *
 * A view lists characters that are already found under their block, so
 * its entries are passed over unless a term named the view ("cp437") or
 * the search is of the view alone; otherwise "full block" would answer
 * three times over.
 */
export function searchCatalog(
  catalog: CharacterCatalog,
  query: string,
  options: SearchOptions = {},
): CharEntry[] {
  const limit = options.limit ?? DEFAULT_SEARCH_LIMIT;
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const { entries, haystack } = catalog;
  const views = viewIds(catalog);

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
    if (views.has(entry.categoryId) && !byShelf && options.categoryId !== entry.categoryId)
      continue;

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

/** A character as the chrome names it: see `describeCharacter`. */
export interface CharacterDescription {
  /** Its Unicode name, or its code point where it has none. */
  name: string;
  /** Its code point, unless that is the name, then what draws it, joined by a middle dot. */
  details: string;
}

/**
 * One description of a character for everywhere the chrome names one:
 * the name, then a line under it with the code point and what draws it,
 * the code point first since it is always there and the font is not.
 * `drawnBy` is the font, Built-in glyph, or "" where it is not shown or
 * not known. A character with no name is named by its code point, and
 * saying it twice is not a description.
 */
export function describeCharacter(
  char: string,
  name: string | undefined,
  drawnBy = "",
): CharacterDescription {
  const label = codePointLabel(char);
  const named = name && name !== label ? name : label;
  const details = [named === label ? "" : label, drawnBy].filter((part) => part !== "").join(" · ");
  return { name: named, details };
}

/** A description as a tooltip: the name over its details. */
export function characterTooltip(description: CharacterDescription): string {
  return [description.name, description.details].filter((part) => part !== "").join("\n");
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

/** A shelf of the catalogue, chosen whole: its characters and what it is called. */
export interface Shelf {
  /** The blocks the characters came from, as the picker heads them. */
  names: string[];
  entries: CharEntry[];
}

function words(text: string): string[] {
  return text
    .trim()
    .toLowerCase()
    .split(/[\s,&-]+/)
    .filter(Boolean);
}

/**
 * The characters of a Unicode block (or emoji group), by its name.
 *
 * A name is matched as forgivingly as it can be without guessing: the
 * block of that name, else every block whose name holds all its words.
 * Failing both, the words may be shared between the block's name and the
 * characters' own, so "Halfwidth Katakana" is the katakana of Halfwidth
 * and Fullwidth Forms. A view's sections are not blocks and are not
 * looked in; a view is asked for whole, by `categoryShelf`. Null when
 * nothing answers.
 */
export function blockShelf(catalog: CharacterCatalog, name: string): Shelf | null {
  const wanted = words(name);
  if (wanted.length === 0) return null;
  const sections: { categoryId: string; section: number; name: string }[] = [];
  const views = viewIds(catalog);
  for (const category of catalog.categories) {
    if (views.has(category.id)) continue;
    category.sections.forEach((section, i) => {
      sections.push({ categoryId: category.id, section: i, name: section });
    });
  }
  const key = (categoryId: string, section: number) => `${categoryId}:${section}`;
  const pick = (chosen: typeof sections): Shelf => {
    const keys = new Set(chosen.map((s) => key(s.categoryId, s.section)));
    return {
      names: chosen.map((s) => s.name),
      entries: catalog.entries.filter((e) => keys.has(key(e.categoryId, e.section))),
    };
  };

  const exact = sections.filter((s) => s.name.toLowerCase() === name.trim().toLowerCase());
  if (exact.length > 0) return pick(exact);
  const all = sections.filter((s) => {
    const have = words(s.name);
    return wanted.every((w) => have.some((h) => h.startsWith(w)));
  });
  if (all.length > 0) return pick(all);

  // Some words name the block, the rest the characters in it.
  const index = new Map(sections.map((s) => [key(s.categoryId, s.section), words(s.name)]));
  const named: string[] = [];
  const entries = catalog.entries.filter((entry, i) => {
    const block = index.get(key(entry.categoryId, entry.section)) ?? [];
    const own = catalog.haystack[i]!;
    let inBlock = false;
    for (const w of wanted) {
      if (block.some((h) => h.startsWith(w))) inBlock = true;
      else if (!own.includes(w)) return false;
    }
    return inBlock;
  });
  if (entries.length === 0) return null;
  for (const entry of entries) {
    const category = catalog.categories.find((c) => c.id === entry.categoryId);
    const section = category?.sections[entry.section];
    if (section && !named.includes(section)) named.push(section);
  }
  return { names: named, entries };
}

/** The characters of a picker category, by its id or its name. Null when there is none. */
export function categoryShelf(catalog: CharacterCatalog, name: string): Shelf | null {
  const wanted = name.trim().toLowerCase();
  const category =
    catalog.categories.find((c) => c.id === wanted || c.name.toLowerCase() === wanted) ??
    catalog.categories.find((c) => c.name.toLowerCase().includes(wanted));
  if (!category || wanted === "") return null;
  return {
    names: [category.name],
    entries: catalog.entries.filter((e) => e.categoryId === category.id),
  };
}

/** Every block the catalogue has, for saying what could have been meant. */
export function blockNames(catalog: CharacterCatalog): string[] {
  const views = viewIds(catalog);
  return catalog.categories.filter((c) => !views.has(c.id)).flatMap((c) => c.sections);
}
