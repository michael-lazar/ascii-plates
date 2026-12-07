import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type CharacterCatalog,
  type CharEntry,
  characterNames,
  characterTooltip,
  codePointLabel,
  compareByCodePoint,
  describeCharacter,
  loadCatalog,
  retone,
  SKIN_TONES,
  type SkinTone,
  searchCatalog,
  withSkinTone,
} from "@/core/characters";
import { EMPTY, getCell, WIDE_CONT } from "@/core/grid";
import { compositePlate, type Plate } from "@/core/plate";
import { type Coverage, covers } from "@/render/coverage";
import { isDrawnByApp } from "@/render/drawn";
import { drawingFamily, isGenericFamily } from "@/render/metrics";
import { CellGlyph } from "@/ui/CellGlyph";
import { CharacterMagnifier } from "@/ui/CharacterMagnifier";
import { beginCharDrag } from "@/ui/charDrag";
import { isComposing } from "@/ui/dom";
import { drawableGlyphs } from "@/ui/drawableGlyphs";
import {
  type FontCharacters,
  fontCharacters,
  installedFonts,
  installedFontsKey,
  onFontsRead,
} from "@/ui/fonts";
import { useEditor, useStore } from "@/ui/hooks";
import { LOOKUP_ICON } from "@/ui/icons";
import { DOCK_TARGET_ATTR, PANEL_ATTR, Panel } from "@/ui/panels/Panel";
import { textAttrVars } from "@/ui/textAttrs";
import { useDrawnBy } from "@/ui/useDrawingFont";

const RECENT_ID = "recent";
const USED_ID = "used";
/** The characters the plate's font has, listed under the font's name. */
const FONT_ID = "font";

/** The heading over a font's characters that no category holds. */
const UNCATEGORIZED = "Uncategorized";

/**
 * What is never listed from a font on its own: spaces, controls, format
 * characters such as the soft hyphen, combining marks, and surrogates.
 */
const UNSHOWABLE = /^[\p{Z}\p{Cc}\p{Cf}\p{M}\p{Cs}]$/u;

/** The emoji each skin tone is shown on in its select. */
const SKIN_TONE_SAMPLE = "\u{1F44B}";
/** The first Fitzpatrick modifier, light; SKIN_TONES runs in the same order. */
const SKIN_TONE_MODIFIER = 0x1f3fb;
/** What the category select reads while a search has taken over from it. */
const SEARCH_ID = "";

/**
 * The tallest a result list is allowed to be.
 *
 * Only there to keep a pathological search from building an array bigger
 * than the catalogue, which nothing real comes near.
 */
const RESULT_LIMIT = 100_000;

/** The grid's height, and the height of one row of characters in it. Both in pixels. */
const GRID_HEIGHT = 196;

/** The gap between the sidebar, or a floating panel, and the magnifier out beside it. */
const BESIDE_GAP = 8;

const ROW_HEIGHT = 19;

/** The heights of the lines between rows: a category heading, a block label, an empty notice. */
const HEAD_HEIGHT = 17;
const SECTION_HEIGHT = 15;
const EMPTY_HEIGHT = 56;

/**
 * The space around a block's label, on its own white line.
 *
 * Without it the label sits right on the rows, and in a category of many
 * blocks -- Emoji has nine -- the names were easy to scroll past. The
 * label stays gray and regular, which is what keeps it from reading as
 * one more row of characters; the space is what sets it apart. Less above
 * when the category's heading is directly over it, so the two read as a pair.
 */
const SECTION_SPACE_ABOVE = 8;
const SECTION_SPACE_UNDER_HEADING = 4;
const SECTION_SPACE_BELOW = 4;

/** Narrowest a cell may be, which is what decides the column count. */
const MIN_CELL_WIDTH = 22;

/** How tall the character in a cell is set, against a 19px row. */
const CHAR_SIZE = 15;

/**
 * How much bigger the big setting is.
 *
 * Two, exactly. The cell, the row and the character all take the same
 * multiplier, so the grid at this size is the grid at the other one
 * photographed closer -- a cell four times the area, with a quarter as
 * many of them on the frame.
 */
const LARGE_SCALE = 2;

/**
 * How much the headings, the labels and the space around them grow at
 * the big setting.
 *
 * Less than the cells: at two, the heading, the empty notice and the first
 * label took a third of the frame before a character showed. At one they
 * looked stranded beside cells twice their size.
 */
const LARGE_LABEL_SCALE = 1.5;

/** Pixels kept rendered past each edge, so a scroll does not flicker. */
const OVERSCAN = 80;

/**
 * One line of the grid: a heading, a block's label, the empty notice, or a
 * row of characters. The grid is a list of these, so a heading scrolls
 * with the characters under it rather than sitting on top of them.
 */
type Line =
  | { kind: "head"; text: string }
  | { kind: "section"; text: string; above: number; below: number }
  | { kind: "empty"; text: string; allow?: boolean }
  | { kind: "cells"; entries: CharEntry[] };

interface PlacedLine {
  line: Line;
  top: number;
  height: number;
  key: string;
}

/** A category's characters under its heading, labelled by block where it has several. */
interface Part {
  heading: string;
  sections: Array<{ label: string; entries: CharEntry[] }>;
}

/** What the grid says in place of characters, and whether it offers to allow font access. */
interface Notice {
  text: string;
  allow?: boolean;
}

/**
 * The grid's lines, top to bottom, with where each one sits.
 *
 * A category is one part and a search one per category it found
 * something in. A part with nothing in it shows its heading over the
 * empty notice; a search that found nothing has no part, and shows the
 * notice alone, as does a font whose characters cannot be listed.
 */
function layoutLines(
  parts: Part[],
  notice: Notice,
  columns: number,
  rowHeight: number,
  labelScale: number,
): PlacedLine[] {
  const placed: PlacedLine[] = [];
  let top = 0;
  const add = (line: Line, height: number, key: string) => {
    placed.push({ line, top, height, key });
    top += height;
  };

  if (parts.length === 0) add({ kind: "empty", ...notice }, EMPTY_HEIGHT * labelScale, "e");
  parts.forEach((part, p) => {
    add({ kind: "head", text: part.heading }, HEAD_HEIGHT * labelScale, `h${p}`);
    const sections = part.sections.filter((s) => s.entries.length > 0);
    if (sections.length === 0) {
      add({ kind: "empty", ...notice }, EMPTY_HEIGHT * labelScale, `e${p}`);
      return;
    }
    sections.forEach((section, s) => {
      if (section.label) {
        const above = (s > 0 ? SECTION_SPACE_ABOVE : SECTION_SPACE_UNDER_HEADING) * labelScale;
        const below = SECTION_SPACE_BELOW * labelScale;
        add(
          { kind: "section", text: section.label, above, below },
          SECTION_HEIGHT * labelScale + above + below,
          `s${p}.${s}`,
        );
      }
      for (let i = 0; i < section.entries.length; i += columns) {
        add(
          { kind: "cells", entries: section.entries.slice(i, i + columns) },
          rowHeight,
          `c${p}.${s}.${i}`,
        );
      }
    });
  });
  return placed;
}

/** The first line whose bottom is below `y`. */
function lineAt(lines: PlacedLine[], y: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const line = lines[mid]!;
    if (line.top + line.height <= y) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Which lines of a long list are worth putting in the DOM.
 *
 * A category runs to a couple of thousand characters and the grid shows
 * about a hundred and twenty of them, so only the lines within the
 * scrolled window are rendered, held in place by a spacer the height of
 * the whole list.
 *
 * The column count is measured rather than left to `auto-fill`: the
 * arithmetic here and the arithmetic in the stylesheet have to agree
 * about how many cells are on a row, and the only way to be sure of that
 * is for one of them to decide.
 */
function useGridFrame(cellWidth: number): {
  ref: React.RefObject<HTMLDivElement | null>;
  attach: (element: HTMLDivElement | null) => void;
  onScroll: () => void;
  columns: number;
  /** The grid's width, 0 until it has been on screen to be measured. */
  width: number;
  scrollTop: number;
  scrollTo: (top: number) => void;
} {
  const ref = useRef<HTMLDivElement>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const [width, setWidth] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);

  /**
   * Measure whichever frame is on screen, not whichever one was first.
   *
   * Collapsing the panel unmounts the grid and expanding it builds a new
   * one, so an observer set up once on mount ends up watching a detached
   * element -- which reports a width of zero on its way out and then never
   * reports anything again. Attaching through the ref itself means the
   * observer follows the element.
   */
  const attach = useCallback((element: HTMLDivElement | null) => {
    ref.current = element;
    observer.current?.disconnect();
    observer.current = null;
    if (!element) return;
    const measure = () => {
      setWidth(element.clientWidth);
    };
    observer.current = new ResizeObserver(measure);
    observer.current.observe(element);
    measure();
    setScrollTop(element.scrollTop);
  }, []);

  const onScroll = useCallback(() => {
    setScrollTop(ref.current?.scrollTop ?? 0);
  }, []);

  const scrollTo = useCallback((top: number) => {
    if (ref.current) ref.current.scrollTop = top;
    setScrollTop(top);
  }, []);

  return {
    ref,
    attach,
    onScroll,
    columns: Math.max(1, Math.floor(width / cellWidth)),
    width,
    scrollTop,
    scrollTo,
  };
}

/** Marks a character in the grid with its key, so the arrows can find it. */
const CELL_ATTR = "data-cell";

/**
 * What tells one character in the grid from another. The same character
 * can appear under more than one name, so the name is part of it.
 */
function cellKey(entry: CharEntry): string {
  return `${entry.char}\u0000${entry.name}`;
}

function looseEntry(char: string, names: Map<string, string>, categoryId: string): CharEntry {
  return {
    char,
    name: names.get(char) ?? codePointLabel(char),
    categoryId,
    section: 0,
    width: 1,
  };
}

/**
 * Every distinct grapheme drawn on the plate, in code point order.
 *
 * Taken from the layers flattened without the frame, so the border, the
 * title and the caption do not count: they are set from the Document
 * panel rather than drawn, and their characters filling the list would
 * push out the ones the drawing is actually made of. One the art uses as
 * well is still listed, from the art.
 */
function charactersInPlate(plate: Plate, names: Map<string, string>): CharEntry[] {
  const grid = compositePlate({ ...plate, frame: { ...plate.frame, enabled: false } });
  const seen = new Set<string>();
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const char = getCell(grid, x, y).char;
      if (char === EMPTY || char === WIDE_CONT || char === " ") continue;
      seen.add(char);
    }
  }
  return [...seen].sort(compareByCodePoint).map((char) => looseEntry(char, names, USED_ID));
}

/**
 * Every character the font has, as the picker files them: each under its
 * block, or under a view such as CP437 where that is its only filing. The
 * ones no category holds -- a retro font's Private Use glyphs, a script
 * the catalogue leaves out -- come back apart, by code point.
 */
function charactersInFont(
  catalog: CharacterCatalog,
  coverage: Coverage,
  names: Map<string, string>,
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
    unfiled.push(looseEntry(char, names, FONT_ID));
  }
  return { filed, unfiled };
}

/**
 * A list of characters as parts, one per category, labelled by block.
 *
 * In the order the categories and blocks are first met, so a search's
 * best match stays at the top. A category of one block needs no label.
 */
function partsByCategory(catalog: CharacterCatalog, entries: CharEntry[]): Part[] {
  const categories = new Map(catalog.categories.map((c) => [c.id, c]));
  const parts = new Map<string, Part & { byIndex: Map<number, CharEntry[]> }>();
  for (const entry of entries) {
    const category = categories.get(entry.categoryId);
    if (!category) continue;
    let part = parts.get(category.id);
    if (!part) {
      part = { heading: category.name, sections: [], byIndex: new Map() };
      parts.set(category.id, part);
    }
    const index = category.sections.length > 1 ? entry.section : -1;
    let list = part.byIndex.get(index);
    if (!list) {
      list = [];
      part.byIndex.set(index, list);
      part.sections.push({ label: category.sections[index] ?? "", entries: list });
    }
    list.push(entry);
  }
  return [...parts.values()].map(({ heading, sections }) => ({ heading, sections }));
}

/** The tooltip for one cell: its name over its code point, as everywhere. */
function describe(entry: CharEntry): string {
  return characterTooltip(describeCharacter(entry.char, entry.name));
}

export function CharacterPanel(): React.ReactElement {
  const { plate, brush, prefs, revision } = useEditor();
  const store = useStore();
  const family = plate.font.family;
  // Shapes the canvas fills, where the document has the app draw them.
  const drawsBlocks = plate.font.blocks === "app";

  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string>(RECENT_ID);
  const [large, setLarge] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const searching = deferredQuery.trim() !== "";
  const names = useMemo(
    () => (catalog ? characterNames(catalog) : new Map<string, string>()),
    [catalog],
  );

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

  // What the plate's font has, read from its file, or why it cannot be.
  // Null while it is being read. Read again whenever the fonts are, which
  // is also what follows the browser being allowed to list them.
  const [fontRead, setFontRead] = useState<{ family: string; read: FontCharacters } | null>(null);
  const [fontsRead, setFontsRead] = useState(0);
  useEffect(
    () =>
      onFontsRead(() => {
        setFontsRead((n) => n + 1);
      }),
    [],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new reading is the trigger
  useEffect(() => {
    let cancelled = false;
    void fontCharacters(family).then((read) => {
      if (!cancelled) setFontRead({ family, read });
    });
    return () => {
      cancelled = true;
    };
  }, [family, fontsRead]);
  const read = fontRead?.family === family ? fontRead.read : null;
  const fontCover = read?.state === "ready" ? read.coverage : null;

  // The font's own list is offered for any font with a name. The browser's
  // generic face has none, and nothing could be read of it.
  const fontListed = !isGenericFamily(family);
  const shelf = categoryId === FONT_ID && !fontListed ? RECENT_ID : categoryId;

  const allowFontAccess = () => {
    // Straight from the press, which is what lets the browser ask. A
    // refusal is read again too, to say it was refused.
    installedFonts(true).catch(() => {
      setFontsRead((n) => n + 1);
    });
  };

  // What the rest of the machine can draw: measured once, in the background.
  const drawable = useSyncExternalStore(drawableGlyphs.subscribe, () => drawableGlyphs.version);
  useEffect(() => {
    if (!catalog) return;
    let cancelled = false;
    const chars = catalog.entries.map((entry) => entry.char);
    void installedFontsKey().then((fonts) => {
      if (!cancelled) drawableGlyphs.measure(`${catalog.unicodeVersion}:${fonts}`, chars);
    });
    return () => {
      cancelled = true;
    };
  }, [catalog]);

  // The parts the current view is made of, with what nothing draws left
  // out. The plate's grids are written in place, so `revision` is the only
  // thing that says they changed underneath us; `drawable` is not read,
  // but it changing is what says its answers did.
  const tone: SkinTone = prefs.skinTone;
  // With no coverage -- always so in the browser, which cannot read a font
  // file -- nothing counts as the font's own, and only what something can
  // draw is shown. `covers` says yes to everything there. A character the
  // app draws itself for this document needs no font and is shown
  // whatever the fonts have; one this document takes from the font is
  // shown only when a font has it, since the canvas would draw a box.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  const parts = useMemo((): Part[] => {
    if (!catalog) return [];
    const shown = (entries: CharEntry[]) =>
      entries
        .filter(
          (entry) =>
            (drawsBlocks && isDrawnByApp(entry.char)) ||
            (fontCover !== null && covers(fontCover, entry.char)) ||
            drawableGlyphs.draws(entry.char),
        )
        .map((entry) => withSkinTone(entry, tone));
    if (searching) {
      return partsByCategory(
        catalog,
        shown(searchCatalog(catalog, deferredQuery, { limit: RESULT_LIMIT })),
      );
    }
    if (shelf === FONT_ID) {
      // In the picker's order, under the categories' own headings, as a
      // search is: the font's name is already in the select above.
      if (!fontCover) return [];
      const { filed, unfiled } = charactersInFont(catalog, fontCover, names);
      const found = partsByCategory(catalog, shown(filed));
      const others = shown(unfiled);
      if (others.length) {
        found.push({ heading: UNCATEGORIZED, sections: [{ label: "", entries: others }] });
      }
      return found;
    }
    if (shelf === RECENT_ID) {
      // Sorted rather than most-recent-first: the list is a palette to reach
      // into, and one that reshuffles every time a character is used is one
      // you have to read again each time you look at it. The stored order is
      // still recency, which is what decides who falls off the end.
      const recent = [...prefs.recentChars].sort(compareByCodePoint);
      const entries = shown(recent.map((char) => looseEntry(char, names, RECENT_ID)));
      return [{ heading: "Recent", sections: [{ label: "", entries }] }];
    }
    if (shelf === USED_ID) {
      const entries = shown(charactersInPlate(plate, names));
      return [{ heading: "Used", sections: [{ label: "", entries }] }];
    }
    const category = catalog.categories.find((c) => c.id === shelf);
    const found = partsByCategory(
      catalog,
      shown(catalog.entries.filter((entry) => entry.categoryId === shelf)),
    );
    return found.length ? found : [{ heading: category?.name ?? "", sections: [] }];
  }, [
    catalog,
    names,
    searching,
    deferredQuery,
    shelf,
    prefs.recentChars,
    plate,
    revision,
    fontCover,
    tone,
    drawable,
  ]);

  // What the grid says when there is nothing to list: for the font's own
  // list, why its characters cannot be read.
  const notice = useMemo((): Notice => {
    if (searching) return { text: "No matches" };
    if (shelf !== FONT_ID) return { text: "No glyphs found" };
    switch (read?.state) {
      case undefined:
        return { text: "Loading…" };
      case "ask":
        return { text: "", allow: true };
      case "denied":
        return { text: "Allow fonts in site settings, then reload the page" };
      case "missing":
        return { text: `${family} is not installed` };
      case "unreadable":
        return { text: `${family} could not be read` };
      case "unsupported":
        return { text: "This browser does not allow font access" };
      default:
        return { text: "No glyphs found" };
    }
  }, [searching, shelf, read, family]);

  const scale = large ? LARGE_SCALE : 1;
  const labelScale = large ? LARGE_LABEL_SCALE : 1;
  const rowHeight = ROW_HEIGHT * scale;
  const frame = useGridFrame(MIN_CELL_WIDTH * scale);
  const lines = useMemo(
    () => layoutLines(parts, notice, frame.columns, rowHeight, labelScale),
    [parts, notice, frame.columns, rowHeight, labelScale],
  );
  const last = lines[lines.length - 1];
  const height = last ? last.top + last.height : 0;
  const from = lines.length ? lineAt(lines, Math.max(0, frame.scrollTop - OVERSCAN)) : 0;
  const to = lines.length ? lineAt(lines, frame.scrollTop + GRID_HEIGHT + OVERSCAN) + 1 : 0;

  /*
   * Keep the character at the top of the frame there across a change of size.
   *
   * Doubling the cell doubles the row and halves the column count, so the
   * same scroll offset lands somewhere else entirely. The first character
   * in view is remembered on every ordinary render and put back on the one
   * where the size has just changed.
   */
  const anchor = useRef("");
  const lastScale = useRef(scale);
  const { scrollTo } = frame;
  useLayoutEffect(() => {
    if (lastScale.current === scale) {
      const at = lines.slice(lineAt(lines, frame.scrollTop)).find((l) => l.line.kind === "cells");
      anchor.current = at?.line.kind === "cells" ? at.line.entries[0]!.char : "";
      return;
    }
    lastScale.current = scale;
    const target = lines.find(
      (l) => l.line.kind === "cells" && l.line.entries.some((e) => e.char === anchor.current),
    );
    scrollTo(target ? target.top : 0);
  });

  // A new list starts at the top. Without this, switching from a long
  // category to a short one leaves the grid scrolled past the end of it.
  // Keyed on which list is shown rather than on its contents: drawing on
  // the canvas refreshes Recent and Used, and that is not a new list.
  const view = searching ? `search:${deferredQuery}` : shelf;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the view is the trigger
  useEffect(() => {
    if (frame.ref.current && frame.ref.current.scrollTop !== 0) scrollTo(0);
  }, [view, scrollTo]);

  /*
   * Show a character the Character Lookup picked, where it lives.
   *
   * The request opens the category it belongs to, and once that list is
   * laid out its row is scrolled to the middle of the grid. Running after
   * the reset above, which a change of category also sets off. A search is
   * cleared first, and the scroll waits for the deferred query to catch up,
   * or it would land in the search's list and then be reset.
   */
  const { pickerRequest } = useEditor();
  const [beside, setBeside] = useState<{ right: number; bottom: number } | null>(null);
  const [reveal, setReveal] = useState<{ char: string; categoryId: string } | null>(null);
  const lastRequest = useRef(pickerRequest.id);
  useEffect(() => {
    if (!catalog || pickerRequest.id === lastRequest.current) return;
    lastRequest.current = pickerRequest.id;
    // An emoji in a skin tone is listed once, under its untoned self. A
    // character a view lists again is shown in its first filing, which is
    // its block: the one the magnifier names.
    const entry = catalog.entries.find(
      (e) => e.char === pickerRequest.char || e.tones?.includes(pickerRequest.char),
    );
    if (!entry) {
      store.setMessage(`${codePointLabel(pickerRequest.char)} is not in the character list`);
      return;
    }
    // An emoji asked for in a tone brings the picker round to that tone,
    // so the brush keeps it. One asked for without a tone -- Character
    // Lookup's, which lists each emoji once -- takes the picker's, as a
    // pick from the picker would. Either way the one shown is the one
    // marked as chosen.
    const at = entry.tones?.indexOf(pickerRequest.char) ?? -1;
    if (at >= 0 && at !== tone) store.setSkinTone(at);
    const char = at >= 0 ? pickerRequest.char : retone(catalog, entry.char, tone);
    if (char !== pickerRequest.char) store.setBrushChar(char);
    setQuery("");
    setCategoryId(entry.categoryId);
    setReveal({ char, categoryId: entry.categoryId });
  }, [catalog, pickerRequest, tone, store]);

  useEffect(() => {
    if (!reveal || searching) return;
    // The panel folded, or tucked in the collapsed sidebar, when asked:
    // the rows are laid out for a grid that is not there. Wait for it.
    if (!frame.ref.current || frame.width === 0) return;
    // Another category chosen since: the ask is out of date.
    if (categoryId !== reveal.categoryId) {
      setReveal(null);
      return;
    }
    const at = lines.find(
      (l) => l.line.kind === "cells" && l.line.entries.some((e) => e.char === reveal.char),
    );
    // Not there until the font's coverage is in: wait for it.
    if (!at) return;
    setReveal(null);
    scrollTo(Math.max(0, at.top - (GRID_HEIGHT - at.height) / 2));
  }, [reveal, searching, categoryId, lines, scrollTo, frame.ref, frame.width]);

  const clear = () => {
    setQuery("");
  };

  const selected = brush.char;

  /*
   * The grid is one tab stop, and the arrows move inside it.
   *
   * Every character was a stop of its own, and the grid only draws the
   * rows in view, so Tab ran out at the last one drawn and left. The stop
   * is the character last focused while the focus is in the grid, and
   * otherwise the one on the brush. A move to a row not drawn yet scrolls
   * to it first, and the focus follows once it is there.
   */
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const pendingFocus = useRef<string | null>(null);
  const stop = useMemo(() => {
    let first: { key: string; line: number } | null = null;
    let chosen: { key: string; line: number } | null = null;
    for (let line = 0; line < lines.length; line++) {
      const at = lines[line]!.line;
      if (at.kind !== "cells") continue;
      for (const entry of at.entries) {
        const key = cellKey(entry);
        if (key === focusKey) return { key, line };
        first ??= { key, line };
        if (!chosen && entry.char === selected) chosen = { key, line };
      }
    }
    return chosen ?? first;
  }, [lines, focusKey, selected]);
  const stopDrawn = stop !== null && stop.line >= from && stop.line < to;

  // Compared rather than put in a selector: a key holds a NUL, which a
  // selector cannot.
  const cellAt = (key: string) =>
    [...(frame.ref.current?.querySelectorAll<HTMLElement>(`[${CELL_ATTR}]`) ?? [])].find(
      (cell) => cell.getAttribute(CELL_ATTR) === key,
    ) ?? null;

  /** Bring a character's row into view, and the focus to it once it is drawn. */
  const focusCell = (line: number, column: number) => {
    const at = lines[line];
    if (at?.line.kind !== "cells") return;
    const key = cellKey(at.line.entries[column]!);
    setFocusKey(key);
    // Going up, the headings just above the row come into view with it.
    let first = line;
    while (first > 0 && lines[first - 1]!.line.kind !== "cells") first--;
    const top = lines[first]!.top;
    if (top < frame.scrollTop) scrollTo(top);
    else if (at.top + at.height > frame.scrollTop + GRID_HEIGHT) {
      scrollTo(at.top + at.height - GRID_HEIGHT);
    }
    const drawn = cellAt(key);
    if (drawn) drawn.focus({ preventScroll: true });
    else pendingFocus.current = key;
  };

  useLayoutEffect(() => {
    if (pendingFocus.current === null) return;
    const drawn = cellAt(pendingFocus.current);
    if (!drawn) return;
    pendingFocus.current = null;
    drawn.focus({ preventScroll: true });
  });

  const onGridKey = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = (event.target as HTMLElement).getAttribute(CELL_ATTR);
    if (key === null) return;
    // The rows of characters, by their place among the lines.
    const rows = lines.flatMap((at, index) => (at.line.kind === "cells" ? [index] : []));
    const row = rows.findIndex((index) => {
      const at = lines[index]!.line;
      return at.kind === "cells" && at.entries.some((entry) => cellKey(entry) === key);
    });
    if (row < 0) return;
    const here = lines[rows[row]!]!.line;
    if (here.kind !== "cells") return;
    const column = here.entries.findIndex((entry) => cellKey(entry) === key);
    const length = (index: number) => {
      const at = lines[rows[index]!]!.line;
      return at.kind === "cells" ? at.entries.length : 0;
    };
    const page = Math.max(1, Math.floor(GRID_HEIGHT / rowHeight) - 1);
    // A row and a column to go to; a column past a short row's end is its last.
    let to: [number, number];
    switch (event.key) {
      case "ArrowLeft":
        to = column > 0 ? [row, column - 1] : row > 0 ? [row - 1, length(row - 1) - 1] : [row, 0];
        break;
      case "ArrowRight":
        to =
          column < here.entries.length - 1
            ? [row, column + 1]
            : row < rows.length - 1
              ? [row + 1, 0]
              : [row, column];
        break;
      case "ArrowUp":
      case "ArrowDown":
      case "PageUp":
      case "PageDown": {
        const step = event.key.startsWith("Page") ? page : 1;
        const way = event.key === "ArrowUp" || event.key === "PageUp" ? -1 : 1;
        const next = Math.max(0, Math.min(rows.length - 1, row + way * step));
        to = [next, Math.min(column, length(next) - 1)];
        break;
      }
      case "Home":
        to = [0, 0];
        break;
      case "End":
        to = [rows.length - 1, length(rows.length - 1) - 1];
        break;
      default:
        return;
    }
    // Taken even at an edge, so the key never reaches the canvas.
    event.preventDefault();
    event.stopPropagation();
    focusCell(rows[to[0]]!, to[1]);
  };
  // What draws it on the plate: Built-in glyph for a block the app draws,
  // as the magnifier over it says.
  const drawnBy = useDrawnBy(selected, plate.font, fontCover, "[data-selection-glyph]");
  const description = describeCharacter(selected, names.get(selected), drawnBy);

  const cellStyle = {
    "--char-cell": `${rowHeight}px`,
    "--char-size": `${CHAR_SIZE * scale}px`,
    "--char-label-scale": labelScale,
  } as React.CSSProperties;

  return (
    <Panel id="characters" title="Characters" openOn={pickerRequest.id}>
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
          onKeyDown={(event) => {
            // Escape gives up a composition first, and the query is left.
            if (event.key === "Escape" && query !== "" && !isComposing(event.nativeEvent)) {
              event.preventDefault();
              clear();
            }
          }}
        />
        <button
          type="button"
          title="Clear the search (Esc)"
          disabled={query === ""}
          onClick={clear}
        >
          Clear
        </button>
        {/* The other way to find one: by drawing it or by its color. */}
        <button
          type="button"
          className="row-icon"
          aria-label="Character lookup"
          aria-pressed={prefs.showLookup}
          title="Find characters by shape or color"
          onClick={() => {
            store.toggleLookup();
          }}
        >
          {LOOKUP_ICON}
        </button>
      </div>
      <div className="row">
        {/*
         * While a search is on, the select reads "All categories" and is
         * disabled: a search looks through everything, and the category
         * coming back when it is cleared is the one that was chosen.
         */}
        <select
          className="grow"
          aria-label="Category"
          value={query.trim() !== "" ? SEARCH_ID : shelf}
          disabled={query.trim() !== ""}
          onChange={(event) => {
            setCategoryId(event.target.value);
          }}
        >
          <option value={SEARCH_ID} hidden>
            All categories
          </option>
          <option value={RECENT_ID}>Recent</option>
          <option value={USED_ID}>Used</option>
          {fontListed ? (
            <option value={FONT_ID}>
              {read?.state === "missing" ? `${family} (not installed)` : family}
            </option>
          ) : null}
          {groupCategories(catalog).map(([group, categories]) => (
            <optgroup key={group} label={group}>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {/*
       * Set in the plate's own font and the brush's own attributes, but in the
       * chrome's colours: the brush's could be anything, and a grid of
       * characters in red on blue is hard to read. The footer shows the
       * chosen one in the brush's colours.
       */}
      <div className="well char-grid-well">
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the keys are its characters', caught here as they bubble, and it is focused only to pass the focus on to one */}
        <div
          ref={frame.attach}
          className="char-grid"
          onScroll={frame.onScroll}
          // The stop itself while its row is not drawn: Tab lands here and
          // is passed on to the character.
          tabIndex={stopDrawn || stop === null ? -1 : 0}
          onFocus={(event) => {
            if (event.target !== event.currentTarget || !stop) return;
            const line = lines[stop.line];
            if (line?.line.kind !== "cells") return;
            focusCell(
              stop.line,
              line.line.entries.findIndex((entry) => cellKey(entry) === stop.key),
            );
          }}
          onBlur={(event) => {
            // Left for somewhere outside: Tab comes back in on the brush's.
            if (!event.currentTarget.contains(event.relatedTarget as Node | null))
              setFocusKey(null);
          }}
          onKeyDown={onGridKey}
          style={{
            height: GRID_HEIGHT,
            fontFamily: drawingFamily(family),
            ...textAttrVars(brush.attrs),
            ...cellStyle,
          }}
        >
          {failed || !catalog ? (
            <div className="char-empty">{failed ? "Character data unavailable" : "Loading…"}</div>
          ) : (
            <div className="char-grid-sizer" style={{ height }}>
              {lines.slice(from, to).map(({ line, top, height: lineHeight, key }) => (
                <div
                  key={key}
                  className={`char-line char-line-${line.kind}`}
                  style={{
                    top,
                    height: lineHeight,
                    ...(line.kind === "cells"
                      ? { gridTemplateColumns: `repeat(${frame.columns}, 1fr)` }
                      : {}),
                    ...(line.kind === "section"
                      ? { paddingTop: line.above, paddingBottom: line.below }
                      : {}),
                  }}
                >
                  {line.kind === "head" || line.kind === "section" ? line.text : null}
                  {line.kind === "empty" ? line.text : null}
                  {line.kind === "empty" && line.allow ? (
                    <button type="button" onClick={allowFontAccess}>
                      Allow font access
                    </button>
                  ) : null}
                  {line.kind === "cells"
                    ? line.entries.map((entry) => (
                        <button
                          // The same character can appear under more than one
                          // name, so the name is part of what makes it distinct.
                          key={cellKey(entry)}
                          type="button"
                          tabIndex={cellKey(entry) === stop?.key ? 0 : -1}
                          {...{ [CELL_ATTR]: cellKey(entry) }}
                          onFocus={() => {
                            setFocusKey(cellKey(entry));
                          }}
                          className={[
                            "char-cell",
                            drawsBlocks && isDrawnByApp(entry.char) ? "char-block" : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          aria-pressed={selected === entry.char}
                          title={describe(entry)}
                          onClick={() => {
                            store.chooseBrushChar(entry.char);
                          }}
                          onPointerDown={(event) => {
                            beginCharDrag(event, entry.char, store);
                          }}
                          onDoubleClick={() => {
                            // Double-click places it without binding it to a key first.
                            store.typeText(entry.char);
                          }}
                        >
                          {drawsBlocks && isDrawnByApp(entry.char) ? (
                            // As the canvas draws it, since no font need have
                            // it; the character itself stays, out of sight,
                            // for whatever reads the cell as text.
                            <>
                              <CellGlyph char={entry.char} className="cell-glyph" />
                              <span className="char-cell-text">{entry.char}</span>
                            </>
                          ) : (
                            entry.char
                          )}
                        </button>
                      ))
                    : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="row">
        <label className="row-label" htmlFor="char-skin-tone">
          Skin tone
        </label>
        {/*
         * Each tone is shown on a waving hand, so the choice is made by
         * the colour rather than by its name.
         */}
        <select
          id="char-skin-tone"
          className="grow"
          title="Skin tone for emoji that support it"
          value={tone === null ? "" : String(tone)}
          onChange={(event) => {
            const value = event.target.value;
            const next = value === "" ? null : Number(value);
            store.setSkinTone(next);
            // The brush follows, if it holds an emoji that takes a tone:
            // otherwise it goes on drawing one the picker no longer shows.
            if (catalog) store.setBrushChar(retone(catalog, brush.char, next));
          }}
        >
          <option value="">{SKIN_TONE_SAMPLE} Default</option>
          {SKIN_TONES.map((name, index) => (
            <option key={name} value={index}>
              {SKIN_TONE_SAMPLE}
              {String.fromCodePoint(SKIN_TONE_MODIFIER + index)} {name}
            </option>
          ))}
        </select>
        {/*
         * Twice the size, for a catalogue that is mostly things you have
         * to look at closely to tell apart. A toggle rather than a range:
         * the two sizes are the small one and the one you can read.
         */}
        <button
          type="button"
          aria-pressed={large}
          title="Show the characters at twice the size"
          onClick={() => {
            setLarge(!large);
          }}
        >
          2×
        </button>
      </div>

      {/*
       * The selected character, large, with what it is and which font drew
       * it. The glyph is set in the plate's font so that the font named is
       * the one the plate would draw it in. Clicking it shows the character
       * where it is filed, among its neighbours, wherever it was picked from.
       *
       * Hovered, it shows the character magnified, as the status bar's
       * does, out beside the sidebar -- or beside the panel, floating -- so
       * the grid it is about to be shown in stays in view.
       */}
      <div className="char-selection">
        <button
          type="button"
          className="char-selection-glyph"
          data-selection-glyph=""
          style={{ fontFamily: drawingFamily(family) }}
          aria-label={selected === "" ? "No character selected" : "Show in its category"}
          disabled={selected === ""}
          onPointerEnter={(event) => {
            const glyph = event.currentTarget;
            const box = glyph.getBoundingClientRect();
            const clear = (
              glyph.closest(`[${DOCK_TARGET_ATTR}]`) ?? glyph.closest(`[${PANEL_ATTR}]`)
            )?.getBoundingClientRect();
            setBeside({ right: (clear?.left ?? box.left) - BESIDE_GAP, bottom: box.bottom });
          }}
          onPointerLeave={() => {
            setBeside(null);
          }}
          onClick={() => {
            store.revealInPicker(selected);
          }}
        >
          {selected}
        </button>
        {beside && selected !== "" ? (
          <CharacterMagnifier
            char={selected}
            attrs={brush.attrs}
            font={plate.font}
            beside={beside}
            help
          />
        ) : null}
        <span className="char-selection-text">
          {selected === "" ? (
            <span className="muted">No character selected</span>
          ) : (
            <>
              <span className="char-selection-name" title={description.name}>
                {description.name}
              </span>
              {description.details ? (
                <span className="muted char-selection-meta">{description.details}</span>
              ) : null}
            </>
          )}
        </span>
      </div>
    </Panel>
  );
}

/** The catalogue's categories under their groups, in the order they come. */
function groupCategories(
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
