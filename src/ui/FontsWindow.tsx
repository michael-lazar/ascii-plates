/**
 * The Font Browser: the installed monospaced fonts, to look through and
 * choose from.
 *
 * The list on the left holds the default font and the installed ones,
 * each with a strip set in its own face, and opens with the document's
 * font selected. On the right is the selected font: a sample drawn on the
 * cell grid as the canvas draws, the characters it has by category, and
 * the open document in it. The sample and the document open fitted to the
 * window, and zoom and pan as the canvas does. Applying one changes the document's family
 * and nothing else; size, spacing and line height stay in the Document
 * panel.
 *
 * The fonts are the system's. The window saves none and loads none: it
 * says where they come from, opens the place they are installed on the
 * desktop, and reads the list again.
 */

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  type CharacterCatalog,
  type CharEntry,
  characterNames,
  characterTooltip,
  describeCharacter,
  loadCatalog,
} from "@/core/characters";
import { defaultHex, directFromHex } from "@/core/colors";
import { type Faces, faceNames } from "@/core/faces";
import { FONT_STRIP, previewGrid, sampleGrid } from "@/core/fontSample";
import { ATTR_BOLD, ATTR_ITALIC, type CellAttrs, type Grid } from "@/core/grid";
import { type Mark, marked, spoken } from "@/core/marks";
import { type Plate, plateTheme } from "@/core/plate";
import { type Coverage, covers } from "@/render/coverage";
import { isDrawnByApp } from "@/render/drawn";
import {
  centerViewport,
  clampViewport,
  DEFAULT_FONT,
  drawingFamily,
  type FontSpec,
  familyLabel,
  fitZoom,
  isGenericFamily,
  measureCell,
  type Viewport,
  zoomAt,
} from "@/render/metrics";
import { backdropColor, type Canvas2D, renderScene } from "@/render/renderer";
import { charactersInFont, groupCategories } from "@/ui/characterShelves";
import {
  canOpenFontManager,
  familyFaces,
  fontCoverage,
  fontManagerName,
  openFontManager,
} from "@/ui/fonts";
import { useEditor, useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";
import { useRoving } from "@/ui/roving";
import { type TabEntry, TabStrip, tabSheetProps } from "@/ui/TabStrip";
import { useDrawingFont } from "@/ui/useDrawingFont";
import { asksForFontAccess, fontListNote, useSystemFonts } from "@/ui/useSystemFonts";

type Tab = "sample" | "characters" | "canvas";

const TABS: readonly TabEntry<Tab>[] = [
  { id: "sample", label: "Sample" },
  { id: "canvas", label: "Canvas" },
  { id: "characters", label: "Characters" },
];

/** The room kept clear round a picture fitted to its well, in pixels. */
const FIT_MARGIN = 8;

/** How far one notch of the wheel zooms, as the canvas has it. */
const ZOOM_SENSITIVITY = 0.01;

/** How much larger the Characters tab's 2× shows a character. */
const LARGE_SCALE = 2;

/** The Characters tab's list of everything the font has, under the font's name. */
const FONT_ID = "font";

/** What Mark missing colours a character the font does not have. */
const MISSING = directFromHex("#c23b3b")!;

/** The character grid's cell and glyph at 100%, in pixels. */
const CHAR_CELL = 22;
const CHAR_SIZE = 15;

/** Pixels of rows kept drawn past each edge of the grid, so a scroll does not flicker. */
const OVERSCAN = 80;

/** The character grid's padding, inside which its rows are laid out. */
const GRID_PADDING = 2;

/** A row of the list. */
interface Entry {
  family: string;
  /** The document's font, when this machine does not have it. */
  missing: boolean;
}

/** Where fonts are added on this platform, said under the list. */
function addingHelp(): string {
  const manager = fontManagerName();
  const how =
    manager === "Fonts Folder" ? "copy it to the fonts folder" : `install it in ${manager}`;
  return `To add a font, ${how}, then press Refresh. Only monospaced fonts are listed.`;
}

/** A number to two places at most, without trailing zeros. */
function trim(value: number): string {
  return String(Math.round(value * 100) / 100);
}

interface FontsWindowProps {
  onClose: () => void;
}

export function FontsWindow({ onClose }: FontsWindowProps): React.ReactElement {
  const { plate, monospaceFamily } = useEditor();
  const store = useStore();
  const { families, status, canList, blocked, refresh } = useSystemFonts({ ask: true });
  const inUse = plate.font.family;
  const [selected, setSelected] = useState(inUse);
  const [tab, setTab] = useState<Tab>("sample");
  const tabIds = useId();
  // Where the picture has been zoomed and moved to, or null while it is
  // fitted to its well. Kept from font to font, so a joint looked at
  // closely in one is looked at as closely in the next.
  const [view, setView] = useState<Viewport | null>(null);
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [cellGrid, setCellGrid] = useState(false);
  const [markMissing, setMarkMissing] = useState(false);
  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // The system's face first, as the Document panel and Settings list it,
  // then the installed families. Where the browser cannot name that face,
  // it is the keyword, and this row is the only way to it. A document can
  // name a font this machine does not have; it is listed last, so it can
  // be seen for what it is.
  const systemFamily = monospaceFamily ?? DEFAULT_FONT.family;
  const entries: Entry[] = [
    { family: systemFamily, missing: false },
    ...families
      .filter((family) => family !== systemFamily)
      .map((family) => ({ family, missing: false })),
  ];
  if (!entries.some((entry) => entry.family === inUse)) {
    entries.push({ family: inUse, missing: status === "ready" });
  }
  // A selection that left the list on a refresh falls back to the document's.
  const current =
    entries.find((entry) => entry.family === selected) ??
    entries.find((entry) => entry.family === inUse)!;
  const family = current.family;
  const font: FontSpec = useMemo(() => ({ ...plate.font, family }), [plate.font, family]);

  useEffect(() => {
    let cancelled = false;
    void loadCatalog().then((loaded) => {
      if (!cancelled) setCatalog(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // What the font's own file says of it. Read again when the list is, since
  // a refresh lets go of what was read before.
  const [read, setRead] = useState<{
    family: string;
    coverage: Coverage | null;
    faces: Faces | null;
  } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: families stands for a fresh reading
  useEffect(() => {
    let cancelled = false;
    void Promise.all([fontCoverage(family), familyFaces(family)]).then(([coverage, faces]) => {
      if (!cancelled) setRead({ family, coverage, faces });
    });
    return () => {
      cancelled = true;
    };
  }, [family, families]);
  const coverage = read?.family === family ? read.coverage : null;
  const faces = read?.family === family ? read.faces : null;
  const reading = read?.family !== family;
  const unreadable = !coverage && !reading;

  // The selected row in view inside the list, on opening and as it moves.
  useEffect(() => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>("[data-font-family]") ?? [];
    const row = [...rows].find((each) => each.dataset.fontFamily === family);
    row?.scrollIntoView?.({ block: "nearest" });
  }, [family]);

  const apply = (name: string) => {
    if (name === inUse) return;
    store.setFont({ family: name });
    setSelected(name);
  };

  const marksOf = (entry: Entry): Mark[] => {
    const marks: Mark[] = [];
    if (entry.missing) marks.push("not installed");
    if (entry.family === inUse) marks.push("in use");
    return marks;
  };

  // The system's face is named as the dropdowns name it, Menlo (system):
  // part of its name here, not a state of it.
  const nameOf = (family: string): string =>
    family === systemFamily ? `${familyLabel(family)} (system)` : familyLabel(family);

  const list = useRoving(entries.length, Math.max(0, entries.indexOf(current)));

  const row = (entry: Entry, index: number) => {
    const marks = marksOf(entry);
    return (
      <button
        key={entry.family}
        type="button"
        role="option"
        aria-selected={entry === current}
        aria-label={spoken(nameOf(entry.family), marks)}
        className="themes-row"
        data-font-family={entry.family}
        {...list.item(index)}
        onFocus={() => {
          list.item(index).onFocus();
          setSelected(entry.family);
        }}
        onClick={(event) => {
          setSelected(entry.family);
          if (event.detail === 2) apply(entry.family);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          apply(entry.family);
        }}
      >
        <span className="themes-row-name">
          {nameOf(entry.family)}
          {marks.length > 0 ? (
            <span className="hint themes-row-meta">{marked("", marks)}</span>
          ) : null}
        </span>
        <span
          className="fonts-strip"
          aria-hidden="true"
          style={{ fontFamily: drawingFamily(entry.family) }}
        >
          {FONT_STRIP}
        </span>
      </button>
    );
  };

  const attrs: CellAttrs = (bold ? ATTR_BOLD : 0) | (italic ? ATTR_ITALIC : 0);
  const asks = asksForFontAccess(status, canList, blocked);
  const note = fontListNote(status, canList, blocked, asks ? "Allow Font Access" : "Refresh");
  const metrics = measureCell(font, document.createElement("canvas").getContext("2d"));
  const applied = family === inUse;

  return (
    <Modal
      title="Font Browser"
      className="modal-themes"
      onClose={onClose}
      onSubmit={() => {
        apply(family);
      }}
    >
      {/* The Theme Editor's frame: a list, and the one selected beside it. */}
      <div className="themes">
        <div className="themes-main fonts-main">
          <div className="themes-side">
            <div
              ref={listRef}
              className="themes-list well"
              role="listbox"
              aria-label="Fonts"
              {...list.group}
            >
              <div className="hint themes-heading">Default</div>
              {row(entries[0]!, 0)}
              <div className="hint themes-heading">Installed</div>
              {entries.slice(1).map((entry, i) => row(entry, i + 1))}
              {note ? <div className="hint themes-empty">{note}</div> : null}
            </div>
            <div className="fonts-side-buttons">
              <button
                type="button"
                className="grow"
                disabled={!refresh}
                title={asks ? "Allow font access" : "Reload the list of installed monospaced fonts"}
                onClick={() => {
                  refresh?.();
                }}
              >
                {asks ? "Allow Font Access" : "Refresh"}
              </button>
              {canOpenFontManager() ? (
                <button
                  type="button"
                  className="grow"
                  title={`Open ${fontManagerName()} to add or remove fonts`}
                  onClick={openFontManager}
                >
                  Open {fontManagerName()}
                </button>
              ) : null}
            </div>
            {canList ? <div className="hint themes-import-hint">{addingHelp()}</div> : null}
          </div>

          <div className="themes-detail">
            <fieldset className="themes-group">
              <legend className="themes-name">Font: {nameOf(family)}</legend>

              <div className="themes-preview-tabs">
                <TabStrip
                  tabs={TABS}
                  selected={tab}
                  onSelect={(next) => {
                    // The sample and the document are different sizes: each starts fitted.
                    setTab(next);
                    setView(null);
                  }}
                  label="Preview"
                  idPrefix={tabIds}
                />
                <div className="tab-body themes-preview-sheet" {...tabSheetProps(tabIds, tab)}>
                  {tab === "characters" ? (
                    <Characters
                      catalog={catalog}
                      family={family}
                      missing={current.missing}
                      coverage={coverage}
                      reading={reading}
                    />
                  ) : (
                    <>
                      <Picture
                        which={tab}
                        plate={plate}
                        font={font}
                        view={view}
                        onView={setView}
                        attrs={attrs}
                        cellGrid={cellGrid}
                        missing={markMissing ? coverage : null}
                      />
                      {/*
                       * What acts on the picture, at its foot and inside its tab:
                       * under all three tabs, most of it was greyed on Characters.
                       */}
                      <div className="fonts-options">
                        <button
                          type="button"
                          disabled={view === null}
                          title="Fit the preview to the window"
                          onClick={() => {
                            setView(null);
                          }}
                        >
                          Fit to Window
                        </button>
                        <div className="fonts-styles">
                          <button
                            type="button"
                            aria-pressed={bold}
                            title="Show the preview in bold"
                            onClick={() => {
                              setBold(!bold);
                            }}
                          >
                            Bold
                          </button>
                          <button
                            type="button"
                            aria-pressed={italic}
                            title="Show the preview in italic"
                            onClick={() => {
                              setItalic(!italic);
                            }}
                          >
                            Italic
                          </button>
                        </div>
                        <label title="Show the edges of each cell">
                          <input
                            type="checkbox"
                            checked={cellGrid}
                            onChange={(event) => {
                              setCellGrid(event.target.checked);
                            }}
                          />
                          Cell grid
                        </label>
                        {/*
                         * Greyed only for a font that could not be read. While
                         * its file is read it stays as it was, or stepping
                         * through the list blinks it on every row.
                         */}
                        <label
                          title="Mark the characters this font does not have"
                          data-disabled={unreadable || undefined}
                        >
                          <input
                            type="checkbox"
                            checked={markMissing}
                            disabled={unreadable}
                            onChange={(event) => {
                              setMarkMissing(event.target.checked);
                            }}
                          />
                          Mark missing
                        </label>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/*
               * Two lines always. A font's file takes a moment to read the
               * first time, and a line that came and went with it moved
               * everything above: the picture grew, was fitted again, and
               * shrank back.
               */}
              <div className="hint fonts-facts">
                <span>{faces ? `Faces: ${faceNames(faces).join(", ")}` : "\u00a0"}</span>
                <span>
                  Cell {trim(metrics.cellWidth)} × {trim(metrics.cellHeight)} px · 1 :{" "}
                  {(metrics.cellHeight / metrics.cellWidth).toFixed(2)}
                </span>
              </div>
            </fieldset>
          </div>
        </div>

        <div className="row modal-actions modal-actions-end">
          <button
            type="submit"
            disabled={applied}
            title={applied ? "This document uses this font" : "Apply this font to the document"}
          >
            Apply Font
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface PictureProps {
  which: "sample" | "canvas";
  plate: Plate;
  /** The document's font with the selected family in it. */
  font: FontSpec;
  /** Where the picture has been zoomed and moved to, or null to fit it to the well. */
  view: Viewport | null;
  onView: (view: Viewport) => void;
  attrs: CellAttrs;
  cellGrid: boolean;
  /** The font's coverage while Mark missing is on, and null while it is off. */
  missing: Coverage | null;
}

/**
 * The Sample and Canvas tabs: a grid drawn by the canvas renderer in the
 * selected font, at the document's size, spacing and line height, and in
 * its colours. The sample is a fixed one; the canvas is the open document.
 *
 * It opens fitted to its well, and is zoomed and moved as the canvas is:
 * Ctrl or Cmd with the wheel, or a pinch, zooms about the pointer, and the
 * wheel alone pans. There is no tool in hand here, so a plain drag pans
 * too.
 */
function Picture({
  which,
  plate,
  font,
  view,
  onView,
  attrs,
  cellGrid,
  missing,
}: PictureProps): React.ReactElement {
  const store = useStore();
  const { backdrop } = useEditor().prefs;
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [panning, setPanning] = useState(false);
  const sample = useMemo(sampleGrid, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the plate stands for its flattened grid
  const grid: Grid = useMemo(() => {
    const base = which === "sample" ? sample : store.composited();
    // A block or a shade the app draws itself is there in any font, so it is never missing.
    const drawn = font.blocks === "app";
    const lacks = missing
      ? (char: string) => !(drawn && isDrawnByApp(char)) && !covers(missing, char)
      : null;
    return previewGrid(base, attrs, lacks, MISSING);
  }, [which, sample, store, plate, attrs, missing, font.blocks]);

  const metrics = useMemo(
    () => measureCell(font, document.createElement("canvas").getContext("2d")),
    [font],
  );

  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const measure = () => {
      setBox((was) =>
        was.width === element.clientWidth && was.height === element.clientHeight
          ? was
          : { width: element.clientWidth, height: element.clientHeight },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Fitted until it has been zoomed or moved, and again once it is reset.
  // Held as the canvas and the preview window are: some of the picture
  // always in view, through a pan, a zoom, or the window changing size.
  const shown: Viewport = useMemo(() => {
    if (view) return clampViewport(view, grid.width, grid.height, metrics, box.width, box.height);
    const zoom = fitZoom(grid.width, grid.height, metrics, box.width, box.height, FIT_MARGIN);
    return centerViewport(grid.width, grid.height, metrics, zoom, box.width, box.height);
  }, [view, grid.width, grid.height, metrics, box]);
  // What the wheel and a drag start from, read when they happen.
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, box.width);
    const height = Math.max(1, box.height);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const theme = plateTheme(plate);
    renderScene(
      ctx as unknown as Canvas2D,
      {
        grid,
        theme,
        defaultColors: plate.defaultColors,
        // The sample always has its paper; the document has what it has.
        paper: which === "sample" || plate.backgroundVisible,
        checker: true,
        metrics,
        viewport: shown,
        selection: null,
        cursor: null,
        showGrid: cellGrid,
        showCanvasEdge: true,
        backdrop: backdropColor(defaultHex(theme, "bg", plate.defaultColors), backdrop),
        pixelRatio: ratio,
      },
      width,
      height,
    );
  }, [grid, plate, metrics, shown, box, cellGrid, which, backdrop]);

  // Listened for by hand: React's wheel listener is passive, and a pinch
  // not turned down zooms the whole page in a browser.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const from = shownRef.current;
      if (event.ctrlKey || event.metaKey) {
        const rect = canvas.getBoundingClientRect();
        const factor = 2 ** (-event.deltaY * ZOOM_SENSITIVITY);
        onView(
          zoomAt(from, from.zoom * factor, event.clientX - rect.left, event.clientY - rect.top),
        );
        return;
      }
      // A mouse wheel gives only deltaY, so Shift turns it sideways.
      const sideways = event.shiftKey && event.deltaX === 0;
      onView({
        ...from,
        offsetX: from.offsetX - (sideways ? event.deltaY : event.deltaX),
        offsetY: from.offsetY - (sideways ? 0 : event.deltaY),
      });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [onView]);

  const drag = useRef<{ x: number; y: number; from: Viewport } | null>(null);

  return (
    <div className="themes-preview fonts-picture">
      {/* Inside the well's bevel, which a canvas laid over it would cover. */}
      <div ref={boxRef} className="fonts-picture-view">
        <canvas
          ref={canvasRef}
          aria-label={which === "sample" ? "Sample preview" : "Canvas preview"}
          data-panning={panning ? "" : undefined}
          onPointerDown={(event) => {
            if (event.button !== 0 && event.button !== 1) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture?.(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, from: shownRef.current };
            setPanning(true);
          }}
          onPointerMove={(event) => {
            const held = drag.current;
            if (!held) return;
            const dx = event.clientX - held.x;
            const dy = event.clientY - held.y;
            // A press that does not travel is not a move, and leaves a fitted picture fitted.
            if (dx === 0 && dy === 0) return;
            onView({
              ...held.from,
              offsetX: held.from.offsetX + dx,
              offsetY: held.from.offsetY + dy,
            });
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            drag.current = null;
            setPanning(false);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setPanning(false);
          }}
        />
      </div>
    </div>
  );
}

/** A row of the character grid: where in the list it starts and ends. */
interface GridRow {
  start: number;
  end: number;
}

/**
 * The list in rows of `columns` cells, a wide character taking two. One
 * never shares a row it would overrun, so a row can end a cell short.
 */
function packRows(entries: CharEntry[], columns: number): GridRow[] {
  const rows: GridRow[] = [];
  let start = 0;
  let used = 0;
  entries.forEach((entry, index) => {
    if (used > 0 && used + entry.width > columns) {
      rows.push({ start, end: index });
      start = index;
      used = 0;
    }
    used += entry.width;
  });
  if (entries.length > start) rows.push({ start, end: entries.length });
  return rows;
}

/** The row holding the character at `index`. */
function rowOf(rows: GridRow[], index: number): number {
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid]!.end <= index) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * The size of a scrolled frame and how far it is scrolled, followed
 * through whichever element is on screen, as the Characters panel's grid
 * does: switching tabs unmounts it and builds a fresh one.
 */
function useScrollFrame(): {
  ref: React.RefObject<HTMLDivElement | null>;
  attach: (element: HTMLDivElement | null) => void;
  onScroll: () => void;
  width: number;
  height: number;
  scrollTop: number;
  scrollTo: (top: number) => void;
} {
  const ref = useRef<HTMLDivElement>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [scrollTop, setScrollTop] = useState(0);

  const attach = useCallback((element: HTMLDivElement | null) => {
    ref.current = element;
    observer.current?.disconnect();
    observer.current = null;
    if (!element) return;
    const measure = () => {
      setSize({ width: element.clientWidth, height: element.clientHeight });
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

  return { ref, attach, onScroll, ...size, scrollTop, scrollTo };
}

interface CharactersProps {
  catalog: CharacterCatalog | null;
  family: string;
  /** Whether the family is the document's and not on this machine. */
  missing: boolean;
  coverage: Coverage | null;
  /** Whether the font's file is still being read. */
  reading: boolean;
}

/**
 * The Characters tab: everything the selected font has, under its name
 * as the picker lists it, or one category of the picker's catalogue with
 * the characters it lacks greyed. Another font draws those, and the line
 * under the grid names it, as the picker's does. The categories are the
 * picker's, less Recent and Used, which are about the document rather
 * than the font.
 */
function Characters({
  catalog,
  family,
  missing: notInstalled,
  coverage,
  reading,
}: CharactersProps): React.ReactElement {
  const [categoryId, setCategoryId] = useState(FONT_ID);
  const [selected, setSelected] = useState<CharEntry | null>(null);
  const [large, setLarge] = useState(false);
  const scale = large ? LARGE_SCALE : 1;

  // The font's own list is offered for any font with a name, as the
  // picker's is. The browser's generic face has none, and nothing could be
  // read of it, so it opens on the first category instead.
  const fontListed = !isGenericFamily(family);
  const shelf =
    categoryId === FONT_ID && !fontListed ? (catalog?.categories[0]?.id ?? "") : categoryId;

  const entries = useMemo(() => {
    if (!catalog) return [];
    if (shelf !== FONT_ID) {
      return catalog.entries.filter((entry) => entry.categoryId === shelf);
    }
    // As the picker lists a font under its name, the characters no
    // category holds last.
    if (!coverage) return [];
    const { filed, unfiled } = charactersInFont(
      catalog,
      coverage,
      characterNames(catalog),
      FONT_ID,
    );
    return [...filed, ...unfiled];
  }, [catalog, shelf, coverage]);
  const chosen = selected && entries.includes(selected) ? selected : null;
  // Said in place of an empty grid. The font's list is empty only for one whose
  // characters are not known.
  const empty = !catalog || reading ? "Loading…" : "Could not read this font's characters";
  // The font alone, not Built-in glyph: this window is about the font.
  const drawingFont = useDrawingFont(chosen?.char ?? "", family, coverage, "[data-fonts-glyph]");
  const chosenDescription = chosen
    ? describeCharacter(chosen.char, chosen.name, drawingFont)
    : null;
  const glyphStyle: React.CSSProperties = { fontFamily: drawingFamily(family) };

  /*
   * Only the rows in view are drawn: the font's list runs to every
   * character a font has, which for a large one is ten thousand buttons.
   */
  const cell = CHAR_CELL * scale;
  const frame = useScrollFrame();
  const columns = Math.max(2, Math.floor((frame.width - 2 * GRID_PADDING) / cell));
  const rows = useMemo(() => packRows(entries, columns), [entries, columns]);
  const first = Math.max(0, Math.floor((frame.scrollTop - OVERSCAN) / cell));
  const last = Math.min(rows.length, Math.ceil((frame.scrollTop + frame.height + OVERSCAN) / cell));

  // A different list starts at its top.
  const { ref: frameRef, scrollTo } = frame;
  // biome-ignore lint/correctness/useExhaustiveDependencies: entries changing is the cause, not an input
  useEffect(() => {
    if (frameRef.current && frameRef.current.scrollTop !== 0) scrollTo(0);
  }, [entries, frameRef, scrollTo]);

  /*
   * The grid is one tab stop, and the arrows move inside it, by place in
   * the list rather than among the buttons drawn, which are only a few
   * rows of it. The stop is the chosen character, or the first. A move to
   * a row not drawn scrolls to it, and the focus follows once it is.
   */
  const stop = chosen ? entries.indexOf(chosen) : 0;
  const stopRow = rows.length ? rowOf(rows, stop) : 0;
  const stopDrawn = stopRow >= first && stopRow < last;
  const pendingFocus = useRef<number | null>(null);
  const cellAt = (index: number) =>
    frame.ref.current?.querySelector<HTMLElement>(`[data-index="${index}"]`) ?? null;

  const focusIndex = (index: number) => {
    const entry = entries[index];
    if (!entry) return;
    setSelected(entry);
    const top = rowOf(rows, index) * cell;
    if (top < frame.scrollTop) frame.scrollTo(top);
    else if (top + cell > frame.scrollTop + frame.height - 2 * GRID_PADDING) {
      frame.scrollTo(top + cell - frame.height + 2 * GRID_PADDING);
    }
    const drawn = cellAt(index);
    if (drawn) drawn.focus({ preventScroll: true });
    else pendingFocus.current = index;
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
    const at = (event.target as HTMLElement).dataset.index;
    if (at === undefined) return;
    const index = Number(at);
    const row = rowOf(rows, index);
    // How many cells into its row the character starts, for Up and Down.
    const offset = (index: number, row: number) => {
      let cells = 0;
      for (let i = rows[row]!.start; i < index; i++) cells += entries[i]!.width;
      return cells;
    };
    const into = (row: number, column: number) => {
      const { start, end } = rows[row]!;
      let cells = 0;
      for (let i = start; i < end; i++) {
        cells += entries[i]!.width;
        if (cells > column) return i;
      }
      return end - 1;
    };
    const page = Math.max(1, Math.floor(frame.height / cell) - 1);
    let to: number;
    switch (event.key) {
      case "ArrowLeft":
        to = Math.max(0, index - 1);
        break;
      case "ArrowRight":
        to = Math.min(entries.length - 1, index + 1);
        break;
      case "ArrowUp":
      case "ArrowDown":
      case "PageUp":
      case "PageDown": {
        const step = event.key.startsWith("Page") ? page : 1;
        const way = event.key === "ArrowUp" || event.key === "PageUp" ? -1 : 1;
        const next = Math.max(0, Math.min(rows.length - 1, row + way * step));
        to = into(next, offset(index, row));
        break;
      }
      case "Home":
        to = 0;
        break;
      case "End":
        to = entries.length - 1;
        break;
      default:
        return;
    }
    // Taken even at an edge, so the key never reaches the window.
    event.preventDefault();
    event.stopPropagation();
    focusIndex(to);
  };

  return (
    <div className="fonts-characters">
      <div className="row">
        <select
          className="grow"
          aria-label="Category"
          value={shelf}
          onChange={(event) => {
            setCategoryId(event.target.value);
          }}
        >
          {fontListed ? (
            <option value={FONT_ID}>{notInstalled ? `${family} (not installed)` : family}</option>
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
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring a group box with it */}
      <div
        ref={frame.attach}
        className="themes-preview fonts-char-grid"
        role="group"
        aria-label="Characters"
        // The stop itself while its row is not drawn: Tab lands here and
        // is passed on to the character.
        tabIndex={stopDrawn || entries.length === 0 ? -1 : 0}
        style={
          {
            ...glyphStyle,
            "--fonts-char-cell": `${cell}px`,
            fontSize: CHAR_SIZE * scale,
          } as React.CSSProperties
        }
        onScroll={frame.onScroll}
        onFocus={(event) => {
          if (event.target === event.currentTarget) focusIndex(stop);
        }}
        onKeyDown={onGridKey}
      >
        {entries.length === 0 ? <div className="hint themes-empty">{empty}</div> : null}
        <div className="fonts-char-sizer" style={{ height: rows.length * cell }}>
          {rows.slice(first, last).map(({ start, end }, i) => (
            <div key={start} className="fonts-char-row" style={{ top: (first + i) * cell }}>
              {entries.slice(start, end).map((entry, j) => {
                const index = start + j;
                const missing = coverage !== null && !covers(coverage, entry.char);
                return (
                  <button
                    key={entry.char}
                    type="button"
                    className={`fonts-char${entry.width === 2 ? " is-wide" : ""}${missing ? " is-missing" : ""}`}
                    aria-pressed={entry === chosen}
                    aria-label={
                      missing ? `${entry.name} (not in ${familyLabel(family)})` : entry.name
                    }
                    title={characterTooltip(describeCharacter(entry.char, entry.name))}
                    tabIndex={index === stop ? 0 : -1}
                    data-index={index}
                    onFocus={() => {
                      setSelected(entry);
                    }}
                    onClick={() => {
                      setSelected(entry);
                    }}
                  >
                    {entry.char}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="char-selection fonts-char-selection">
        <span className="char-selection-glyph" data-fonts-glyph="" style={glyphStyle}>
          {chosen?.char ?? ""}
        </span>
        <span className="char-selection-text">
          {chosenDescription ? (
            <>
              <span className="char-selection-name" title={chosenDescription.name}>
                {chosenDescription.name}
              </span>
              {chosenDescription.details ? (
                <span className="muted char-selection-meta">{chosenDescription.details}</span>
              ) : null}
            </>
          ) : (
            <span className="muted">No character selected</span>
          )}
        </span>
        <span className="grow" />
        {/* The picker's own button, for the same catalogue. */}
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
    </div>
  );
}
