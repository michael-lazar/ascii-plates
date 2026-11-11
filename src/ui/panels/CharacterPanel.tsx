import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type CharacterCatalog,
  type CharEntry,
  codePointLabel,
  compareByCodePoint,
  expandRange,
  loadCatalog,
  searchCatalog,
} from "@/core/characters";
import { type ColorRef, type Ground, resolveColor, type Theme } from "@/core/colors";
import { EMPTY, type Grid, getCell, WIDE_CONT } from "@/core/grid";
import { getTheme } from "@/core/themes";
import { blockRects } from "@/render/blocks";
import { createGlyphProbe } from "@/render/glyphs";
import { cssFamily } from "@/render/metrics";
import { useEditor, useStore } from "@/ui/hooks";
import { Panel } from "@/ui/panels/Panel";
import { textStyleVars } from "@/ui/textStyle";

const RECENT_ID = "recent";
const IN_PLATE_ID = "in-plate";
const ALL_ID = "";

/**
 * The tallest a result list is allowed to be.
 *
 * It used to be six hundred, which made "All" a word that meant the first
 * six hundred. The grid renders only the rows on screen now, so the limit
 * is here purely to keep a pathological search from building an array
 * bigger than the catalogue -- which has eleven and a half thousand
 * entries in it, so nothing real comes near.
 */
const RESULT_LIMIT = 100_000;

/**
 * How long one slice of measuring may hold the main thread, in
 * milliseconds. Short of a frame, so the pointer and the notice keep up
 * while the catalogue is shaped a few hundred characters at a time.
 */
const MEASURE_SLICE_MS = 12;

/**
 * Hand the thread back and run `fn` as soon as the browser is done.
 *
 * Not `setTimeout(fn, 0)`: a timer set from inside a timer is clamped to
 * four milliseconds once it has nested a few deep, and a hundred slices
 * of that is half a second of waiting for nothing. A message to oneself
 * has no clamp and still lets paint and input through.
 */
function yieldThen(fn: () => void): () => void {
  if (typeof MessageChannel === "undefined") {
    const timer = setTimeout(fn, 0);
    return () => {
      clearTimeout(timer);
    };
  }
  const channel = new MessageChannel();
  let cancelled = false;
  channel.port1.onmessage = () => {
    channel.port1.close();
    if (!cancelled) fn();
  };
  channel.port2.postMessage(null);
  return () => {
    cancelled = true;
  };
}

/** The grid's height, and the height of one row in it. Both in pixels. */
const GRID_HEIGHT = 196;
const ROW_HEIGHT = 19;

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
 * many of them on the frame. Anything between the two would be a third
 * layout to keep honest for the sake of a size nobody asked for.
 */
const LARGE_SCALE = 2;

/** Rows kept rendered past each edge, so a scroll does not flicker. */
const OVERSCAN = 4;

/**
 * Which slice of a long result list is worth putting in the DOM.
 *
 * The catalogue runs to eleven thousand characters and the grid shows
 * about a hundred and twenty of them. Building the rest as buttons costs
 * a second and buys nothing, so only the rows within the scrolled window
 * are rendered, held in place by a spacer the height of the whole list.
 *
 * The column count is measured rather than left to `auto-fill`: the
 * arithmetic here and the arithmetic in the stylesheet have to agree
 * about how many cells are on a row, and the only way to be sure of that
 * is for one of them to decide.
 */
function useGridWindow(
  count: number,
  cellWidth: number,
  rowHeight: number,
): {
  ref: React.RefObject<HTMLDivElement | null>;
  attach: (element: HTMLDivElement | null) => void;
  onScroll: () => void;
  columns: number;
  height: number;
  top: number;
  from: number;
  to: number;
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
   * reports anything again. The column count is floor(width / cell), so
   * zero means one column, and the picker came back from being collapsed
   * showing a single character per row. Attaching through the ref itself
   * means the observer follows the element.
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
    // A frame built fresh starts at the top, whatever the last one was
    // scrolled to.
    setScrollTop(element.scrollTop);
  }, []);

  const onScroll = useCallback(() => {
    setScrollTop(ref.current?.scrollTop ?? 0);
  }, []);

  const columns = Math.max(1, Math.floor(width / cellWidth));
  const rows = Math.ceil(count / columns);
  const visible = Math.ceil(GRID_HEIGHT / rowHeight) + OVERSCAN * 2;
  const firstRow = Math.max(0, Math.min(Math.floor(scrollTop / rowHeight) - OVERSCAN, rows - 1));

  /**
   * Keep the character at the top of the frame there across a resize.
   *
   * Doubling the cell doubles the row and halves the column count, so the
   * same scroll offset lands about four times further down the list --
   * from a few hundred characters in to a few thousand, which is not a
   * place anyone asked to be taken to. The index at the top of the frame
   * is remembered on every ordinary render and put back on the one render
   * where the size has just changed, whose own arithmetic was done with
   * the old offset against the new cell and is worth nothing.
   *
   * The top of the frame rather than the top of the rendered band: the
   * band begins a few rows above the frame, and those rows are a
   * different number of characters at each size.
   */
  const anchor = useRef(0);
  const lastRowHeight = useRef(rowHeight);
  useLayoutEffect(() => {
    if (lastRowHeight.current === rowHeight) {
      anchor.current = Math.floor(scrollTop / rowHeight) * columns;
      return;
    }
    lastRowHeight.current = rowHeight;
    const element = ref.current;
    if (!element) return;
    const top = Math.floor(anchor.current / columns) * rowHeight;
    element.scrollTop = top;
    setScrollTop(top);
  });

  return {
    ref,
    attach,
    onScroll,
    columns,
    height: rows * rowHeight,
    top: firstRow * rowHeight,
    from: firstRow * columns,
    to: Math.min(count, (firstRow + visible) * columns),
  };
}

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
 * below show through, and under the bottom layer is the ground.
 */
function brushColor(color: ColorRef, theme: Theme, channel: "fg" | "bg", ground: Ground): string {
  return resolveColor(color, theme, channel, ground);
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

/** A count of characters, in the singular for one. */
function characters(count: number): string {
  return `${count} ${count === 1 ? "character" : "characters"}`;
}

export function CharacterPanel(): React.ReactElement {
  const { plate, brush, prefs, revision } = useEditor();
  const store = useStore();
  const theme = getTheme(plate.themeId);

  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string>(RECENT_ID);
  const [showMissing, setShowMissing] = useState(false);
  const [large, setLarge] = useState(false);
  const deferredQuery = useDeferredValue(query);
  // Deferred alongside the query: picking "All" is eleven thousand
  // characters to sift, and the dropdown should close before that starts.
  const deferredCategory = useDeferredValue(categoryId);

  // What the font can draw depends only on the family, so the probe and
  // everything it has already answered survive a change of size or zoom.
  const probe = useMemo(() => createGlyphProbe(plate.font.family), [plate.font.family]);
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
    if (deferredCategory === RECENT_ID && deferredQuery.trim() === "") {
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

    if (deferredCategory === IN_PLATE_ID) {
      const used = charactersInPlate(store.composited(), names);
      const needle = deferredQuery.trim().toLowerCase();
      return needle === ""
        ? used
        : used.filter((e) => e.name.toLowerCase().includes(needle) || e.char === needle);
    }

    const category = catalog.categories.find((c) => c.id === deferredCategory);
    if (category?.kind === "range") {
      const entries = expandRange(category);
      const needle = deferredQuery.trim().toLowerCase();
      return needle === "" ? entries : entries.filter((e) => e.name.toLowerCase().includes(needle));
    }

    return searchCatalog(catalog, deferredQuery, {
      categoryId:
        deferredCategory === RECENT_ID || deferredCategory === ALL_ID
          ? undefined
          : deferredCategory,
      limit: RESULT_LIMIT,
    });
  }, [catalog, names, deferredCategory, deferredQuery, prefs.recentChars, store, revision]);

  /*
   * Every result is probed, which is how the count below the grid can be
   * trusted and how the scrollbar knows its length. The probe remembers
   * each answer, so the catalogue is measured once per font and every
   * search after that is free -- and when every character in the list has
   * been answered already, the list is filtered right here, in the render,
   * with nothing to wait for.
   */
  const probing = probe !== null && !showMissing;
  const immediate = useMemo((): CharEntry[] | null => {
    if (!probing) return results;
    if (!results.every((entry) => probe.known(entry.char))) return null;
    return results.filter((entry) => probe.draws(entry.char));
  }, [results, probe, probing]);

  /*
   * Otherwise the measuring is spread over frames.
   *
   * Picking "All" on a catalogue never measured before is eleven thousand
   * characters to shape, which is over a second however it is done. Done
   * in one render it was a second the whole app stood still for, and the
   * "Measuring" notice meant to cover it rarely painted, because React
   * began the long render before the browser had drawn the short one. A
   * slice at a time, between frames, the pointer keeps moving, the notice
   * shows and counts, and the old list stands until the new one is ready.
   */
  const [measured, setMeasured] = useState<{ results: CharEntry[]; shown: CharEntry[] } | null>(
    null,
  );
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (immediate || !probe) return;
    let index = 0;
    const out: CharEntry[] = [];
    let cancel: () => void = () => {};
    const step = () => {
      const start = performance.now();
      while (index < results.length && performance.now() - start < MEASURE_SLICE_MS) {
        const entry = results[index++]!;
        if (probe.draws(entry.char)) out.push(entry);
      }
      if (index < results.length) {
        setProgress(index);
        cancel = yieldThen(step);
      } else {
        setMeasured({ results, shown: out });
      }
    };
    setProgress(0);
    cancel = yieldThen(step);
    return () => {
      cancel();
    };
  }, [immediate, results, probe]);

  const lastShown = useRef<CharEntry[]>([]);
  const measuring = immediate === null && measured?.results !== results;
  const shown = immediate ?? (measuring ? lastShown.current : measured!.shown);
  useEffect(() => {
    lastShown.current = shown;
  }, [shown]);

  /** Whether the list on screen is still the old one. */
  const settling = deferredCategory !== categoryId || deferredQuery !== query || measuring;

  const scale = large ? LARGE_SCALE : 1;
  const band = useGridWindow(shown.length, MIN_CELL_WIDTH * scale, ROW_HEIGHT * scale);

  // A new list starts at the top. Without this, switching from a long
  // category to a short one leaves the grid scrolled past the end of it.
  const { ref: gridRef, onScroll } = band;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the list is the trigger
  useEffect(() => {
    if (gridRef.current && gridRef.current.scrollTop !== 0) {
      gridRef.current.scrollTop = 0;
      onScroll();
    }
  }, [shown, gridRef, onScroll]);

  return (
    <Panel id="characters" title="Characters">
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
            checked={showMissing}
            disabled={probe === null}
            onChange={(event) => {
              setShowMissing(event.target.checked);
            }}
          />
          Show Missing
        </label>
      </div>

      {/*
       * Set in the plate's own font and the brush's own colours and style,
       * so a character is seen the way it would land. Transparent has nothing of
       * its own to show, so it stands for what is under it: the canvas
       * default. The font is the same one the probe measures coverage in,
       * so what is hidden is exactly what would have come out as a box.
       *
       * Inside it, a spacer as tall as the whole list and a band of rows
       * positioned within it: only what is scrolled into view is built.
       */}
      <div
        ref={band.attach}
        className="char-grid"
        onScroll={band.onScroll}
        style={{
          height: GRID_HEIGHT,
          fontFamily: cssFamily(plate.font.family),
          color: brushColor(brush.fg, theme, "fg", plate.ground),
          background: brushColor(brush.bg, theme, "bg", plate.ground),
          ...textStyleVars(brush.style),
          // The cell's own two measurements, from the same place the
          // windowing arithmetic takes them, so the stylesheet never has a
          // second opinion about how big a row is.
          ...({
            "--char-cell": `${ROW_HEIGHT * scale}px`,
            "--char-size": `${CHAR_SIZE * scale}px`,
          } as React.CSSProperties),
        }}
      >
        <div className="char-grid-sizer" style={{ height: band.height }}>
          <div
            className="char-grid-rows"
            style={{
              top: band.top,
              gridTemplateColumns: `repeat(${band.columns}, 1fr)`,
              gridAutoRows: `${ROW_HEIGHT * scale}px`,
            }}
          >
            {shown.slice(band.from, band.to).map((entry) => (
              <button
                // The same character can appear under more than one name, so
                // the name is part of what makes a result distinct.
                key={`${entry.char}\u0000${entry.name}`}
                type="button"
                className={blockRects(entry.char) ? "char-cell char-block" : "char-cell"}
                aria-pressed={brush.char === entry.char}
                title={describe(entry)}
                onClick={() => {
                  store.chooseBrushChar(entry.char);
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
        </div>
      </div>

      <div className="row">
        <span className="muted grow">
          {failed
            ? "Character data unavailable"
            : !catalog
              ? "Loading"
              : measuring
                ? `Measuring ${progress.toLocaleString()} of ${results.length.toLocaleString()}…`
                : settling
                  ? "Searching…"
                  : // How many the font is hiding, while it hides any: the
                    // set this font cannot draw.
                    probing && results.length > shown.length
                    ? `${characters(shown.length)} (${results.length - shown.length} hidden)`
                    : characters(shown.length)}
        </span>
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
