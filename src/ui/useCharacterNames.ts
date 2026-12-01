/**
 * The Unicode names of characters, once the catalogue has arrived.
 *
 * The catalogue is the one the Characters panel loads, fetched once and
 * kept, so asking for it here costs nothing past the first time. Until it
 * is in, and should it fail, there are no names, and a caller shows the
 * code point alone.
 */

import { useEffect, useState } from "react";
import { type CharacterCatalog, characterNames, loadCatalog } from "@/core/characters";

/** The catalogue itself, or null until it is in or should it fail. */
export function useCharacterCatalog(): CharacterCatalog | null {
  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadCatalog().then(
      (loaded) => {
        if (!cancelled) setCatalog(loaded);
      },
      () => {
        // No names to give; the code point stands in.
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return catalog;
}

export function useCharacterNames(): ReadonlyMap<string, string> | null {
  const catalog = useCharacterCatalog();
  return catalog ? characterNames(catalog) : null;
}
