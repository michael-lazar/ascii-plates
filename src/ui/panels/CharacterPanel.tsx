import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  type CharacterCatalog,
  type CharEntry,
  codePointLabel,
  compareByCodePoint,
  expandRange,
  loadCatalog,
  searchCatalog,
} from "@/core/characters";
import { COLOR_INHERIT, type ColorRef, resolveColor, type Theme } from "@/core/colors";
import { EMPTY, type Grid, getCell, WIDE_CONT } from "@/core/grid";
import { getTheme } from "@/core/themes";
import { createGlyphProbe } from "@/render/glyphs";
import { cssFamily } from "@/render/metrics";
import { useEditor, useStore } from "@/ui/hooks";
import { Panel } from "@/ui/panels/Panel";

const RECENT_ID = "recent";
const IN_PLATE_ID = "in-plate";
const ALL_ID = "";
const RESULT_LIMIT = 600;

/**
 * What each character in the catalogue is called.
 *
 * The groups that are not drawn from the catalogue -- Recent, and the
 * plate's own characters -- still want the real names, and a code point
 * repeated where a name should be is no use to anyone.
 */
function nameIndex(catalog: CharacterCatalog | null): Map<string, string> {
  const names = new Map<string, string>();
  for (const entry of catalog?.entries ?? []) {
    if (!names.has(entry.char)) names.set(entry.char, entry.name);
  }
  return names;
}

/**
 * Every distinct grapheme on the plate, in code point order.
 *
 * Taken from the flattened plate, so the border and the title count: they
 * are on the page, and reaching for a character already in the drawing is
 * the whole point of the group.
 */
function charactersInPlate(grid: Grid, names: Map<string, string>): CharEntry[] {
  const seen = new Set<string>();
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const char = getCell(grid, x, y).char;
      if (char === EMPTY || char === WIDE_CONT || char === " ") continue;
      seen.add(char);
    }
  }

  return [...seen].sort(compareByCodePoint).map((char) => ({
    char,
    name: names.get(char) ?? codePointLabel(char),
    categoryId: IN_PLATE_ID,
    width: 1,
  }));
}

/**
 * The colour a brush slot is actually drawn in.
 *
 * Transparent is not a colour of its own: on the canvas it lets the layer
 * below show through, and under the bottom layer is the canvas default.
 */
function brushColor(
  color: ColorRef,
  canvasDefault: ColorRef,
  theme: Theme,
  channel: "fg" | "bg",
): string {
  return resolveColor(color === COLOR_INHERIT ? canvasDefault : color, theme, channel);
}

/**
 * The tooltip for one result: its name, then its code point.
 *
 * A character the catalogue has no name for is named by its code point
 * already, and saying that twice is not a description.
 */
function describe(entry: CharEntry): string {
  const label = codePointLabel(entry.char);
  return entry.name === label ? label : `${entry.name}\n${label}`;
}

export function CharacterPanel(): React.ReactElement {
  const { plate, brush, prefs, revision } = useEditor();
  const store = useStore();
  const theme = getTheme(plate.themeId);

  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string>(RECENT_ID);
  const [showUnsupported, setShowUnsupported] = useState(false);
  const deferredQuery = useDeferredValue(query);

  // What the font can draw depends only on the family, so the probe and
  // everything it has already answered survive a change of size or zoom.
  const probe = useMemo(() => createGlyphProbe(prefs.font.family), [prefs.font.family]);
  const names = useMemo(() => nameIndex(catalog), [catalog]);

  useEffect(() => {
    let cancelled = false;
    loadCatalog().then(
      (loaded) => {
        if (!cancelled) setCatalog(loaded);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // The in-plate group reads the plate through the store, so `revision` is
  // the only thing that says those grids changed underneath us.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  const results = useMemo((): CharEntry[] => {
    if (!catalog) return [];

    // Recents and the plate's own characters are their own views, but a
    // search looks at everything.
    if (categoryId === RECENT_ID && deferredQuery.trim() === "") {
      // Sorted rather than most-recent-first: the list is a palette to reach
      // into, and one that reshuffles every time a character is used is one
      // you have to read again each time you look at it. The stored order is
      // still recency, which is what decides who falls off the end.
      return [...prefs.recentChars].sort(compareByCodePoint).map((char) => ({
        char,
        name: names.get(char) ?? codePointLabel(char),
        categoryId: RECENT_ID,
        width: 1,
      }));
    }

    if (categoryId === IN_PLATE_ID) {
      const used = charactersInPlate(store.composited(), names);
      const needle = deferredQuery.trim().toLowerCase();
      return needle === ""
        ? used
        : used.filter((e) => e.name.toLowerCase().includes(needle) || e.char === needle);
    }

    const category = catalog.categories.find((c) => c.id === categoryId);
    if (category?.kind === "range") {
      const entries = expandRange(category);
      const needle = deferredQuery.trim().toLowerCase();
      const filtered =
        needle === "" ? entries : entries.filter((e) => e.name.toLowerCase().includes(needle));
      return filtered.slice(0, RESULT_LIMIT);
    }

    return searchCatalog(catalog, deferredQuery, {
      categoryId: categoryId === RECENT_ID || categoryId === ALL_ID ? undefined : categoryId,
      limit: RESULT_LIMIT,
    });
  }, [catalog, names, categoryId, deferredQuery, prefs.recentChars, store, revision]);

  // Drawn after the result list is cut down rather than before it, so a
  // block of thousands costs one probe per character actually shown.
  const shown = useMemo(() => {
    if (showUnsupported || !probe) return results;
    return results.filter((entry) => probe.draws(entry.char));
  }, [results, probe, showUnsupported]);

  return (
    <Panel title="Characters">
      <div className="row">
        <input
          type="search"
          className="grow"
          placeholder="Search"
          aria-label="Search characters"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
      </div>
      <div className="row">
        <select
          className="grow"
          aria-label="Category"
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value);
          }}
        >
          <option value={RECENT_ID}>Recent</option>
          <option value={IN_PLATE_ID}>In this plate</option>
          <option value={ALL_ID}>All</option>
          {catalog?.categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <label
          title={
            probe === null
              ? "Which characters the font can draw cannot be told here"
              : "Show characters this font has no glyph for, which draw as an empty box"
          }
        >
          <input
            type="checkbox"
            checked={showUnsupported}
            disabled={probe === null}
            onChange={(event) => {
              setShowUnsupported(event.target.checked);
            }}
          />
          Unsupported
        </label>
      </div>

      {/*
       * Set in the plate's own font and the brush's own colours, so a
       * character is seen the way it would land. Transparent has nothing of
       * its own to show, so it stands for what is under it: the canvas
       * default. The font is the same one the probe measures coverage in,
       * so what is hidden is exactly what would have come out as a box.
       */}
      <div
        className="char-grid"
        style={{
          height: 196,
          marginTop: 2,
          fontFamily: cssFamily(prefs.font.family),
          color: brushColor(brush.fg, plate.defaultFg, theme, "fg"),
          background: brushColor(brush.bg, plate.defaultBg, theme, "bg"),
        }}
      >
        {shown.map((entry) => (
          <button
            // The same character can appear under more than one name, so the
            // name is part of what makes a result distinct.
            key={`${entry.char}\u0000${entry.name}`}
            type="button"
            className="char-cell"
            aria-pressed={brush.char === entry.char}
            title={describe(entry)}
            onClick={() => {
              store.setBrushChar(entry.char);
            }}
            onDoubleClick={() => {
              // Double-click places it without binding it to a key first.
              store.typeText(entry.char);
            }}
          >
            {entry.char}
          </button>
        ))}
      </div>

      <div className="row">
        <span className="muted grow">
          {failed ? "Character data unavailable" : catalog ? `${shown.length} shown` : "Loading"}
        </span>
        <button
          type="button"
          title="Place the selected character at the cursor"
          disabled={brush.char === ""}
          onClick={() => {
            store.typeText(brush.char);
          }}
        >
          Insert
        </button>
      </div>
    </Panel>
  );
}
