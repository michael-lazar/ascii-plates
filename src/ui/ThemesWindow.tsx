/**
 * The Theme Editor: every theme, to choose, change, name, save, import
 * and export.
 *
 * The list holds the built-in themes and the saved ones, and opens with
 * the document's theme selected in its place. Any theme can be changed.
 * The document's own theme is changed in the document, as the palette
 * always was, so a change shows on the canvas at once and is an undo
 * step. Any other is changed here, held until it is saved, used or reset,
 * and asked about if the window is closed first.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { type ColorRef, directFromHex, extendedHex, PALETTE_SIZE } from "@/core/colors";
import { type Mark, marked, spoken } from "@/core/marks";
import { plateTheme } from "@/core/plate";
import { windowsTerminalScheme } from "@/core/themeFiles";
import {
  findTheme,
  isBuiltInTheme,
  PALETTE_SLOT_NAMES,
  sameColors,
  THEMES,
  type ThemeColors,
  themeName,
  userThemeId,
} from "@/core/themes";
import { centerViewport, fitZoom, measureCell } from "@/render/metrics";
import { backdropColor, paperColor } from "@/render/renderer";
import { renderThumbnail } from "@/render/thumbnail";
import { useAppearance } from "@/ui/appearanceChange";
import { ColorDialog } from "@/ui/ColorDialog";
import { isTextEntry } from "@/ui/dom";
import { exportTheme } from "@/ui/files";
import { useEditor, useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";
import { useRoving } from "@/ui/roving";
import { type TabEntry, TabStrip, tabSheetProps } from "@/ui/TabStrip";
import { importThemeText, MAX_THEME_FILE, type ThemeSource } from "@/ui/themeImport";
import { accelLabel } from "@/ui/webKeys";

/** The room kept clear round the Canvas tab's picture, as the Font Browser keeps round its own. */
const FIT_MARGIN = 8;

/** A palette slot, or one of the two default colours. */
type Well = number | "fg" | "bg";

type Tab = "sample" | "canvas" | "json";

const TABS: readonly TabEntry<Tab>[] = [
  { id: "sample", label: "Sample" },
  { id: "canvas", label: "Canvas" },
  { id: "json", label: "JSON" },
];

/** The wells in the order the arrows take them: the sixteen, then the two defaults. */
const WELLS: readonly Well[] = [...Array.from({ length: PALETTE_SIZE }, (_, i) => i), "fg", "bg"];

const DEFAULT_NAME: Record<"fg" | "bg", string> = {
  fg: "Default foreground",
  bg: "Default background",
};

/** A question asked over the window, or null while none is. */
type Asking =
  | { kind: "delete"; id: string }
  | { kind: "close" }
  | { kind: "import"; problem: string }
  | null;

/** A name being asked for: a theme's new one, or the one to save it as. Null while neither is. */
type Naming = { kind: "rename"; id: string } | { kind: "saveAs"; id: string } | null;

/** A row of the list. */
interface Entry {
  id: string;
  name: string;
  builtIn: boolean;
  /** The document's theme when this machine does not have it. */
  unsaved: boolean;
}

/** A colour in the sample: a palette slot, or one of the default pair. */
type SampleColor = number | "fg" | "bg";

/** A run of the sample's text: the default foreground on no background unless it says. */
interface SampleRun {
  text: string;
  fg?: SampleColor;
  bg?: SampleColor;
  style?: "bold" | "underline" | "inverse";
}

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/**
 * What the Sample tab shows: a check of the theme rather than a picture.
 * The terminal color test first, gYw in each normal foreground on each
 * normal background, labelled by its ANSI code. Then each colour as text
 * on the theme's background, normal and bright, and the default text on
 * each colour, normal and bright, with the four text styles beside them.
 * Thirteen lines of forty-four columns, which the tab shows whole at the
 * window's default size.
 */
const SAMPLE: readonly (readonly SampleRun[])[] = [
  ...EIGHT.map((fg) => [{ text: `3${fg}m ` }, ...EIGHT.map((bg) => ({ text: " gYw ", fg, bg }))]),
  [],
  [...EIGHT.map((i) => ({ text: " Ab ", fg: i })), { text: "    Plain" }],
  [
    ...EIGHT.map((i) => ({ text: " Ab ", fg: i + 8 })),
    { text: "    " },
    { text: "Bold", style: "bold" },
  ],
  [
    ...EIGHT.map((i) => ({ text: " Ab ", fg: "fg" as const, bg: i })),
    { text: "    " },
    { text: "Underline", style: "underline" },
  ],
  [
    ...EIGHT.map((i) => ({ text: " Ab ", fg: "bg" as const, bg: i + 8 })),
    { text: "    " },
    { text: "Inverse", style: "inverse" },
  ],
];

/** A default colour as "#rrggbb". */
function defaultHex(colors: ThemeColors, role: "fg" | "bg"): string {
  return extendedHex(colors.defaultColors[role]) ?? colors.palette[0]!;
}

/** A colour of the sample as "#rrggbb". */
function sampleHex(colors: ThemeColors, color: SampleColor): string {
  return typeof color === "number" ? colors.palette[color]! : defaultHex(colors, color);
}

/** How a run of the sample is drawn: inverse swaps its colours, its background the theme's when it has none. */
function sampleStyle(colors: ThemeColors, run: SampleRun): React.CSSProperties {
  let fg = sampleHex(colors, run.fg ?? "fg");
  let bg = run.bg === undefined ? undefined : sampleHex(colors, run.bg);
  if (run.style === "inverse") [fg, bg] = [bg ?? defaultHex(colors, "bg"), fg];
  return {
    color: fg,
    background: bg,
    fontWeight: run.style === "bold" ? 700 : undefined,
    textDecoration: run.style === "underline" ? "underline" : undefined,
  };
}

function wellHex(colors: ThemeColors, well: Well): string {
  return typeof well === "number" ? colors.palette[well]! : defaultHex(colors, well);
}

function wellName(well: Well): string {
  return typeof well === "number" ? PALETTE_SLOT_NAMES[well]! : DEFAULT_NAME[well];
}

/** The colours with one well changed. */
function withWell(colors: ThemeColors, well: Well, color: ColorRef): ThemeColors {
  if (typeof well === "number") {
    const hex = extendedHex(color);
    if (hex === null) return colors;
    return { ...colors, palette: colors.palette.map((entry, i) => (i === well ? hex : entry)) };
  }
  return { ...colors, defaultColors: { ...colors.defaultColors, [well]: color } };
}

interface ThemesWindowProps {
  onClose: () => void;
}

export function ThemesWindow({ onClose }: ThemesWindowProps): React.ReactElement {
  const { plate, prefs } = useEditor();
  const store = useStore();
  const [selected, setSelected] = useState(plate.themeId);
  const [held, setHeld] = useState<Readonly<Record<string, ThemeColors>>>({});
  const [tab, setTab] = useState<Tab>("sample");
  const tabIds = useId();
  const [well, setWell] = useState<Well>(0);
  const [picking, setPicking] = useState<Well | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [naming, setNaming] = useState<Naming>(null);
  // The row to take the focus once a dialog has closed, when the one that
  // opened it is gone.
  const [focusing, setFocusing] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const inUseId = plate.themeId;
  const entries: Entry[] = [
    ...THEMES.map((theme) => ({ id: theme.id, name: theme.name, builtIn: true, unsaved: false })),
    ...prefs.themes.map((theme) => ({
      id: theme.id,
      name: theme.name,
      builtIn: false,
      unsaved: false,
    })),
  ];
  // A document can name a theme this machine does not have; it is listed
  // with the saved ones, so it can be seen and saved.
  if (!findTheme(inUseId, prefs.themes)) {
    entries.push({ id: inUseId, name: themeName(inUseId), builtIn: false, unsaved: true });
  }
  const builtInCount = THEMES.length;
  // A selection deleted out from under the window falls back to the document's.
  const current =
    entries.find((entry) => entry.id === selected) ?? entries.find((e) => e.id === inUseId)!;
  const inUse = current.id === inUseId;

  const savedColors = (id: string): ThemeColors | undefined => findTheme(id, prefs.themes);
  const colorsOf = (id: string): ThemeColors =>
    id === inUseId ? plate : (held[id] ?? savedColors(id) ?? plate);
  const changed = (id: string): boolean => {
    const saved = savedColors(id);
    return saved !== undefined && !sameColors(colorsOf(id), saved);
  };
  const colors = colorsOf(current.id);
  const saved = savedColors(current.id);
  const isChanged = changed(current.id);

  /** Hold colours for a theme the document does not use, or let go when they match it again. */
  const hold = (id: string, next: ThemeColors) => {
    setHeld((was) => {
      const out = { ...was };
      const theme = savedColors(id);
      if (theme && sameColors(next, theme)) delete out[id];
      else out[id] = next;
      return out;
    });
  };
  const drop = (id: string) => {
    setHeld((was) => {
      const { [id]: _, ...rest } = was;
      return rest;
    });
  };

  /** What the list says after a theme's name: edited or not saved, and in use. */
  const marksOf = (entry: Entry): Mark[] => {
    const marks: Mark[] = [];
    if (entry.unsaved) marks.push("not saved");
    else if (changed(entry.id)) marks.push("edited");
    if (entry.id === inUseId) marks.push("in use");
    return marks;
  };

  const select = (id: string) => {
    if (id === current.id) return;
    setSelected(id);
  };

  // The selected row in view inside the list, on opening and as it moves.
  useEffect(() => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>("[data-theme-id]") ?? [];
    const row = [...rows].find((each) => each.dataset.themeId === current.id);
    row?.scrollIntoView?.({ block: "nearest" });
  }, [current.id]);

  // After the dialog's own cleanup, which would have sent the focus to
  // the canvas for want of the row it came from.
  useEffect(() => {
    if (focusing === null) return;
    setFocusing(null);
    const rows = listRef.current?.querySelectorAll<HTMLElement>("[data-theme-id]") ?? [];
    [...rows].find((each) => each.dataset.themeId === focusing)?.focus({ preventScroll: true });
  }, [focusing]);

  const change = (target: Well, color: ColorRef) => {
    if (inUse) {
      if (typeof target === "number") {
        const hex = extendedHex(color);
        if (hex) store.setPaletteColor(target, hex);
      } else store.setDefaultColor(target, color);
      return;
    }
    hold(current.id, withWell(colors, target, color));
  };

  const use = (id: string) => {
    if (id === inUseId) return;
    store.applyTheme(id, held[id]);
    drop(id);
    setSelected(id);
  };

  const saveChanges = (id: string) => {
    if (store.saveThemeColors(id, colorsOf(id))) drop(id);
  };

  /** Save a theme's colours as a new theme, or say why the name will not do. */
  const saveAs = (from: string, typed: string): string | null => {
    const problem = store.themeNameProblem(typed);
    if (problem) return problem;
    const id = store.saveThemeAs(typed, colorsOf(from), from === inUseId);
    // The change goes with the new theme, and the original is as it was saved.
    if (from !== inUseId) drop(from);
    setSelected(id);
    return null;
  };

  const reset = () => {
    if (inUse) store.resetTheme();
    else drop(current.id);
  };

  /** The held changes the window would lose on closing: every theme but the document's. */
  const heldIds = Object.keys(held).filter((id) => id !== inUseId && changed(id));

  const requestClose = () => {
    if (heldIds.length > 0) setAsking({ kind: "close" });
    else onClose();
  };

  /** Save every held change, then close: a built-in theme's as a copy, since it cannot change. */
  const saveAllAndClose = () => {
    for (const id of heldIds) {
      const theme = findTheme(id, prefs.themes);
      if (!theme) continue;
      if (isBuiltInTheme(id)) store.saveThemeAs(`${theme.name} copy`, held[id]!, false);
      else store.saveThemeColors(id, held[id]!);
    }
    onClose();
  };

  const take = (text: string | null, source: ThemeSource) => {
    const result = importThemeText(store, text, source);
    if ("problem" in result) setAsking({ kind: "import", problem: result.problem });
    else setSelected(result.id);
  };

  /** The system's Open dialog on the desktop, which can name the file type; the browser's elsewhere. */
  const fromFile = () => {
    const desktop = typeof window !== "undefined" ? window.asciiPlates : undefined;
    if (!desktop) {
      fileInput.current?.click();
      return;
    }
    void desktop.chooseTheme().then((picked) => {
      if (picked) take(picked.contents, { kind: "file", name: picked.name });
    });
  };

  const takeFile = async (file: File) => {
    take(file.size > MAX_THEME_FILE ? null : await file.text(), { kind: "file", name: file.name });
  };

  const fromClipboard = () => {
    navigator.clipboard
      .readText()
      .then((text) => {
        take(text, { kind: "paste" });
      })
      .catch(() => {
        setAsking({
          kind: "import",
          problem: "Could not read the clipboard. Choose Import… to open the file.",
        });
      });
  };

  /** Rename a theme, or say why the name will not do. */
  const renameTo = (before: string, typed: string): string | null => {
    const name = typed.trim();
    if (name === themeName(before)) return null;
    const problem = store.themeNameProblem(name, before);
    if (problem) return problem;
    if (!store.renameTheme(before, name)) return null;
    const after = userThemeId(name);
    // A held change follows its theme to the new name.
    if (held[before]) {
      setHeld((was) => {
        const { [before]: moved, ...rest } = was;
        return moved ? { ...rest, [after]: moved } : rest;
      });
    }
    setSelected(after);
    return null;
  };

  const list = useRoving(entries.length, Math.max(0, entries.indexOf(current)));
  const wells = useRoving(WELLS.length, WELLS.indexOf(well));

  const row = (entry: Entry, index: number) => {
    const rowColors = colorsOf(entry.id);
    const on = entry.id === current.id;
    const marks = marksOf(entry);
    return (
      <button
        key={entry.id}
        type="button"
        role="option"
        aria-selected={on}
        aria-label={spoken(entry.name, marks)}
        className="themes-row"
        data-theme-id={entry.id}
        {...list.item(index)}
        onFocus={() => {
          list.item(index).onFocus();
          select(entry.id);
        }}
        onClick={(event) => {
          select(entry.id);
          if (event.detail === 2) use(entry.id);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            use(entry.id);
          } else if (event.key === "F2" && !entry.builtIn && !entry.unsaved) {
            event.preventDefault();
            setNaming({ kind: "rename", id: entry.id });
          } else if (
            (event.key === "Delete" || event.key === "Backspace") &&
            !entry.builtIn &&
            !entry.unsaved
          ) {
            event.preventDefault();
            event.stopPropagation();
            setAsking({ kind: "delete", id: entry.id });
          }
        }}
      >
        <span className="themes-row-top">
          <span className="themes-row-name">
            {entry.name}
            {marks.length > 0 ? (
              <span className="hint themes-row-meta">{marked("", marks)}</span>
            ) : null}
          </span>
          <span
            className="themes-chip"
            aria-hidden="true"
            style={{ color: defaultHex(rowColors, "fg"), background: defaultHex(rowColors, "bg") }}
          >
            A
          </span>
        </span>
        <span className="themes-strip" aria-hidden="true">
          {rowColors.palette.map((hex, slot) => (
            <span key={PALETTE_SLOT_NAMES[slot]} style={{ background: hex }} />
          ))}
        </span>
      </button>
    );
  };

  const wellButton = (target: Well, index: number) => {
    const hex = wellHex(colors, target);
    const isWellChanged = saved !== undefined && hex !== wellHex(saved, target);
    const name = wellName(target);
    // Under the hue it is, beside Normal or Bright; the defaults at the end.
    const position =
      typeof target === "number"
        ? { gridRow: target < 8 ? 2 : 3, gridColumn: (target % 8) + 2 }
        : { gridRow: target === "fg" ? 2 : 3, gridColumn: 12 };
    return (
      <button
        key={String(target)}
        type="button"
        className={`swatch themes-well${isWellChanged ? " is-changed" : ""}`}
        aria-label={isWellChanged ? spoken(name, ["edited"]) : name}
        title={isWellChanged ? marked(name, ["edited"]) : name}
        style={{ ...position, background: hex }}
        {...wells.item(index)}
        onFocus={() => {
          wells.item(index).onFocus();
          setWell(target);
        }}
        onClick={() => {
          setWell(target);
          setPicking(target);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          setPicking(target);
        }}
      />
    );
  };

  const builtIn = current.builtIn;
  const canRename = !builtIn && !current.unsaved;
  const canSaveChanges = canRename && isChanged;

  return (
    <>
      <Modal
        title="Theme Editor"
        className="modal-themes"
        onClose={requestClose}
        onSubmit={() => {
          use(current.id);
        }}
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: a drop target for a theme file */}
        <div
          className="themes"
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            event.stopPropagation();
          }}
          onDrop={(event) => {
            const file = event.dataTransfer.files[0];
            if (!file) return;
            event.preventDefault();
            event.stopPropagation();
            void takeFile(file);
          }}
          // A scheme pasted anywhere in the window but the name field is imported.
          onKeyDown={(event) => {
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "v") return;
            if (isTextEntry(event.target)) return;
            event.preventDefault();
            fromClipboard();
          }}
          // Paste from a menu, or by keys the menu took first.
          onPaste={(event) => {
            if (isTextEntry(event.target)) return;
            const text = event.clipboardData.getData("text");
            if (!text) return;
            event.preventDefault();
            take(text, { kind: "paste" });
          }}
        >
          <div className="themes-main">
            <div className="themes-side">
              <div
                ref={listRef}
                className="themes-list well"
                role="listbox"
                aria-label="Themes"
                {...list.group}
              >
                <div className="hint themes-heading">Built-in</div>
                {entries.slice(0, builtInCount).map((entry, i) => row(entry, i))}
                <div className="hint themes-heading">Saved</div>
                {entries.length > builtInCount ? (
                  entries.slice(builtInCount).map((entry, i) => row(entry, builtInCount + i))
                ) : (
                  <div className="hint themes-empty">No saved themes yet</div>
                )}
              </div>
              <button type="button" title="Import a .json color scheme file" onClick={fromFile}>
                Import…
              </button>
              <div className="hint themes-import-hint">
                Or paste ({accelLabel("V")}) or drop a file here
              </div>
              <input
                ref={fileInput}
                type="file"
                accept=".json"
                hidden
                tabIndex={-1}
                aria-hidden="true"
                data-testid="themes-file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void takeFile(file);
                }}
              />
            </div>

            <div className="themes-detail">
              {/* The theme's name heads a group box round all that shows it and acts on it. */}
              <fieldset className="themes-group">
                <legend className="themes-name">Theme: {current.name}</legend>

                {/* Tabs over a sheet holding the preview. */}
                <div className="themes-preview-tabs">
                  <TabStrip
                    tabs={TABS}
                    selected={tab}
                    onSelect={setTab}
                    label="Preview"
                    idPrefix={tabIds}
                  />
                  <div className="tab-body themes-preview-sheet" {...tabSheetProps(tabIds, tab)}>
                    {tab === "json" ? (
                      <JsonPreview name={current.name} colors={colors} />
                    ) : tab === "canvas" ? (
                      <CanvasPreview colors={colors} />
                    ) : (
                      <pre
                        className="themes-preview themes-sample"
                        style={{ background: defaultHex(colors, "bg") }}
                      >
                        {SAMPLE.map((line, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: the sample's lines are fixed
                          <div key={i}>
                            {line.map((run, j) => (
                              // biome-ignore lint/suspicious/noArrayIndexKey: the runs of a fixed line
                              <span key={j} style={sampleStyle(colors, run)}>
                                {run.text}
                              </span>
                            ))}
                          </div>
                        ))}
                      </pre>
                    )}
                  </div>
                </div>

                <div className="themes-wells" {...wells.group}>
                  {PALETTE_SLOT_NAMES.slice(0, 8).map((hue, i) => (
                    <span
                      key={hue}
                      className="hint themes-axis themes-axis-hue"
                      style={{ gridRow: 1, gridColumn: i + 2 }}
                    >
                      {hue}
                    </span>
                  ))}
                  <span className="hint themes-axis" style={{ gridRow: 2, gridColumn: 1 }}>
                    Normal
                  </span>
                  <span className="hint themes-axis" style={{ gridRow: 3, gridColumn: 1 }}>
                    Bright
                  </span>
                  <span className="hint themes-axis" style={{ gridRow: 2, gridColumn: 11 }}>
                    Fg
                  </span>
                  <span className="hint themes-axis" style={{ gridRow: 3, gridColumn: 11 }}>
                    Bg
                  </span>
                  {WELLS.map((target, i) => wellButton(target, i))}
                  {/* In the grid, so it starts where the palette does. */}
                  <span className="hint themes-hint" style={{ gridRow: 4, gridColumn: "2 / -1" }}>
                    Click a color to change it
                  </span>
                </div>

                <div className="themes-actions">
                  <button
                    type="button"
                    disabled={!canSaveChanges}
                    title={
                      builtIn
                        ? "A built-in theme cannot be changed"
                        : isChanged
                          ? "Save the changes to this theme"
                          : "No changes to save"
                    }
                    onClick={() => {
                      saveChanges(current.id);
                    }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    title="Save these colors as a new theme"
                    onClick={() => {
                      setNaming({ kind: "saveAs", id: current.id });
                    }}
                  >
                    Save As…
                  </button>
                  <button
                    type="button"
                    disabled={!isChanged}
                    title={isChanged ? "Undo the changes to this theme" : "No changes to save"}
                    onClick={reset}
                  >
                    Reset
                  </button>
                  <span className="grow" />
                  <button
                    type="button"
                    disabled={!canRename}
                    title={
                      canRename
                        ? "Rename this theme (F2)"
                        : builtIn
                          ? "A built-in theme cannot be renamed"
                          : undefined
                    }
                    onClick={() => {
                      setNaming({ kind: "rename", id: current.id });
                    }}
                  >
                    Rename…
                  </button>
                  <button
                    type="button"
                    title="Save as a .json color scheme file"
                    onClick={() => {
                      void exportTheme(store, { name: current.name, ...colors });
                    }}
                  >
                    Export…
                  </button>
                  <button
                    type="button"
                    disabled={!canRename}
                    title={builtIn ? "A built-in theme cannot be deleted" : "Delete this theme"}
                    onClick={() => {
                      setAsking({ kind: "delete", id: current.id });
                    }}
                  >
                    Delete…
                  </button>
                </div>
              </fieldset>
            </div>
          </div>

          <div className="row modal-actions modal-actions-end">
            <button
              type="submit"
              disabled={inUse}
              title={inUse ? "This document uses this theme" : "Apply this theme to the document"}
            >
              Apply Theme
            </button>
            <button type="button" onClick={requestClose}>
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* Beside the window rather than in it, so their forms are not inside its form. */}
      {picking !== null ? (
        <ColorDialog
          initial={
            typeof picking === "number"
              ? directFromHex(colors.palette[picking]!)!
              : colors.defaultColors[picking]
          }
          current={wellHex(colors, picking)}
          onChoose={(color) => {
            change(picking, color);
            setPicking(null);
          }}
          onClose={() => {
            setPicking(null);
          }}
        />
      ) : null}
      {naming ? (
        <NameDialog
          key={naming.kind}
          title={naming.kind === "rename" ? "Rename Theme" : "Save Theme As"}
          action={naming.kind === "rename" ? "Rename" : "Save"}
          name={
            naming.kind === "rename"
              ? themeName(naming.id)
              : store.freeThemeName(`${themeName(naming.id)} copy`)
          }
          onName={(name) => {
            const problem =
              naming.kind === "rename" ? renameTo(naming.id, name) : saveAs(naming.id, name);
            if (problem === null) setNaming(null);
            return problem;
          }}
          onClose={() => {
            setNaming(null);
          }}
        />
      ) : null}
      {asking ? (
        <Question
          asking={asking}
          name={(id) => entries.find((entry) => entry.id === id)?.name ?? themeName(id)}
          heldCount={heldIds.length}
          heldName={
            heldIds.length === 1 ? (entries.find((e) => e.id === heldIds[0])?.name ?? "") : ""
          }
          onAnswer={(answer) => {
            const was = asking;
            setAsking(null);
            if (answer === "cancel") return;
            if (was.kind === "delete") {
              // The next theme down takes its place, or the one above at the end.
              const at = entries.findIndex((entry) => entry.id === was.id);
              const next = entries[at + 1] ?? entries[at - 1];
              store.deleteTheme(was.id);
              if (next) {
                setSelected(next.id);
                setFocusing(next.id);
              }
            } else if (was.kind === "close") {
              if (answer === "yes") saveAllAndClose();
              else onClose();
            }
          }}
        />
      ) : null}
    </>
  );
}

interface NameDialogProps {
  title: string;
  /** The button that takes the name: Rename, or Save. */
  action: string;
  /** What the field starts as. */
  name: string;
  /** Take the name: null when it was taken, or why it will not do. */
  onName: (name: string) => string | null;
  onClose: () => void;
}

/**
 * A name for a theme, to rename it or to save it as a new one. A refused
 * name leaves the dialog up and says why.
 */
function NameDialog({
  title,
  action,
  name: initialName,
  onName,
  onClose,
}: NameDialogProps): React.ReactElement {
  const [name, setName] = useState(initialName);
  const [problem, setProblem] = useState<string | null>(null);
  const nameId = useId();

  return (
    <Modal
      title={title}
      className="modal-narrow"
      onClose={onClose}
      onSubmit={() => {
        setProblem(onName(name));
      }}
    >
      <div className="row">
        <label className="row-label" htmlFor={nameId}>
          Name
        </label>
        <input
          id={nameId}
          type="text"
          className="grow"
          value={name}
          spellCheck={false}
          // biome-ignore lint/a11y/noAutofocus: the dialog exists to take this name
          autoFocus
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setName(event.target.value);
            setProblem(null);
          }}
        />
      </div>
      {problem ? <p className="modal-note">{problem}</p> : null}
      <div className="row modal-actions">
        <button type="submit" className="grow" disabled={name.trim() === ""}>
          {action}
        </button>
        <button type="button" className="grow" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

interface QuestionProps {
  asking: NonNullable<Asking>;
  name: (id: string) => string;
  heldCount: number;
  heldName: string;
  /** Yes, no (Don't Save, when closing) or cancel. */
  onAnswer: (answer: "yes" | "no" | "cancel") => void;
}

/** The one-line questions the window asks, each over it. */
function Question({
  asking,
  name,
  heldCount,
  heldName,
  onAnswer,
}: QuestionProps): React.ReactElement {
  const cancel = () => {
    onAnswer("cancel");
  };
  if (asking.kind === "import") {
    return (
      <Modal title="Import Theme" onClose={cancel} onSubmit={cancel}>
        <p className="modal-note">{asking.problem}</p>
        <div className="row modal-actions">
          {/* biome-ignore lint/a11y/noAutofocus: the one answer */}
          <button type="submit" className="grow" autoFocus>
            OK
          </button>
        </div>
      </Modal>
    );
  }
  if (asking.kind === "close") {
    const what = heldCount === 1 ? `“${heldName}”` : `${heldCount} themes`;
    return (
      <Modal title="Unsaved Changes" onClose={cancel} onSubmit={() => onAnswer("yes")}>
        <p className="modal-note">Save the changes to {what} before closing?</p>
        <div className="row modal-actions">
          {/* biome-ignore lint/a11y/noAutofocus: saving is the usual answer */}
          <button type="submit" className="grow" autoFocus>
            Save
          </button>
          <button type="button" className="grow" onClick={() => onAnswer("no")}>
            Don't Save
          </button>
          <button type="button" className="grow" onClick={cancel}>
            Cancel
          </button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Delete Theme" onClose={cancel} onSubmit={() => onAnswer("yes")}>
      <p className="modal-note">Delete {`“${name(asking.id)}”`}? This cannot be undone.</p>
      <div className="row modal-actions">
        <button type="submit" className="grow">
          Delete
        </button>
        {/* biome-ignore lint/a11y/noAutofocus: the safe answer is the one under the hand */}
        <button type="button" className="grow" autoFocus onClick={cancel}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

/**
 * The JSON tab: the scheme as it exports, with Copy on it in the top
 * right corner, as far from the side as from the top, and clear of the
 * scrollbar when there is one.
 */
function JsonPreview({ name, colors }: { name: string; colors: ThemeColors }): React.ReactElement {
  const store = useStore();
  const preRef = useRef<HTMLPreElement>(null);
  const [scrollbar, setScrollbar] = useState(0);
  const text = windowsTerminalScheme(name, colors.palette, colors.defaultColors);

  useLayoutEffect(() => {
    const pre = preRef.current;
    // What the width loses to the scrollbar, without the frame's two borders.
    if (pre) setScrollbar(pre.offsetWidth - pre.clientWidth - 2 * pre.clientLeft);
  });

  return (
    <div className="themes-preview-box">
      <pre ref={preRef} className="themes-preview themes-json">
        {text}
      </pre>
      <button
        type="button"
        className="button-compact themes-copy"
        style={{ right: 6 + scrollbar }}
        title="Copy the JSON to the clipboard"
        onClick={() => {
          navigator.clipboard
            .writeText(text)
            .then(() => {
              store.setMessage("Copied");
            })
            .catch(() => {
              store.setMessage("Could not copy to the clipboard");
            });
        }}
      >
        Copy
      </button>
    </div>
  );
}

/**
 * The Canvas tab: the document drawn in the colours shown, fitted on the
 * backdrop with the canvas's edge round it, as the Font Browser opens
 * its picture. It stays fitted: nothing here zooms or pans. Drawn only
 * while the tab is showing, and again only when the colours, the
 * document or the backdrop change.
 */
function CanvasPreview({ colors }: { colors: ThemeColors }): React.ReactElement {
  const store = useStore();
  const { plate, prefs } = useEditor();
  const appearance = useAppearance();
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const metrics = measureCell(plate.font, document.createElement("canvas").getContext("2d"));
    const width = Math.max(1, box.clientWidth);
    const height = Math.max(1, box.clientHeight);
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const shown = { ...plate, palette: [...colors.palette], defaultColors: colors.defaultColors };
    const zoom = fitZoom(plate.width, plate.height, metrics, width, height, FIT_MARGIN);
    sourceRef.current ??= document.createElement("canvas");
    renderThumbnail(ctx, sourceRef.current, {
      plate: shown,
      grid: store.composited(),
      metrics,
      width,
      height,
      pixelRatio: ratio,
      smooth: true,
      view: centerViewport(plate.width, plate.height, metrics, zoom, width, height),
      backdrop: backdropColor(
        appearance,
        prefs.backdrop,
        paperColor({ theme: plateTheme(shown), defaultColors: colors.defaultColors }),
      ),
    });
  }, [store, plate, colors, prefs.backdrop, appearance]);

  return (
    <div className="themes-preview themes-canvas">
      {/* Inside the well's bevel, which a canvas laid over it would cover. */}
      <div ref={boxRef} className="themes-canvas-view">
        <canvas ref={canvasRef} className="themes-canvas-picture" aria-label="Canvas preview" />
      </div>
    </div>
  );
}
