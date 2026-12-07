/**
 * How the character picker files a font's characters, shared by the
 * Characters panel and the Font Browser so the two list them alike.
 */

import { type CharacterCatalog, type CharEntry, codePointLabel } from "@/core/characters";
import { type Coverage, covers } from "@/render/coverage";

/**
 * What is never listed from a font on its own: spaces, controls, format
 * characters such as the soft hyphen, combining marks, and surrogates.
 */
const UNSHOWABLE = /^[\p{Z}\p{Cc}\p{Cf}\p{M}\p{Cs}]$/u;

/** A character the catalogue may not hold, under its name where it has one. */
export function looseEntry(
  char: string,
  names: Map<string, string>,
  categoryId: string,
): CharEntry {
  return {
    char,
    name: names.get(char) ?? codePointLabel(char),
    categoryId,
    section: 0,
    width: 1,
  };
}

/**
 * Every character the font has, as the picker files them: each under its
 * block, or under a view such as CP437 where that is its only filing. The
 * ones no category holds -- a retro font's Private Use glyphs, a script
 * the catalogue leaves out -- come back apart, by code point, filed
 * under `categoryId`.
 */
export function charactersInFont(
  catalog: CharacterCatalog,
  coverage: Coverage,
  names: Map<string, string>,
  categoryId: string,
): { filed: CharEntry[]; unfiled: CharEntry[] } {
  const views = new Set(catalog.categories.filter((c) => c.view).map((c) => c.id));
  const listed = new Set<string>();
  const filed: CharEntry[] = [];
  const take = (inView: boolean) => {
    for (const entry of catalog.entries) {
      if (views.has(entry.categoryId) !== inView || listed.has(entry.char)) continue;
      if (!covers(coverage, entry.char)) continue;
      listed.add(entry.char);
      filed.push(entry);
    }
  };
  take(false);
  take(true);
  const known = new Set(catalog.entries.map((entry) => entry.char));
  const unfiled: CharEntry[] = [];
  for (const cp of coverage.codePoints()) {
    const char = String.fromCodePoint(cp);
    if (known.has(char) || UNSHOWABLE.test(char)) continue;
    unfiled.push(looseEntry(char, names, categoryId));
  }
  return { filed, unfiled };
}

/** The catalogue's categories under their groups, in the order they come. */
export function groupCategories(
  catalog: CharacterCatalog | null,
): Array<[string, CharacterCatalog["categories"]]> {
  const groups = new Map<string, CharacterCatalog["categories"]>();
  for (const category of catalog?.categories ?? []) {
    const list = groups.get(category.group) ?? [];
    list.push(category);
    groups.set(category.group, list);
  }
  return [...groups];
}
