/**
 * The editor store.
 *
 * A plain observable holding one EditorState. Edits that write through to a
 * layer grid do so in place -- copying every grid on each keystroke would be
 * wasteful -- so every mutation bumps `revision`, and views that read the
 * plate re-render on that.
 */

import type { Rect } from "@/core/border";
import { pushRecent } from "@/core/characters";
import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  isExtendedColor,
  isPaletteIndex,
  normalizeHex,
  type Theme,
  toDefaultColor,
} from "@/core/colors";
import {
  cropChangesCanvas,
  framedCanvas,
  fullFrame,
  minCropSize,
  resizeCropFrame,
} from "@/core/crop";
import {
  ATTR_BLINK,
  ATTR_NONE,
  anchorX,
  attrsOf,
  type Cell,
  type CellAttrs,
  cellWidth,
  cloneGrid,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  gridHasAttr,
  isWideCont,
  plainGrid,
  resizeGrid,
  setCell,
} from "@/core/grid";
import {
  beginGroup,
  canRedo,
  canUndo,
  commit,
  commitColors,
  commitRulerMarks,
  commitSplines,
  commitSwatch,
  createHistory,
  endGroup,
  entryPatches,
  type GroupMark,
  type History,
  type HistoryEntry,
  type LayerPatch,
  redo as redoHistory,
  redoLabel,
  type StepPlaces,
  Transaction,
  undo as undoHistory,
  undoLabel,
} from "@/core/history";
import {
  builtInHotkeySetNamed,
  createHotkeySet,
  DEFAULT_HOTKEY_SET_ID,
  findHotkeySet,
  getBinding,
  HOTKEY_KEYS,
  HOTKEY_SETS,
  type HotkeySet,
  isBuiltInHotkeySet,
  sameBindings,
  setBinding,
} from "@/core/hotkeys";
import { cloneLayer, type Layer, type LayerId } from "@/core/layer";
import { clampNib, clampNibSize, type Nib, type NibShape, SINGLE_CELL } from "@/core/nib";
import * as ops from "@/core/ops";
import {
  copySelection,
  DEFAULT_FILL,
  eraseCell,
  eraseSelection,
  type PaintContext,
  type PasteMode,
  paintCell,
  recolorSelection,
  setSelectionAttr,
  showsNothing,
  stampGrid,
} from "@/core/paint";
import {
  activeLayer,
  BACKGROUND_LAYER_ID,
  cloneDefaults,
  contentBounds,
  findLayer,
  MAX_SWATCHES,
  MAX_WIDTH,
  maxHeightFor,
  type Plate,
  type PlateCompositor,
  plateBorderRect,
  plateCompositor,
  plateFromDefaults,
  withTheme,
} from "@/core/plate";
import {
  clampOpacity,
  createReference,
  DEFAULT_REFERENCE_OPACITY,
  fitRect,
  placeReference,
  type ReferenceImage,
  referenceBox,
  referenceRect,
  scaleReference,
  translateReference,
} from "@/core/reference";
import {
  fitRulerMarks,
  type RulerMark,
  rulerMarkNoun,
  sameRulerMark,
  sameRulerMarks,
  withoutRepeats,
} from "@/core/rulerMarks";
import {
  invertSelection as invertCells,
  placeSelection,
  rectSelection,
  resizeSelection,
  type Selection,
  selectAll as selectAllCells,
  selectionFromMask,
  selectionShape,
} from "@/core/selection";
import type { ShapeStyle } from "@/core/shapes";
import {
  cloneSplines,
  createSpline,
  findSpline,
  insertPoint,
  MIN_SPLINE_POINTS,
  movePoint,
  removePoint,
  replaceSpline,
  type Spline,
  type SplineId,
  splinePoint,
} from "@/core/spline";
import { TEXT_STYLES } from "@/core/textStyles";
import { schemeToTheme, type ThemeScheme } from "@/core/themeFiles";
import {
  DEFAULT_THEME_ID,
  findTheme,
  getTheme,
  isBuiltInTheme,
  THEMES,
  type ThemeColors,
  userThemeId,
} from "@/core/themes";
import { ansiToGrid, looksLikeAnsi, textToGrid } from "@/core/transfer";
import { firstGrapheme, graphemeWidth, setAmbiguousWidth, toGraphemes } from "@/core/unicode";
import {
  clampFont,
  clampZoom,
  type FontSpec,
  isGenericFamily,
  type Viewport,
  zoomAt,
} from "@/render/metrics";
import type { Backdrop, CursorStyle } from "@/render/renderer";
import { type PanelSize, restack } from "@/state/panels";
import { loadLibrary, loadPreferences, savePreferences } from "@/state/persistence";
import { clampPreviewHeight, clampPreviewWidth } from "@/state/previewWindow";
import type { TabSession } from "@/state/tabSession";
import {
  type AppearanceSetting,
  type ApplyFlags,
  type AttrDef,
  CANVAS_VIEWS,
  type CanvasView,
  type CharDrag,
  type DockTarget,
  type EditorState,
  type Floating,
  type GuideDivisions,
  type HeldKeys,
  keepsSelection,
  MODIFIER_KEYS,
  type ModifierKey,
  PASTE_HINT,
  type PaintMode,
  type PanelId,
  type Point,
  type Preferences,
  type RulerEdit,
  SPLINE_DRAWING_HINT,
  STAMP_LIFTED_HINT,
  STAMP_LOADED_HINT,
  STAMP_NOTHING_MESSAGE,
  type StampPick,
  stampHold,
  type TextStylesDraft,
  TOOLS,
  type ToolId,
  takesPaintMode,
  toolHint,
  typesText,
  type ViewRequest,
  writesBrushChar,
} from "@/state/types";

type Listener = () => void;

/** The settings Settings shows in the window as they change, before OK: the ones that can be seen. */
export type PreviewedSetting = "appearance" | "backdrop" | "cursorStyle" | "animateBlink";

/** What the brush is loaded with before anything is picked. */
export const DEFAULT_BRUSH_CHAR = "a";

/**
 * The frame the crop tool holds over a plate, and nothing under any other
 * tool.
 *
 * Choosing Crop arms a frame around the whole canvas, which is what puts
 * the handles on the canvas edge the moment the tool is picked up. Every
 * other tool has no frame at all, so nothing else has to ask whether the
 * one on the state is live.
 */
function armedCrop(tool: ToolId, plate: Plate): Rect | null {
  return tool === "crop" ? fullFrame(plate.width, plate.height) : null;
}

/** The plate with a generic font named as `family`; any other font is kept. */
function namedFont(plate: Plate, family: string): Plate {
  if (!isGenericFamily(plate.font.family)) return plate;
  return { ...plate, font: { ...plate.font, family } };
}

/**
 * The font a new plate starts in: the one in Settings, with a generic
 * family put under the face it draws in, once the machine has said.
 */
function defaultFontOf(prefs: Preferences, monospace: string | null): FontSpec {
  const { font } = prefs.newDocument;
  return monospace && isGenericFamily(font.family) ? { ...font, family: monospace } : { ...font };
}

/**
 * A new plate from the defaults in Settings, in `font`. A saved theme that
 * has since been deleted gives way to the default one.
 */
function freshPlate(
  prefs: Preferences,
  font: FontSpec,
  size?: { width: number; height: number },
): Plate {
  const theme = findTheme(prefs.newDocument.themeId, prefs.themes) ?? getTheme(DEFAULT_THEME_ID);
  return plateFromDefaults({ ...prefs.newDocument, font }, theme, size);
}

function initialState(prefs: Preferences, monospace: string | null = null): EditorState {
  const defaultFont = defaultFontOf(prefs, monospace);
  return {
    plate: freshPlate(prefs, defaultFont),
    history: createHistory(),
    revision: 0,
    fileName: "Untitled",
    filePath: null,
    dirty: false,
    tool: "type",
    brush: { char: DEFAULT_BRUSH_CHAR, fg: COLOR_DEFAULT, bg: COLOR_INHERIT, attrs: ATTR_NONE },
    shapeStyle: "fill",
    nib: SINGLE_CELL,
    paintMode: "paint",
    apply: { char: true, fg: true, bg: true, attr: true },
    eraseApply: { char: true, fg: true, bg: true, attr: true },
    pickApply: { char: true, fg: true, bg: true, attr: true },
    fillContiguous: DEFAULT_FILL.contiguous,
    selection: null,
    lastSelection: null,
    floating: null,
    stamp: null,
    stampFromChar: false,
    stampPick: "copy",
    altDown: false,
    cursor: { x: 0, y: 0 },
    cursorShown: false,
    hover: null,
    drag: null,
    crop: null,
    draft: null,
    activeSpline: null,
    splinePointer: null,
    rulerEdit: null,
    rulerSelection: null,
    clipboard: null,
    viewport: { zoom: 1, offsetX: 0, offsetY: 0 },
    viewRequest: { kind: "fit", id: 0 },
    pickerRequest: { char: "", id: 0 },
    lookupBehind: false,
    previewBehind: false,
    frontWindow: "lookup",
    charDrag: null,
    themesOpen: false,
    fontsOpen: false,
    textStylesOpen: false,
    textStylesDraft: { text: "Ascii Plates 1996", styleId: TEXT_STYLES[0]!.id },
    hotkeysOpen: false,
    defaultFont,
    monospaceFamily: monospace,
    prefs,
    docking: null,
    sidebarCollapsed: prefs.collapseSidebar,
    foldedPanels: [],
    pickerShelf: null,
    pickerLarge: false,
    heldKeys: { shift: null, alt: null, accel: null },
    highlight: null,
    message: "",
  };
}

/** Where a document stood when it was written out; see `savePoint`. */
export interface SavePoint {
  step: HistoryEntry | null;
  unrecorded: number;
}

/** A group of steps under way, as `beginGroup` hands it out. */
export interface StepGroup {
  history: History;
  mark: GroupMark;
}

export interface EditorStoreOptions {
  /** Where preferences live. Pass null to keep the store self-contained. */
  storage?: Storage | null;
}

export class EditorStore {
  private readonly storage: Storage | null;
  private state: EditorState;
  private listeners = new Set<Listener>();
  /** The transaction a drag accumulates into, or null between strokes. */
  private pending: Transaction | null = null;
  /** The guides as they stood when a gesture took hold of one. */
  private pendingSplines: Spline[] | null = null;
  /**
   * Where the last brush or eraser stroke ended, for a Shift-press to draw
   * a straight stroke on from. Not part of the document, and forgotten
   * when another is opened.
   */
  strokeEnd: Point | null = null;
  /** Where Shift and the arrows started the selection they are making. */
  private keyAnchor: { anchor: Point; selection: Selection } | null = null;
  /** The canvas on screen, as `setViewMetrics` last gave it. */
  private view: { width: number; height: number; cellWidth: number; cellHeight: number } | null =
    null;
  /**
   * The undo step the document was saved at, null for none, so undoing
   * back to it leaves the document clean again.
   */
  private savedStep: HistoryEntry | null = null;
  /**
   * Changes made outside the history -- the font, the reference image, a
   * swatch -- counted, since none of them can be undone back to the save.
   */
  private unrecorded = 0;
  private savedUnrecorded = 0;
  /** The selection `noteDroppedSelection` last saw, and the last a held block owned. */
  private seenSelection: Selection | null = null;
  private heldSelection: Selection | null = null;
  /** The step and revision `settleDirty` last saw. */
  private seenStep: HistoryEntry | null = null;
  private seenRevision = 0;
  /** Set while a cancelled stroke puts back what it wrote. */
  private reverting = false;
  /** The ambiguous width the clipboard and a held block are laid out at. */
  private heldAmbiguousWidth: 1 | 2;

  constructor(options: EditorStoreOptions = {}) {
    this.storage = options.storage === undefined ? browserStorage() : options.storage;
    this.state = initialState(loadPreferences(this.storage));
    this.heldAmbiguousWidth = this.state.plate.font.ambiguousWidth;
  }

  getState = (): EditorState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** The undo step the document stands at, null at the start. */
  private currentStep(): HistoryEntry | null {
    const { history } = this.state;
    return history.entries[history.position - 1] ?? null;
  }

  /**
   * Work out whether the document differs from its file.
   *
   * A change that moved the history is clean when it lands back on the
   * step the save was made at. A change that did not -- the font, the
   * reference image, a swatch -- cannot be undone, so the document stays
   * changed until the next save. A stroke or a held block in progress has
   * not reached the history yet, and one cancelled puts the cells back, so
   * neither counts.
   */
  private settleDirty(): void {
    const step = this.currentStep();
    const moved = step !== this.seenStep;
    const changed = this.state.revision !== this.seenRevision;
    this.seenStep = step;
    this.seenRevision = this.state.revision;
    if (!moved && !changed) return;
    // A change that leaves the flag alone, such as the reference image
    // taking the name it is kept by, is not counted; one made while the
    // document was already changed is, which errs on the side of asking.
    const quiet = this.pending || this.pendingSplines || this.reverting || !this.state.dirty;
    if (!moved && !quiet) this.unrecorded++;
    if (this.pending || this.pendingSplines) return;
    const dirty = step !== this.savedStep || this.unrecorded !== this.savedUnrecorded;
    if (dirty !== this.state.dirty) this.state = { ...this.state, dirty };
  }

  /**
   * Keep the selection that just went, for Reselect. One a held block
   * owned -- a paste set down or thrown away -- was never a selection
   * anyone made, so it is not kept.
   */
  private noteDroppedSelection(): void {
    const { selection, floating } = this.state;
    const was = this.seenSelection;
    this.seenSelection = selection;
    // The outline round a held block is the block's, not a selection
    // anyone made. Once the block is set down and its outline stays, it
    // is a selection like any other.
    if (floating) this.heldSelection = selection;
    else if (selection) this.heldSelection = null;
    if (!was || selection || was === this.heldSelection) return;
    if (was !== this.state.lastSelection) this.state = { ...this.state, lastSelection: was };
  }

  private emit(): void {
    this.noteDroppedSelection();
    this.settleDirty();
    this.forgetStaleHistoryMessage();
    this.relayHeld();
    // Before anyone looks: how wide an ambiguous character is belongs to
    // the plate on screen, and every width worked out from here on is
    // worked out for it.
    setAmbiguousWidth(this.state.plate.font.ambiguousWidth);
    for (const listener of this.listeners) listener();
  }

  /**
   * Lay the clipboard and a held block out again when the plate's
   * ambiguous width has changed under them, as its layers were.
   *
   * Both are grids laid out at the width they were taken at. Set down at
   * the other one, a character that has become wide lands on the cell
   * beside it and one that has become narrow leaves a continuation with
   * no anchor. Done here rather than where the width is set, so a change
   * by undo, or a plate opened at the other width, is caught as well.
   */
  private relayHeld(): void {
    const width = this.state.plate.font.ambiguousWidth;
    if (width === this.heldAmbiguousWidth) return;
    this.heldAmbiguousWidth = width;
    const { clipboard, floating } = this.state;
    if (!clipboard && !floating) return;
    this.state = {
      ...this.state,
      clipboard: clipboard && ops.relayAmbiguous(clipboard, width).grid,
      floating: floating && { ...floating, grid: ops.relayAmbiguous(floating.grid, width).grid },
    };
  }

  /** Replace part of the state and notify. */
  set(patch: Partial<EditorState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  /** Note that the plate's grids changed in place. */
  touch(patch: Partial<EditorState> = {}): void {
    this.state = { ...this.state, ...patch, revision: this.state.revision + 1, dirty: true };
    this.emit();
  }

  private updatePrefs(patch: Partial<Preferences>): void {
    const saved = { ...this.savedPrefs(), ...patch };
    savePreferences(saved, this.storage, Object.keys(patch) as (keyof Preferences)[]);
    this.showPrefs(saved, Object.keys(patch));
  }

  /**
   * Settings being tried while the dialog is open: what this window shows
   * over the preferences, never saved and never sent to the other
   * windows, until OK keeps them or Cancel drops them.
   */
  private preview: { saved: Preferences; shown: Partial<Preferences> } | null = null;

  /** The preferences as saved, under any settings being tried. */
  private savedPrefs(): Preferences {
    return this.preview?.saved ?? this.state.prefs;
  }

  /**
   * Show `saved`, with the settings being tried over it. A key just
   * saved is no longer being tried: the change that saved it wins.
   */
  private showPrefs(saved: Preferences, changed: readonly string[] = []): void {
    let prefs = saved;
    if (this.preview) {
      const shown = { ...this.preview.shown };
      for (const key of changed) delete shown[key as keyof Preferences];
      this.preview = { saved, shown };
      // Nothing different on show is the saved preferences themselves.
      const differs = Object.entries(shown).some(
        ([key, value]) => saved[key as keyof Preferences] !== value,
      );
      if (differs) prefs = { ...saved, ...shown };
    }
    this.set({ prefs, defaultFont: defaultFontOf(prefs, this.state.monospaceFamily) });
  }

  /**
   * Show settings in this window without keeping them: the General tab of
   * Settings, as its controls change, so the appearance, the backdrop and
   * the cursor can be seen before OK.
   */
  previewSettings(settings: Partial<Pick<Preferences, PreviewedSetting>>): void {
    const saved = this.savedPrefs();
    this.preview = { saved, shown: { ...settings } };
    this.showPrefs(saved);
  }

  /** Put back the preferences as saved: Settings was cancelled. */
  endPreview(): void {
    if (!this.preview) return;
    const { saved } = this.preview;
    this.preview = null;
    this.showPrefs(saved);
  }

  /**
   * Put the preferences back as they were at some earlier moment, and
   * save them. What the agent bridge does to undo a change to them,
   * since they are not on the history.
   */
  restorePreferences(prefs: Preferences): void {
    this.updatePrefs(prefs);
  }

  /**
   * Keep what Settings was left with when OK was pressed.
   *
   * Every window is told, as with the rest of the library. The defaults
   * reach no document already open: only the next new one starts with
   * them.
   */
  applySettings(
    settings: Pick<
      Preferences,
      "newDocument" | "cursorStyle" | "animateBlink" | "appearance" | "backdrop" | "collapseSidebar"
    >,
  ): void {
    this.preview = null;
    this.updatePrefs({ ...settings, newDocument: cloneDefaults(settings.newDocument) });
  }

  /**
   * Take in the library as another window has just saved it: its themes,
   * hotkey sets and shared settings. Not saved back, since it came from
   * storage. Should the hotkey set in use here be one it no longer has,
   * the default is used, as when a set in use is deleted here.
   */
  reloadLibrary(): void {
    const library = loadLibrary(this.storage);
    if (!library) return;
    const prefs = { ...this.savedPrefs(), ...library };
    if (!findHotkeySet(prefs.activeHotkeySetId, prefs.hotkeySets, prefs.hotkeyEdits)) {
      prefs.activeHotkeySetId = DEFAULT_HOTKEY_SET_ID;
    }
    // What is being tried here stays on show over another window's change.
    this.showPrefs(prefs);
  }

  // ---------------------------------------------------------------- context

  context(): PaintContext {
    return {
      plate: this.state.plate,
      layerId: this.state.plate.activeLayerId,
      selection: this.state.selection,
    };
  }

  /**
   * The same context with the selection ignored.
   *
   * For the writes that are deliberately not clipped by it: the cells a
   * move drag sets down have carried the selection with them.
   */
  unclippedContext(): PaintContext {
    return { ...this.context(), selection: null };
  }

  /**
   * Compose the cell a paint writes, honouring the apply flags.
   *
   * The attributes are a part of their own, so a stroke can write them
   * over a picture and leave its characters alone, or write characters
   * and keep the attributes each cell had. Attributes landing on an empty
   * cell are dropped by the grid, since there is nothing for them to
   * apply to.
   */
  brushCell(existing: Cell, mode: PaintMode = this.paintModeInHand()): Cell {
    const { brush, apply } = this.state;
    if (mode === "replace") return this.replacedCell(existing);
    return {
      char: apply.char ? brush.char : existing.char,
      fg: apply.fg ? brush.fg : existing.fg,
      bg: apply.bg ? brush.bg : existing.bg,
      attrs: apply.attr ? brush.attrs : attrsOf(existing),
    };
  }

  /**
   * Compose the cell a Replace stroke writes: the cell as it was,
   * with each of its two colors that is the background color turned to
   * the foreground color, as far as Fg and Bg allow. The character and
   * the attributes are never written.
   *
   * An empty cell's foreground is left alone. Nothing shows it, so
   * recoloring it would make a change that cannot be seen, and its hover
   * ghost would light up cells that are not going to look any different.
   */
  private replacedCell(existing: Cell): Cell {
    const { brush, apply } = this.state;
    const find = brush.bg;
    const paint = brush.fg;
    const fgMatches = apply.fg && existing.char !== EMPTY && existing.fg === find;
    const bgMatches = apply.bg && existing.bg === find;
    return {
      char: existing.char,
      fg: fgMatches ? paint : existing.fg,
      bg: bgMatches ? paint : existing.bg,
      attrs: attrsOf(existing),
    };
  }

  /**
   * The paint mode of the tool in hand: its own when it takes one, and
   * Paint for every other tool, so the fill and the text tool are never
   * caught by a Replace left on for the brush.
   */
  paintModeInHand(): PaintMode {
    return takesPaintMode(this.state.tool) ? this.state.paintMode : "paint";
  }

  /** What undo calls a stroke the tool in hand lays down. */
  strokeLabel(paintLabel: string): string {
    return this.paintModeInHand() === "replace" ? "Replace color" : paintLabel;
  }

  cellAt(x: number, y: number): Cell {
    return getCell(activeLayer(this.state.plate).grid, x, y);
  }

  /**
   * How many columns one mark of the brush takes: two for an emoji.
   *
   * One where the brush is not writing characters at all. A stroke with
   * the character flag off keeps whatever it passes over, so there is no
   * one width to measure, and the narrow block is the honest answer.
   */
  brushSpan(): 1 | 2 {
    if (this.paintModeInHand() === "replace") return 1;
    return this.state.apply.char ? cellWidth(this.state.brush.char) : 1;
  }

  /** Open a transaction against the current plate. */
  transaction(): Transaction {
    return new Transaction(this.state.plate);
  }

  /**
   * Commit a transaction, bumping the revision when it changed anything.
   * A step that moves the cursor or the selection passes where they were
   * and where they went, so undo and redo can take them there too.
   */
  commit(tx: Transaction, label: string, places?: StepPlaces): boolean {
    if (!commit(this.state.history, tx, label, places)) {
      // Nothing changed overall, but cells may still have been written in
      // place and back -- a block lifted and set down where it was -- and
      // the composite made in between, with them gone. Without a new
      // revision it was handed back as it stood, and the cells stayed
      // hidden on the canvas and from the Dropper until something else
      // was written on their rows.
      const rows = tx.takeRows();
      if (rows.size > 0) {
        this.state = { ...this.state, revision: this.state.revision + 1 };
        this.damaged(rows);
        this.emit();
      }
      return false;
    }
    this.state = { ...this.state, revision: this.state.revision + 1, dirty: true };
    this.damaged(tx.takeRows());
    this.emit();
    return true;
  }

  /**
   * Take every step `run` takes as one, under one label.
   *
   * For a run of things that are each a step of their own -- sixteen
   * palette slots, a layer added and then painted on -- and are one thing
   * to whoever asked for them. Returns false when nothing was done. A
   * block in hand is set down first, as before any edit, so that landing
   * is its own step and not part of this one.
   */
  group(label: string, run: () => void): boolean {
    const group = this.beginGroup();
    try {
      run();
    } catch (error) {
      this.endGroup(group, label);
      throw error;
    }
    return this.endGroup(group, label);
  }

  /**
   * Start a group that something other than one call will end: a script
   * that waits on something part-way. Every step taken until `endGroup`
   * or `abandonGroup` is given this back becomes one.
   */
  beginGroup(): StepGroup {
    this.commitFloating();
    const { history } = this.state;
    return { history, mark: beginGroup(history) };
  }

  /** Close a group as one step under `label`. False when it took none. */
  endGroup(group: StepGroup, label: string): boolean {
    // The history the group began in: a document opened inside it
    // starts another, and has nothing of this one's to gather.
    const grouped = endGroup(group.history, group.mark, label);
    // The step on top has a new name, which the Edit menu shows.
    if (grouped) this.emit();
    return grouped;
  }

  /**
   * Close a group and take back everything it did, leaving nothing to
   * redo: what failed half-way is not a step anyone took.
   */
  abandonGroup(group: StepGroup): void {
    if (!endGroup(group.history, group.mark, "")) return;
    const { history } = this.state;
    if (history !== group.history) return;
    this.undo();
    history.entries.length = history.position;
    this.dismissMessage();
  }

  /**
   * Run a one-shot edit inside its own undo step.
   * Returns false when it changed nothing, so a caller can tell a stroke
   * that landed from one a locked layer or a selection refused.
   */
  edit(
    label: string,
    run: (tx: Transaction, ctx: PaintContext) => void,
    places?: StepPlaces,
  ): boolean {
    // Anything that writes to the plate sets a floating block down first.
    // Editing around one would write under cells that are not there yet.
    this.commitFloating();
    const tx = this.transaction();
    run(tx, this.context());
    return this.commit(tx, label, places);
  }

  /**
   * Open a transaction that spans a whole drag, so a stroke lands as one
   * undo step however many cells it crosses.
   */
  beginStroke(): Transaction {
    this.commitFloating();
    this.pending = this.transaction();
    return this.pending;
  }

  /**
   * Lift the selected cells off the layer and hold them.
   *
   * The erase goes into an open stroke transaction that stays open for as
   * long as the block is held, so however many times it is nudged, the
   * lift and the landing are one undo step called Move.
   */
  liftSelection(selection: Selection): void {
    this.finishStroke();
    this.commitFloating();
    const grid = copySelection(this.state.plate, this.state.plate.activeLayerId, selection);
    const tx = this.transaction();
    this.pending = tx;
    eraseSelection(tx, this.context(), selection.bounds);
    this.touch({
      floating: {
        grid,
        at: { x: selection.bounds.x, y: selection.bounds.y },
        shape: selectionShape(selection),
        home: { x: selection.bounds.x, y: selection.bounds.y },
        before: selection,
      },
    });
  }

  /**
   * Set the held block down where it is.
   *
   * Called by everything that would otherwise disturb it: a press outside
   * it, a change of tool, a key that edits, a save. Nulls its own state
   * before writing, so a call that arrives from inside the write -- this
   * goes through `stampGrid`, which goes nowhere near `edit`, but the
   * guard costs nothing -- finds nothing left to do.
   */
  commitFloating(): boolean {
    const floating = this.state.floating;
    if (!floating) return false;
    const tx = this.pending ?? this.transaction();
    this.pending = null;
    this.set({ floating: null });
    stampGrid(
      tx,
      this.unclippedContext(),
      floating.grid,
      floating.at.x,
      floating.at.y,
      this.state.prefs.pasteMode,
    );
    const label = floating.stamp ? "Move cells" : floating.pasted ? "Paste" : "Move selection";
    return this.commit(tx, label, {
      selection: { before: floating.before, after: this.state.selection },
    });
  }

  /**
   * Throw a held block away rather than set it down, which is what Delete
   * and Cut do to one.
   *
   * Setting it down and then clearing it would cost two steps, and would
   * find nothing to clear where the block hangs off the plate: one carried
   * wholly off has no selection at all. A lifted block lands as a hole
   * where it came from, in the step the lift opened; a pasted one was
   * never on the plate, so it simply goes. Returns false with none held.
   */
  deleteFloating(): boolean {
    const floating = this.state.floating;
    if (!floating) return false;
    if (floating.pasted) {
      this.cancelFloating();
      return true;
    }
    const tx = this.pending ?? this.transaction();
    this.pending = null;
    this.set({ floating: null, selection: null });
    this.commit(tx, "Delete selection", { selection: { before: floating.before, after: null } });
    return true;
  }

  /**
   * Put a held block back where it was lifted from, as if it never left.
   * A pasted one was never anywhere, so it goes, and its selection with it.
   */
  cancelFloating(): void {
    const floating = this.state.floating;
    if (!floating) return;
    // The cancel puts the lifted cells back and drops the block; the
    // selection goes back round where they came from, which is where they
    // now are again.
    // Set before the block goes, so both are seen in the one change.
    // Cells the Stamp cut out were held by no selection, and go back to
    // whatever was selected before.
    const selection = floating.stamp
      ? floating.before
      : floating.pasted
        ? null
        : this.floatingSelection(floating, floating.home);
    this.state = { ...this.state, selection };
    this.cancelStroke();
    this.emit();
  }

  /**
   * Carry a held block a few cells, as a drag of it would.
   *
   * Nothing is written: the block lands when it is committed, so however
   * many presses it takes to line it up, the move is one undo step.
   */
  nudgeFloating(dx: number, dy: number): void {
    const floating = this.state.floating;
    if (!floating) return;
    this.carryFloating({ x: floating.at.x + dx, y: floating.at.y + dy });
  }

  /**
   * Carry the selection's cells from the keyboard, lifting them first if
   * they are not already in hand.
   *
   * Enter sets a held block down, but the selection stays round it, and
   * the arrows went on to move the text cursor -- unseen under the
   * selection tools -- while the ants sat still. Setting a block down is
   * not the end of moving it, as it is not with Photoshop's Move tool or
   * in Aseprite: the next arrow picks the cells up again.
   */
  carrySelection(dx: number, dy: number): void {
    const { selection, floating } = this.state;
    if (!floating) {
      if (!selection || !this.canWriteLayer()) return;
      this.liftSelection(selection);
    }
    this.nudgeFloating(dx, dy);
  }

  /**
   * Carry a held block to a new corner, its selection with it. What a drag
   * of it does at each move and a nudge does a few cells at a time.
   */
  carryFloating(at: Point): void {
    const floating = this.state.floating;
    if (!floating || (at.x === floating.at.x && at.y === floating.at.y)) return;
    // The Stamp's cut cells are held by the pointer, not by a selection.
    if (floating.stamp) {
      this.set({ floating: { ...floating, at } });
      return;
    }
    this.set({ floating: { ...floating, at }, selection: this.floatingSelection(floating, at) });
  }

  /**
   * The selection round a held block with its corner at `at`: its whole
   * outline, cut only by the plate's edges where it now sits, so the part
   * that was over an edge comes back as soon as it is carried back on.
   */
  private floatingSelection(floating: Floating, at: Point): Selection | null {
    const { width, height } = this.state.plate;
    return placeSelection(floating.shape, at.x, at.y, width, height);
  }

  /** The open stroke transaction, or null between strokes. */
  stroke(): Transaction | null {
    return this.pending;
  }

  /**
   * Note that an open stroke has written to the grids, and notify.
   *
   * The writes are in place, so without a new revision the flattened plate
   * is handed back from before them, and nothing the stroke lays down shows
   * until it is committed. The document is not marked dirty here: a stroke
   * that changes nothing commits nothing, and should leave it clean.
   */
  strokeWrote(patch: Partial<EditorState> = {}): void {
    this.state = { ...this.state, ...patch, revision: this.state.revision + 1 };
    if (this.pending) this.damaged(this.pending.takeRows());
    this.emit();
  }

  /** Commit the open stroke, reporting whether it changed anything. */
  endStroke(label: string): boolean {
    const tx = this.pending;
    this.pending = null;
    return tx ? this.commit(tx, label) : false;
  }

  /**
   * Close the stroke or the guide edit in hand as the hand coming off
   * would, as an undo step of its own.
   *
   * Called by the release, and by everything that cuts across one -- a
   * change of tool, a paste, another layer taken up. Left open, the stroke
   * goes on writing into a transaction nothing will commit: the cells stay
   * but are on no step, so Undo cannot take them back, and the next
   * Escape on some other drag silently does.
   */
  finishStroke(): void {
    const { drag } = this.state;
    if (drag?.kind === "paint") {
      this.set({ drag: null });
      this.strokeEnd = drag.last;
      const painted = this.endStroke(drag.erasing ? "Erase" : this.strokeLabel("Paint"));
      if (painted && !drag.erasing) this.noteBrushPlaced();
    } else if (drag?.kind === "stamp") {
      this.set({ drag: null });
      this.endStroke("Stamp");
    } else if (drag?.kind === "spline") {
      this.set({ drag: null });
      // A draft is not in the document, so there is nothing to commit for
      // one; everything else closes the step it opened on the press.
      if (drag.label !== "") this.endSplineEdit(drag.label);
    }
  }

  /**
   * Whether a pointer gesture is under way. A block held between drags
   * keeps a transaction open too, but nothing is in hand.
   */
  private gestureOpen(): boolean {
    return (
      this.state.drag !== null ||
      this.pendingSplines !== null ||
      (this.pending !== null && !this.state.floating)
    );
  }

  /** Abandon the open stroke, putting back everything it wrote. */
  cancelStroke(): void {
    const tx = this.pending;
    this.pending = null;
    if (this.state.floating) this.set({ floating: null });
    if (!tx || tx.isEmpty) return;
    tx.revert();
    this.state = { ...this.state, revision: this.state.revision + 1, dirty: true };
    this.damaged(tx.writtenRows);
    this.reverting = true;
    try {
      this.emit();
    } finally {
      this.reverting = false;
    }
  }

  /**
   * Return to a just-launched state, preferences included.
   *
   * `newDocument` deliberately keeps preferences and the viewport, because
   * that is what a person wants from File > New. Tests need the stronger
   * guarantee: one shared store instance backs the whole app, so without
   * this a tool or a brush colour set by one test would leak into the next.
   */
  reset(): void {
    this.pending = null;
    this.pendingSplines = null;
    this.state = initialState(loadPreferences(this.storage));
    this.emit();
  }

  // ------------------------------------------------------------------- file

  newDocument(width?: number, height?: number): void {
    this.pending = null;
    this.pendingSplines = null;
    this.state = {
      ...initialState(this.state.prefs, this.state.monospaceFamily),
      viewport: this.state.viewport,
      sidebarCollapsed: this.state.sidebarCollapsed,
      foldedPanels: this.state.foldedPanels,
      pickerShelf: this.state.pickerShelf,
      pickerLarge: this.state.pickerLarge,
      plate: this.newPlate(
        width !== undefined && height !== undefined ? { width, height } : undefined,
      ),
    };
    this.emit();
  }

  /**
   * A plate as New would start one, from the defaults in Settings. A size
   * given wins over the default one.
   */
  newPlate(size?: { width: number; height: number }): Plate {
    return freshPlate(this.state.prefs, this.state.defaultFont, size);
  }

  openPlate(plate: Plate, fileName: string, filePath: string | null = null): void {
    // Whatever was in hand belonged to the document being replaced.
    this.pending = null;
    this.pendingSplines = null;
    this.strokeEnd = null;
    this.seenSelection = null;
    this.heldSelection = null;
    this.savedStep = null;
    this.seenStep = null;
    this.savedUnrecorded = this.unrecorded;
    // A file saved before the default had a name, or on a machine that
    // could not say, comes in under the name this one knows.
    const { monospaceFamily } = this.state;
    const named = monospaceFamily ? namedFont(plate, monospaceFamily) : plate;
    this.state = {
      ...this.state,
      plate: named,
      history: createHistory(),
      revision: this.state.revision + 1,
      fileName,
      filePath,
      dirty: false,
      selection: null,
      lastSelection: null,
      floating: null,
      cursor: { x: 0, y: 0 },
      cursorShown: false,
      hover: null,
      drag: null,
      crop: armedCrop(this.state.tool, named),
      draft: null,
      activeSpline: null,
      message: `Opened ${fileName}`,
      // A picture that comes with the document is shown, and the switch is
      // off without one, as it is greyed then.
      prefs: { ...this.state.prefs, showReference: named.reference !== null },
    };
    savePreferences(this.state.prefs, this.storage, ["showReference"]);
    // A new history, and nothing changed since the file.
    this.seenRevision = this.state.revision;
    this.emit();
  }

  /**
   * A document brought back from a recovery copy: opened as any plate is,
   * but with its changes still unsaved, since they are not in its file.
   */
  restorePlate(plate: Plate, fileName: string, filePath: string | null, message: string): void {
    this.openPlate(plate, fileName, filePath);
    // Its changes are not in the history, so no undo makes it clean.
    this.unrecorded++;
    this.set({ dirty: true, message });
  }

  /**
   * Put back what the tab was in the middle of before a reload: the
   * session preferences, the tool and how it is set, and the view. The
   * preferences are not saved by it, being the ones that never are.
   */
  restoreSession(session: TabSession): void {
    const { plate } = this.state;
    const { prefs, ...rest } = session;
    this.set({
      ...rest,
      // Hidden before the reload stays hidden, but never on without a
      // picture, whose switch is off and greyed.
      prefs: {
        ...this.state.prefs,
        ...prefs,
        showReference: prefs.showReference && plate.reference !== null,
      },
      cursor: clampPoint(
        { x: Math.round(session.cursor.x), y: Math.round(session.cursor.y) },
        plate,
      ),
      // The canvas would fit a plate just opened; the view put back stands.
      viewRequest: { kind: "hold", id: this.state.viewRequest.id + 1 },
      crop: armedCrop(session.tool, plate),
    });
  }

  /**
   * The plate as a copy of it should be written: with a held block set
   * down where it is. The block is out of the layer until it lands, so a
   * copy of the plate alone has the hole it left and not the cells. The
   * editor's own plate, and the block, are left as they are.
   */
  settledPlate(): Plate {
    const { plate, floating, prefs } = this.state;
    if (!floating) return plate;
    const settled = {
      ...plate,
      layers: plate.layers.map((layer) =>
        layer.id === plate.activeLayerId ? cloneLayer(layer) : layer,
      ),
    };
    stampGrid(
      new Transaction(settled),
      { plate: settled, layerId: settled.activeLayerId, selection: null },
      floating.grid,
      floating.at.x,
      floating.at.y,
      prefs.pasteMode,
    );
    return settled;
  }

  /**
   * Where the document stands, taken when its contents are written out.
   * A save finishes later, and anything changed meanwhile is not in it.
   */
  savePoint(): SavePoint {
    return { step: this.currentStep(), unrecorded: this.unrecorded };
  }

  /** Mark the document saved as it stood at `point`, by default now. */
  markSaved(fileName: string, filePath: string | null, point = this.savePoint()): void {
    this.savedStep = point.step;
    this.savedUnrecorded = point.unrecorded;
    const dirty = this.currentStep() !== point.step || this.unrecorded !== point.unrecorded;
    this.set({ dirty, fileName, filePath, message: `Saved ${fileName}` });
  }

  setMessage(message: string): void {
    this.set({ message });
  }

  /**
   * Scroll part of the canvas into view, as an undo does for the cells
   * it put back.
   */
  reveal(rect: Rect): void {
    this.set({ viewRequest: this.revealRequest(rect) });
  }

  /**
   * Outline part of the canvas, to show where something just happened.
   * Returns the outline's id, for `clearHighlight` to take down that one
   * and no later one.
   */
  showHighlight(rect: Rect): number {
    const id = (this.state.highlight?.id ?? 0) + 1;
    this.set({ highlight: { rect, id } });
    return id;
  }

  clearHighlight(id: number): void {
    if (this.state.highlight?.id === id) this.set({ highlight: null });
  }

  /**
   * Let the footer's message go. A message answers the last thing done, so
   * it lasts only until the next click or key press, rather than standing
   * over the tool's hint long after it stopped meaning anything.
   */
  dismissMessage(): void {
    if (!this.state.message) return;
    this.historyMessage = null;
    this.set({ message: "" });
  }

  // ------------------------------------------------------------------- tool

  /**
   * Choose a tool, dropping anything the last one had in hand.
   *
   * The selection goes unless the tool taken up is one of the two that
   * work on one. It is the result of a gesture rather than a mode the
   * editor sits in, and a marquee left crawling under the eraser is a
   * claim that the next thing erased has something to do with that
   * rectangle. Reaching for a different tool is as plain a statement as
   * there is that the selecting is finished with.
   *
   * Only an outright change of tool does this. The handoffs between Type
   * and Select set the tool and the selection together, each knowing what
   * it means to do with both. The commands that make a selection come at
   * it from the other side, and take up Select first (`holdSelection`).
   */
  setTool(tool: ToolId): void {
    // A stroke still under way lands as it stands: the hand is still
    // down, but the tool it was drawing with has been put away.
    this.finishStroke();
    // Reaching for a tool that cannot hold a selection sets down a block
    // held by one, which is as plain a statement as there is that the
    // move is finished with. The two selection tools and the pan keep it:
    // going from Select to Lasso, or panning to see where it is headed,
    // is not finishing anything.
    // Cut cells the Stamp holds go back where they came from instead: they
    // sit wherever the pointer last was on the canvas, which is not a
    // place anyone chose.
    if (this.state.floating?.stamp) this.cancelFloating();
    else if (!keepsSelection(tool)) this.commitFloating();
    // A path still being drawn is finished rather than thrown away, for
    // the reason a held block is set down: reaching for another tool is
    // as plain a statement as there is that the gesture is over.
    if (tool !== "spline" && this.state.draft) this.finishDraft();
    // A tool that edits a thing shows the thing. Hiding the guides is for
    // looking at the artwork without them, which is something done under
    // another tool; reaching for this one says the opposite.
    if (tool === "spline" && !this.state.prefs.showSplines) {
      this.updatePrefs({ showSplines: true });
    }
    if (tool === "reference" && this.state.plate.reference && !this.state.prefs.showReference) {
      this.updatePrefs({ showReference: true });
    }
    this.set({
      tool,
      drag: null,
      cursorShown: false,
      crop: armedCrop(tool, this.state.plate),
      ...(tool === "spline" ? {} : { activeSpline: null, splinePointer: null }),
      ...(keepsSelection(tool) ? {} : { selection: null }),
      rulerSelection: null,
    });
  }

  /**
   * Take up a tool by hand, from the tool bar or its shortcut, and say how
   * it is used. Said as a message, so it goes at the next click or key
   * press: the hint is for the first few times, and standing in the footer
   * it read as news when it was not.
   */
  chooseTool(tool: ToolId): void {
    this.setTool(tool);
    const def = TOOLS.find((t) => t.id === tool);
    if (def) this.setMessage(toolHint(def, this.paintModeInHand()));
  }

  /**
   * Paint or replace a color with the painting tools. Says the tool's
   * hint in the new mode, as taking up a tool does, since the gesture's
   * meaning is what changed.
   */
  setPaintMode(paintMode: PaintMode): void {
    if (paintMode === this.state.paintMode) return;
    this.set({ paintMode });
    const def = TOOLS.find((t) => t.id === this.state.tool);
    if (def && takesPaintMode(def.id)) this.setMessage(toolHint(def, paintMode));
  }

  setShapeStyle(shapeStyle: ShapeStyle): void {
    this.set({ shapeStyle });
  }

  /** The nib, set whole. The clamps are the only guard. */
  setNib(nib: Nib): void {
    this.set({ nib: clampNib(nib) });
  }

  setNibShape(shape: NibShape): void {
    this.setNib({ ...this.state.nib, shape });
  }

  setNibSize(size: number): void {
    this.set({ nib: { ...this.state.nib, size: clampNibSize(size) } });
  }

  setBrushChar(char: string): void {
    this.set({ brush: { ...this.state.brush, char } });
  }

  /**
   * Load the brush from the picker, and reach for the brush with it.
   *
   * Choosing a character out of the catalogue is a thing you do in order
   * to draw with it, so a tool that would not write it hands over to the
   * one that will. In the eraser, the crop tool or the dropper the click
   * otherwise loaded a brush nothing was about to use, and so appeared to
   * do nothing at all until you noticed the readout had changed. The
   * brush, the line, the shapes and the fill all write the current
   * character, and keep their place.
   *
   * The Text tool keeps its place too, and the click types the character
   * at the cursor, as a character map inserts at the caret: someone
   * typing who reaches for a character wants it in the line, not a brush.
   */
  chooseBrushChar(char: string): void {
    if (typesText(this.state.tool)) {
      this.setBrushChar(char);
      this.typeText(char);
      return;
    }
    this.reachForBrush(char);
  }

  /** Load the brush, and hand a tool that would not write it to the brush. */
  private reachForBrush(char: string): void {
    this.setBrushChar(char);
    if (this.state.tool === "stamp") {
      this.loadStampChar(char);
      return;
    }
    if (!writesBrushChar(this.state.tool)) this.setTool("brush");
  }

  // ------------------------------------------------------------------ stamp

  /** Copy or cut for the Stamp's next pick-up, as its bar's switch says. */
  setStampPick(stampPick: StampPick): void {
    this.set({ stampPick });
  }

  /** Note Alt going down or up on the keyboard, for the Stamp's switch. */
  setAltDown(altDown: boolean): void {
    if (altDown !== this.state.altDown) this.set({ altDown });
  }

  /**
   * Pick up the cells in `rect` of the active layer as the Stamp.
   *
   * Taken by Copy's rule: a wide glyph comes only with both its halves
   * inside, and one the edge cuts through is left where it is, neither
   * copied nor cut. A copy loads the stamp. A cut lifts the cells off the
   * layer and holds them under the pointer, at `pointer`, in a stroke that
   * stays open until a click sets them down, so the cut and the landing
   * are one step. Esc puts them back.
   *
   * A `click` on a glyph that shows nothing is refused, leaving the stamp
   * as it was: under Transparent an empty stamp lands nothing, so the
   * tool would look loaded and do nothing. A drag is always taken, empty
   * or not, since its empty cells keep a block's shape and Over lands
   * them.
   */
  grabStamp(rect: Rect, cut: boolean, pointer: Point, click = false): void {
    const { plate } = this.state;
    const selection = rectSelection(rect, plate.width, plate.height);
    if (!selection) return;
    const grid = copySelection(plate, plate.activeLayerId, selection);
    if (click && gridShowsNothing(grid)) {
      this.setMessage(STAMP_NOTHING_MESSAGE);
      return;
    }
    if (!cut) {
      this.set({ stamp: grid, stampFromChar: false, message: STAMP_LOADED_HINT });
      return;
    }
    if (!this.canWriteLayer()) return;
    this.finishStroke();
    this.commitFloating();
    const tx = this.transaction();
    this.pending = tx;
    eraseSelection(tx, { ...this.context(), selection }, selection.bounds);
    const hold = stampHold(grid.width, grid.height);
    this.strokeWrote({
      stamp: null,
      stampFromChar: false,
      floating: {
        grid,
        at: { x: pointer.x - hold.x, y: pointer.y - hold.y },
        shape: selectionShape(selection),
        home: { x: selection.bounds.x, y: selection.bounds.y },
        before: this.state.selection,
        stamp: true,
      },
      message: STAMP_LIFTED_HINT,
    });
  }

  /**
   * Set the Stamp's cut cells down with their middle on `pointer`, as one
   * step with the cut. The stamp is left empty, so the next click picks
   * up again: a click and a click is a move.
   */
  placeStampCut(pointer: Point): boolean {
    const floating = this.state.floating;
    if (!floating?.stamp) return false;
    const hold = stampHold(floating.grid.width, floating.grid.height);
    this.carryFloating({ x: pointer.x - hold.x, y: pointer.y - hold.y });
    return this.commitFloating();
  }

  /** Empty the Stamp, or put back cut cells it is holding. */
  clearStamp(): void {
    if (this.state.floating?.stamp) {
      this.cancelFloating();
      return;
    }
    if (this.state.stamp) this.set({ stamp: null, stampFromChar: false });
  }

  /**
   * Load the Stamp with one character, in the brush's colors and
   * attributes, as a function key or the Characters panel loads the brush.
   * A character has nowhere on the canvas to be cut from, so on Cut it
   * goes down once, as cut cells do, and the stamp empties
   * (`stampFromChar`).
   */
  private loadStampChar(char: string): void {
    if (this.state.floating?.stamp) this.cancelFloating();
    const { fg, bg, attrs } = this.state.brush;
    const cell = { char, fg, bg, attrs };
    const grid = createGrid(cellWidth(char), 1);
    setCell(grid, 0, 0, cell);
    this.set({ stamp: grid, stampFromChar: true, message: STAMP_LOADED_HINT });
  }

  /** Open the Theme Editor, from the Colors panel or the menu bar. */
  showThemes(): void {
    this.set({ themesOpen: true });
  }

  closeThemes(): void {
    this.set({ themesOpen: false });
  }

  /** Open the Font Browser, from the Document panel or the menu bar. */
  showFonts(): void {
    this.set({ fontsOpen: true });
  }

  closeFonts(): void {
    this.set({ fontsOpen: false });
  }

  /** Open Fancy Text, from Edit ▸ Insert Fancy Text…. */
  showTextStyles(): void {
    this.set({ textStylesOpen: true });
  }

  closeTextStyles(): void {
    this.set({ textStylesOpen: false });
  }

  setTextStylesDraft(patch: Partial<TextStylesDraft>): void {
    this.set({ textStylesDraft: { ...this.state.textStylesDraft, ...patch } });
  }

  /** Open the Hotkey Editor, from the hotkey bar, a key's menu or the menu bar. */
  showHotkeys(): void {
    this.set({ hotkeysOpen: true });
  }

  closeHotkeys(): void {
    this.set({ hotkeysOpen: false });
  }

  /**
   * Ask the character picker to show a character where it lives. The
   * panel opens itself if it is folded. A collapsed sidebar is left
   * collapsed: the picker shows the character when it is next opened.
   */
  revealInPicker(char: string): void {
    this.set({ pickerRequest: { char, id: this.state.pickerRequest.id + 1 } });
  }

  setBrushAttrs(attrs: CellAttrs): void {
    this.set({ brush: { ...this.state.brush, attrs } });
  }

  /**
   * Flip one attribute on the brush, and give the selection the same.
   *
   * The button shows the brush, and what the brush says is what a click
   * makes the selected cells: turning bold on with half of them bold
   * already makes the rest bold, rather than inverting each one.
   */
  toggleAttr(def: AttrDef): void {
    const { brush, selection } = this.state;
    const on = (brush.attrs & def.bit) === 0;
    this.setBrushAttrs(on ? brush.attrs | def.bit : brush.attrs & ~def.bit);
    if (selection) {
      this.edit(on ? def.setLabel : def.clearLabel, (tx, ctx) => {
        setSelectionAttr(tx, ctx, def.bit, on);
      });
    }
  }

  setBrushColor(role: "fg" | "bg", color: ColorRef): void {
    this.set({ brush: { ...this.state.brush, [role]: color } });
  }

  /**
   * Choose a colour, and give the selection the same.
   *
   * What a swatch click and the colour window's OK do, as the attribute
   * switches set the brush and restyle the selection in one click. The
   * dropper, Swap and Reset only load the brush: they set up the next
   * stroke rather than aim at the art.
   */
  pickColor(role: "fg" | "bg", color: ColorRef): void {
    this.setBrushColor(role, color);
    if (this.state.selection) {
      this.edit(role === "fg" ? "Recolor foreground" : "Recolor background", (tx, ctx) => {
        recolorSelection(tx, ctx, role, color);
      });
    }
  }

  /**
   * Exchange the two colours.
   *
   * Not while the background is transparent: there is no such thing as
   * a transparent foreground, so the swap could only be made by changing
   * a colour, and swapping again would not bring it back.
   */
  swapBrushColors(): void {
    const { fg, bg } = this.state.brush;
    if (bg === COLOR_INHERIT) return;
    this.set({ brush: { ...this.state.brush, fg: bg, bg: fg } });
  }

  /** Back to the colours a new brush has: Default on Transparent. */
  resetBrushColors(): void {
    this.set({ brush: { ...this.state.brush, fg: COLOR_DEFAULT, bg: COLOR_INHERIT } });
  }

  /**
   * Keep a colour from outside the palette as a swatch.
   *
   * Called where a colour is chosen afresh -- the dropper, the colour
   * window -- and not where a swatch is clicked. It goes on the end, so
   * no swatch moves under the pointer, and one already there stays where
   * it is. A slot is never kept: it is one click away in the palette.
   * Not an edit: the plate is no dirtier for it, and it is not a step to
   * undo.
   */
  addSwatch(color: ColorRef): void {
    const { plate } = this.state;
    if (!isExtendedColor(color) || plate.swatches.includes(color)) return;
    if (plate.swatches.length >= MAX_SWATCHES) {
      this.setMessage("Swatches are full. Delete one to add this color.");
      return;
    }
    this.set({ plate: { ...plate, swatches: [...plate.swatches, color] } });
  }

  /**
   * Change the colour of one swatch.
   *
   * The cells painted with it keep the colour they have: a swatch is a
   * way back to a colour, not a slot the cells refer to.
   */
  editSwatch(index: number, color: ColorRef): void {
    const { swatches } = this.state.plate;
    const before = swatches[index];
    if (before === undefined || !isExtendedColor(color) || color === before) return;
    if (swatches.includes(color)) {
      this.setMessage("That color is already a swatch");
      return;
    }
    this.commitFloating();
    commitSwatch(this.state.history, "Edit swatch", index, before, color);
    const next = swatches.map((entry, i) => (i === index ? color : entry));
    this.touch({ plate: { ...this.state.plate, swatches: next } });
  }

  deleteSwatch(index: number): void {
    const { swatches } = this.state.plate;
    const before = swatches[index];
    if (before === undefined) return;
    this.commitFloating();
    commitSwatch(this.state.history, "Delete swatch", index, before, null);
    const next = swatches.filter((_, i) => i !== index);
    this.touch({ plate: { ...this.state.plate, swatches: next } });
  }

  /*
   * Any part may be turned off, the last one included. Refusing the last
   * click left a pressed toggle that would not come up, with nothing to
   * say why -- under Type, because of a Char the bar was not showing. A
   * set with nothing on changes nothing, and the bar says so plainly.
   */
  setApply(patch: Partial<ApplyFlags>): void {
    this.set({ apply: { ...this.state.apply, ...patch } });
  }

  setEraseApply(patch: Partial<ApplyFlags>): void {
    this.set({ eraseApply: { ...this.state.eraseApply, ...patch } });
  }

  setPickApply(patch: Partial<ApplyFlags>): void {
    this.set({ pickApply: { ...this.state.pickApply, ...patch } });
  }

  setFillContiguous(fillContiguous: boolean): void {
    this.set({ fillContiguous });
  }

  /**
   * Record a character as used, for the picker's Recent group.
   *
   * Only placing a character counts. Picking one out of the catalogue used
   * to count too, which meant browsing the picker filled Recent with
   * characters that were never drawn with.
   *
   * The list is kept most-recent-first so that the oldest is the one
   * dropped when it is full; the picker sorts it for display.
   */
  notePlaced(char: string): void {
    // Already at the front means the list would come back identical, and a
    // brush stroke should not write preferences out once per painted cell.
    if (char === "" || this.state.prefs.recentChars[0] === char) return;
    this.updatePrefs({ recentChars: pushRecent(this.state.prefs.recentChars, char) });
  }

  /** Record the brush's character, after a stroke that actually wrote it. */
  noteBrushPlaced(): void {
    if (this.state.apply.char && this.paintModeInHand() === "paint") {
      this.notePlaced(this.state.brush.char);
    }
  }

  // ----------------------------------------------------------------- cursor

  /**
   * Move the text cursor, keeping it on the canvas.
   *
   * It used to be held inside the border as well, so the caret could never
   * sit somewhere that silently swallowed every keystroke. Typing in the
   * margin now lands, so the canvas is the only edge left.
   */
  setCursor(x: number, y: number): void {
    this.set({ cursor: clampPoint({ x, y }, this.state.plate) });
  }

  /**
   * Move the text cursor from the keyboard, and scroll it into view.
   *
   * Not `setCursor`, which a click goes through too: a click lands on a
   * cell already in view, and one near the edge would otherwise shift the
   * canvas under the pointer to make room for the margin.
   */
  moveCursorTo(x: number, y: number): void {
    const cursor = clampPoint({ x, y }, this.state.plate);
    this.set({ cursor, cursorShown: true, viewRequest: this.revealRequest(cursorRect(cursor)) });
  }

  moveCursor(dx: number, dy: number): void {
    this.moveCursorTo(this.state.cursor.x + dx, this.state.cursor.y + dy);
  }

  private revealRequest(rect: Rect): ViewRequest {
    return { kind: "reveal", rect, id: this.state.viewRequest.id + 1 };
  }

  /** Report the cell under the pointer, for the coordinate readout. */
  setHover(hover: Point | null): void {
    const current = this.state.hover;
    if (hover === current) return;
    if (hover && current && hover.x === current.x && hover.y === current.y) return;
    this.set({ hover });
  }

  // ------------------------------------------------------------------ edits

  /**
   * Type a string at the cursor, advancing by each grapheme's column width.
   * Newlines return to the column where typing began.
   */
  typeText(text: string): void {
    if (text === "" || !this.canWriteLayer()) return;
    const { plate } = this.state;
    const start = this.state.cursor;
    const startX = start.x;
    let { x, y } = this.state.cursor;

    const tx = this.transaction();
    const ctx = this.context();
    /** The graphemes that really landed, which is what Recent is about. */
    const written: string[] = [];
    for (const g of toGraphemes(text)) {
      if (g === "\n") {
        x = startX;
        y += 1;
        continue;
      }
      const width = graphemeWidth(g);
      if (x + width > plate.width) {
        x = startX;
        y += 1;
      }
      if (y >= plate.height) break;

      const existing = this.cellAt(x, y);
      if (
        paintCell(tx, ctx, x, y, {
          char: g,
          fg: this.state.apply.fg ? this.state.brush.fg : existing.fg,
          bg: this.state.apply.bg ? this.state.brush.bg : existing.bg,
          attrs: this.state.apply.attr ? this.state.brush.attrs : attrsOf(existing),
        })
      ) {
        written.push(g);
      }
      x += width;
    }

    const end = clampPoint({ x, y }, plate);
    this.commit(tx, "Type text", { cursor: { before: start, after: end } });
    this.moveCursorTo(end.x, end.y);

    // The brush keeps its character: typing is writing, not picking one.
    // Oldest first, so the newest ends up at the front of the recents.
    for (const g of written) this.notePlaced(g);
  }

  /** Show a character being dragged out of a list over the plate, or stop. */
  setCharDrag(charDrag: CharDrag | null): void {
    const current = this.state.charDrag;
    if (charDrag === current) return;
    if (
      charDrag &&
      current &&
      charDrag.char === current.char &&
      charDrag.cell?.x === current.cell?.x &&
      charDrag.cell?.y === current.cell?.y
    ) {
      return;
    }
    this.set({ charDrag });
  }

  /**
   * Write a character dropped on the plate, as the brush would write it
   * with that character: in the brush's colours and attributes, each as
   * far as Apply says. Then load the brush with it, as a click on it
   * would, so the next stroke goes on with what was just put down. Not
   * typed again in the Text tool: the drop has put it down already.
   */
  dropChar(char: string, x: number, y: number): void {
    if (!this.canWriteLayer()) return;
    const tx = this.transaction();
    const cell = { ...this.brushCell(this.cellAt(x, y), "paint"), char };
    if (!paintCell(tx, this.context(), x, y, cell)) return;
    this.commit(tx, "Place character");
    this.notePlaced(char);
    this.reachForBrush(char);
  }

  /** Type one grapheme at the cursor, then step past it. */
  typeGrapheme(char: string): void {
    const g = firstGrapheme(char);
    if (g === "") return;
    this.typeText(g);
  }

  /**
   * Whether the active layer takes writes, saying why not when it does not.
   *
   * A hidden layer would take cells nobody can see, and a locked one
   * refuses them cell by cell already, which looks like a tool that does
   * nothing. So the things a person does that write to the layer -- the
   * painting tools, typing, deleting, cutting, pasting, moving a
   * selection -- ask here first. Hidden is said first, since it is what
   * is in front of them.
   */
  canWriteLayer(): boolean {
    const layer = activeLayer(this.state.plate);
    if (layer.visible && !layer.locked) return true;
    this.setMessage(
      layer.visible
        ? `Layer “${layer.name}” is locked. Unlock it to paint on it.`
        : `Layer “${layer.name}” is hidden. Show it to paint on it.`,
    );
    return false;
  }

  backspace(): void {
    if (!this.canWriteLayer()) return;
    const { x, y } = this.state.cursor;
    if (x <= 0) return;
    // Step over both columns when the cell to the left is a wide glyph's tail.
    const step = isWideCont(this.cellAt(x - 1, y).char) ? 2 : 1;
    const target = Math.max(0, x - step);
    this.edit(
      "Backspace",
      (tx, ctx) => {
        eraseCell(tx, ctx, target, y);
      },
      { cursor: { before: { x, y }, after: { x: target, y } } },
    );
    this.moveCursorTo(target, y);
  }

  deleteAtCursor(): void {
    if (!this.canWriteLayer()) return;
    const { x, y } = this.state.cursor;
    this.edit(
      "Delete",
      (tx, ctx) => {
        eraseCell(tx, ctx, x, y);
      },
      { cursor: { before: { x, y }, after: { x, y } } },
    );
  }

  // -------------------------------------------------------------- selection

  /*
   * Choosing a different selection sets a held block down first. The
   * block is held *by* a selection -- it is what the ants are drawn round
   * -- so replacing that selection with another one would leave it
   * floating with nothing to take hold of it by.
   */
  setSelection(selection: Selection | null): void {
    this.commitFloating();
    this.set({ selection });
  }

  /**
   * Take up Select for a selection a command is about to make, unless the
   * tool in hand already keeps one.
   *
   * A selection lasts as long as a tool that holds it, and `setTool`
   * keeps to that by dropping it. Select All under the brush went round
   * `setTool` and left ants crawling under a tool that has neither a
   * click nor a button that clears them. So the command
   * brings the tool with it, the way Paste does and the way a drag under
   * Type does.
   */
  private holdSelection(): void {
    if (!keepsSelection(this.state.tool)) this.setTool("select");
  }

  selectAll(): void {
    this.commitFloating();
    this.holdSelection();
    const { plate } = this.state;
    this.set({ selection: selectAllCells(plate.width, plate.height) });
  }

  /**
   * Shift and an arrow: grow or shrink a selection from the cursor, as a
   * text editor does. The corner the first press started from stays put
   * while the cursor moves, for as long as the selection is the one these
   * keys made; any other selection starts afresh from the cursor.
   */
  extendSelection(dx: number, dy: number): void {
    this.commitFloating();
    const { selection, cursor } = this.state;
    const kept = this.keyAnchor && selection && this.keyAnchor.selection === selection;
    const anchor = kept ? this.keyAnchor!.anchor : cursor;
    this.holdSelection();
    this.moveCursor(dx, dy);
    const to = this.state.cursor;
    const { plate } = this.state;
    const next = rectSelection(
      {
        x: Math.min(anchor.x, to.x),
        y: Math.min(anchor.y, to.y),
        width: Math.abs(to.x - anchor.x) + 1,
        height: Math.abs(to.y - anchor.y) + 1,
      },
      plate.width,
      plate.height,
    );
    this.keyAnchor = next ? { anchor, selection: next } : null;
    this.set({ selection: next });
  }

  /**
   * Whether the selection up is the one Shift and the arrows are making,
   * which they go on growing rather than carrying.
   */
  selectingByKeys(): boolean {
    const { selection } = this.state;
    return selection !== null && this.keyAnchor?.selection === selection;
  }

  /** Bring back the last selection that went away, as Photoshop's Reselect does. */
  reselect(): void {
    const { lastSelection, plate } = this.state;
    if (!lastSelection) return;
    this.commitFloating();
    this.holdSelection();
    this.set({ selection: resizeSelection(lastSelection, plate.width, plate.height) });
  }

  /**
   * Let go of the selection: Esc and Deselect. Under Select and Lasso that
   * goes back to the Text tool, as a click off the selection does, with
   * the cursor left where it was. With nothing selected there is nothing
   * to be finished with, so the tool stays; and so does Pan, which only
   * carries a selection along.
   */
  clearSelection(): void {
    this.commitFloating();
    const { selection, tool } = this.state;
    if (!selection) return;
    if (tool === "select" || tool === "lasso") this.setTool("type");
    else this.set({ selection: null });
  }

  invertSelection(): void {
    this.commitFloating();
    this.holdSelection();
    const { plate, selection } = this.state;
    this.set({ selection: invertCells(selection, plate.width, plate.height) });
  }

  /**
   * Clear the selected cells, and the selection with them, as a text
   * editor does. Cut comes through here, so it deselects too.
   */
  deleteSelection(): void {
    if (this.deleteFloating()) return;
    const { selection } = this.state;
    if (!selection || !this.canWriteLayer()) return;
    this.edit(
      "Delete selection",
      (tx, ctx) => {
        eraseSelection(tx, ctx, selection.bounds);
      },
      { selection: { before: selection, after: null } },
    );
    this.set({ selection: null });
  }

  // -------------------------------------------------------------- clipboard

  /**
   * What Copy and Cut take: the selection, or with the Text tool and
   * nothing selected, the glyph under the cursor -- both cells of a wide one.
   */
  private clipSelection(): Selection | null {
    const { plate, selection, tool, cursor } = this.state;
    if (selection || tool !== "type") return selection;
    const grid = activeLayer(plate).grid;
    const x = anchorX(grid, cursor.x, cursor.y);
    const width = cellWidth(getCell(grid, x, cursor.y).char);
    return rectSelection({ x, y: cursor.y, width, height: 1 }, plate.width, plate.height);
  }

  /** Lift the selection. With nothing selected the clipboard is left alone. */
  copy(): Grid | null {
    // A block in hand is copied as it is held, and stays in hand. Setting
    // it down first, to copy off the plate, cut away whatever hung over
    // the edge, and dropped a block carried wholly off without copying it.
    const { floating } = this.state;
    if (floating) {
      const grid = cloneGrid(floating.grid);
      this.set({ clipboard: grid, message: "Copied selection" });
      return grid;
    }
    const { plate } = this.state;
    const selection = this.clipSelection();
    if (!selection) {
      this.setMessage("Nothing selected");
      return null;
    }
    const grid = copySelection(plate, plate.activeLayerId, selection);
    this.set({ clipboard: grid, message: `Copied ${this.clipSubject()}` });
    return grid;
  }

  cut(): Grid | null {
    if (!this.canWriteLayer()) return null;
    // A block in hand is copied as it is held and then thrown away, which
    // is one step however much of it hangs off the plate.
    if (this.state.floating) {
      const grid = this.copy();
      this.deleteFloating();
      this.setMessage("Cut selection");
      return grid;
    }
    const selection = this.clipSelection();
    const grid = this.copy();
    if (!grid || !selection) return null;
    const subject = this.clipSubject();
    if (this.state.selection) {
      this.deleteSelection();
    } else {
      this.edit("Cut", (tx, ctx) => {
        eraseSelection(tx, ctx, selection.bounds);
      });
    }
    this.setMessage(`Cut ${subject}`);
    return grid;
  }

  /** What Copy and Cut say they took. */
  private clipSubject(): string {
    return this.state.selection ? "selection" : "cell under cursor";
  }

  setClipboard(grid: Grid | null): void {
    this.set({ clipboard: grid });
  }

  setPasteMode(pasteMode: PasteMode): void {
    this.updatePrefs({ pasteMode });
  }

  setCursorStyle(cursorStyle: CursorStyle): void {
    this.updatePrefs({ cursorStyle });
  }

  /**
   * Put the clipboard down at the cursor, or in the middle of the view when
   * the cursor is out of it, or at an explicit position, as a block held
   * over the plate rather than written into it.
   *
   * It can be dragged to where it belongs before it lands, the same way a
   * selection lifted off the layer is moved: Enter or a press elsewhere
   * sets it down, Escape throws it away. Only the selection tools can take
   * hold of a block, so pasting under any other tool picks up Select,
   * which is what Paint has always done.
   */
  paste(at?: Point, grid: Grid | null = this.state.clipboard): void {
    if (!grid || !this.canWriteLayer()) return;
    // The paste holds a transaction open in the place a stroke keeps its
    // own, so a stroke under way lands first.
    this.finishStroke();
    this.commitFloating();
    const target = at ?? this.pasteTarget(grid.width, grid.height);
    // The whole block is its outline, kept whole even where it hangs over
    // the edge; only the selection drawn round it is cut to the plate.
    const shape = selectAllCells(grid.width, grid.height);
    const selection = placeSelection(
      shape,
      target.x,
      target.y,
      this.state.plate.width,
      this.state.plate.height,
    );
    // Nowhere on the plate for it to go: wholly off its edge.
    if (!selection) return;
    if (this.state.tool !== "select" && this.state.tool !== "lasso") this.setTool("select");
    // An empty stroke, held open for as long as the block is, which the
    // landing writes into: the same arrangement a lifted block has, minus
    // the erase.
    this.pending = this.transaction();
    this.set({
      floating: {
        grid,
        at: { x: target.x, y: target.y },
        shape,
        home: { x: target.x, y: target.y },
        pasted: true,
        before: this.state.selection,
      },
      selection,
      // Placing it waits on keys nobody would guess, so say them.
      message: PASTE_HINT,
    });
  }

  /** Paste text from the host clipboard as a grid at the cursor. */
  pasteText(text: string): void {
    if (text === "") return;
    // Text with escapes in it brings its own colours and attributes; plain
    // text takes the brush's.
    const read = looksLikeAnsi(text)
      ? ansiToGrid(text)
      : textToGrid(text, this.state.brush.fg, this.state.brush.bg);
    const grid = this.cutToCanvas(read);
    this.set({ clipboard: grid });
    this.paste();
    this.sayIfCut(read, grid);
  }

  /**
   * Hold text over the canvas as a paste, in the brush's colors, without
   * putting it on the clipboard: what Fancy Text's Place does. What was
   * copied last is still there to paste afterwards.
   */
  placeText(text: string): void {
    if (text === "") return;
    const read = textToGrid(text, this.state.brush.fg, this.state.brush.bg);
    const grid = this.cutToCanvas(read);
    this.paste(undefined, grid);
    this.sayIfCut(read, grid);
  }

  /**
   * A grid cut to the largest canvas, without asking, as it could never
   * land any bigger: a paste is held over the canvas and set down inside it.
   */
  private cutToCanvas(read: Grid): Grid {
    const width = Math.min(read.width, MAX_WIDTH);
    const height = Math.min(read.height, maxHeightFor(width));
    return width < read.width || height < read.height ? resizeGrid(read, width, height) : read;
  }

  private sayIfCut(read: Grid, grid: Grid): void {
    if (grid !== read)
      this.setMessage(
        `Pasted. Cut to ${grid.width} × ${grid.height} from ${read.width} × ${read.height}.`,
      );
  }

  // ---------------------------------------------------------------- history

  /*
   * Undo and redo say in the footer what they took back or put back.
   *
   * The step may be nowhere on screen -- a palette edit, a mask, cells
   * scrolled out of view -- and without a word there is no telling what
   * changed, or whether to press again. The word lasts until the next
   * step is taken, when the tool's hint comes back: by then it describes
   * a history that has moved on.
   */

  undo(): void {
    // Not with the hand down, as in any paint program: the stroke in hand
    // was begun on the cells as they are, and taking a step back from
    // under it leaves it writing over cells it never saw.
    if (this.gestureOpen()) return;
    // Cut cells the Stamp holds have not landed, so there is no step to
    // take back yet: undoing the cut is putting them back.
    if (this.state.floating?.stamp) {
      this.cancelFloating();
      this.dismissMessage();
      return;
    }
    this.commitFloating();
    const label = undoLabel(this.state.history);
    const { history } = this.state;
    const entry = history.entries[history.position - 1];
    const next = undoHistory(history, this.state.plate);
    if (next) this.applyHistoryResult(next, `Undo: ${label}`, entry, "before");
    else this.sayOfHistory("Nothing to undo");
  }

  redo(): void {
    if (this.gestureOpen()) return;
    this.commitFloating();
    const label = redoLabel(this.state.history);
    const { history } = this.state;
    const entry = history.entries[history.position];
    const next = redoHistory(history, this.state.plate);
    if (next) this.applyHistoryResult(next, `Redo: ${label}`, entry, "after");
    else this.sayOfHistory("Nothing to redo");
  }

  /** What the next undo would take back, or null when there is nothing. */
  get undoLabel(): string | null {
    return undoLabel(this.state.history);
  }

  /** What the next redo would put back, or null when there is nothing. */
  get redoLabel(): string | null {
    return redoLabel(this.state.history);
  }

  /**
   * A message about where the history stands, and the step it stands at.
   *
   * The history is written in place, so the step on top is remembered by
   * identity: a new step put on after this is a different object at the
   * top, and that is what `emit` takes as the cue to let the message go.
   */
  private historyMessage: { message: string; top: unknown; position: number } | null = null;

  private sayOfHistory(message: string): void {
    this.markHistoryMessage(message);
    this.set({ message });
  }

  private markHistoryMessage(message: string): void {
    const { entries, position } = this.state.history;
    this.historyMessage = { message, top: entries[position - 1], position };
  }

  /** Let an undo's message go once a new step has been taken. */
  private forgetStaleHistoryMessage(): void {
    const said = this.historyMessage;
    if (!said) return;
    if (this.state.message !== said.message) {
      this.historyMessage = null;
      return;
    }
    const { entries, position } = this.state.history;
    if (position === said.position && entries[position - 1] === said.top) return;
    this.historyMessage = null;
    this.state = { ...this.state, message: "" };
  }

  private applyHistoryResult(
    plate: Plate,
    message: string,
    entry: HistoryEntry | undefined,
    side: "before" | "after",
  ): void {
    // A structural step returns a different plate, which may be a new size.
    const structural = plate !== this.state.plate;
    const places: StepPlaces = entry?.kind === "cells" ? entry : {};
    let selection =
      structural && this.state.selection
        ? resizeSelection(this.state.selection, plate.width, plate.height)
        : this.state.selection;
    // A step that moved the selection takes it back to where it was then,
    // but only under a tool that holds one: any other tool clears it on
    // being chosen, and ants brought back under the brush would clip the
    // next stroke to a rectangle nothing on screen explains.
    if (places.selection && keepsSelection(this.state.tool)) selection = places.selection[side];
    const cursor = places.cursor?.[side];
    // The cells the step wrote, where it wrote nothing else: a step of
    // cells alone, or a group of them, hands back the plate it was given.
    const patches = entry && !structural ? entryPatches(entry) : [];
    const reveal =
      patches.length > 0
        ? stepRect(patches, plate.width, cursor ? cursorRect(cursor) : null)
        : null;
    this.state = {
      ...this.state,
      plate,
      selection,
      // A step typed at the cursor takes it back to where it was then.
      cursor: clampPoint(places.cursor?.[side] ?? this.state.cursor, plate),
      // And the cells it put back are scrolled into view, so an undo has
      // something to show for itself.
      viewRequest: reveal ? this.revealRequest(reveal) : this.state.viewRequest,
      crop: this.nextCrop(plate),
      // The pointer has not moved, but the cell under it has changed; the
      // next move reports the real one.
      hover: null,
      revision: this.state.revision + 1,
      dirty: true,
      message,
    };
    // Cells put back in place touch only their own rows, as a stroke does.
    if (patches.length > 0) {
      const rows = new Set<number>();
      for (const patch of patches) {
        for (const index of patch.indices) rows.add(Math.floor(index / plate.width));
      }
      this.damaged(rows);
    }
    this.markHistoryMessage(message);
    this.emit();
  }

  /**
   * Whether Undo would do anything now: not while a gesture is under way,
   * which `undo` refuses, so the Edit menu greys it out for as long.
   */
  get canUndo(): boolean {
    return canUndo(this.state.history) && !this.gestureOpen();
  }

  get canRedo(): boolean {
    return canRedo(this.state.history) && !this.gestureOpen();
  }

  // -------------------------------------------------------------- structure

  resize(width: number, height: number): void {
    this.restructure(() => ops.resizePlate(this.state.history, this.state.plate, width, height));
  }

  crop(rect: Rect): void {
    this.restructure(() => ops.cropPlate(this.state.history, this.state.plate, rect));
    this.set({ selection: null });
  }

  /**
   * Crop so that an area comes out as the frame's inside: the frame's
   * margin and border are laid round it, and the canvas grows where the
   * area reaches onto the frame or past it. With the frame off, a crop to
   * the area. What Crop to Content and Crop to Selection do.
   */
  cropFramed(area: Rect): void {
    this.crop(framedCanvas(area, this.state.plate));
  }

  /**
   * Document > Crop to Content: cut away the empty rows and columns round
   * the art, as Photoshop's Trim and Aseprite's Autocrop do, and lay the
   * frame round what is left.
   */
  cropToContent(): void {
    const { plate } = this.state;
    const bounds = contentBounds(plate);
    if (!bounds) {
      this.setMessage("No content to crop to");
      return;
    }
    const canvas = framedCanvas(bounds, plate);
    if (!cropChangesCanvas(canvas, plate.width, plate.height)) {
      this.setMessage("The canvas is already cropped to the art");
      return;
    }
    this.crop(canvas);
  }

  /**
   * Document > Replace Default Colors, as one step, to the colours chosen
   * in its dialog. A colour from outside the palette is kept as a swatch,
   * as one picked in the Color dialog is.
   */
  replaceDefaultColors(to: { fg: ColorRef; bg: ColorRef }): void {
    const counts = ops.countDefaultColors(this.state.plate);
    this.recolor(
      (history, plate) => ops.replaceDefaultColors(history, plate, to),
      (n) => `Replaced colors in ${n} cells`,
      "No cells use the default colors",
    );
    if (counts.fg > 0) this.addSwatch(to.fg);
    if (counts.bg > 0) this.addSwatch(to.bg);
  }

  /** Document > Remove Colors, as one step. */
  removeColors(): void {
    this.recolor(ops.removeColors, (n) => `Removed colors from ${n} cells`, "No cells have colors");
  }

  /** Document > Remove Attributes, as one step. */
  removeAttributes(): void {
    this.recolor(
      ops.removeAttributes,
      (n) => `Removed attributes from ${n} cells`,
      "No cells have attributes",
    );
  }

  /**
   * Run a whole-document recolour and say what it did. The count matters
   * most after a conversion, which can change every cell and none of the
   * picture.
   */
  private recolor(
    op: (history: History, plate: Plate) => ops.CellsChanged,
    done: (cells: number) => string,
    nothing: string,
  ): void {
    let cells = 0;
    this.restructure(() => {
      const result = op(this.state.history, this.state.plate);
      cells = result.cells;
      return result.plate;
    });
    this.setMessage(cells > 0 ? done(cells) : nothing);
  }

  /** Document > Clear Canvas: back to an empty sheet, as one step. */
  clearCanvas(): void {
    const before = this.state.plate;
    this.restructure(() => ops.clearPlate(this.state.history, this.state.plate));
    if (this.state.plate === before) {
      this.setMessage("The canvas is already clear");
      return;
    }
    this.set({
      selection: null,
      draft: null,
      activeSpline: null,
      cursor: { x: 0, y: 0 },
      message: "Cleared the canvas",
    });
  }

  /**
   * Put the crop frame back around the whole canvas.
   *
   * The way out of a framing that has gone wrong, and the only one that
   * does not involve another drag: Escape, or Reset on the options bar.
   */
  resetCrop(): void {
    if (!this.state.crop) return;
    this.set({ crop: fullFrame(this.state.plate.width, this.state.plate.height) });
  }

  /**
   * Fit the crop frame round the art, laying the frame round it, as Crop
   * to Content would crop. Fit to content on the options bar: Crop to
   * Content with the edges left to drag before Enter, as GIMP's Auto
   * Shrink does. Not an undo step, since nothing is cropped yet.
   */
  fitCropToContent(): void {
    const { crop, plate } = this.state;
    if (!crop) return;
    const bounds = contentBounds(plate);
    if (!bounds) {
      this.setMessage("No content to crop to");
      return;
    }
    const area = framedCanvas(bounds, plate);
    if (
      area.x === crop.x &&
      area.y === crop.y &&
      area.width === crop.width &&
      area.height === crop.height
    ) {
      this.setMessage("The crop area already fits the art");
      return;
    }
    this.set({ crop: area });
  }

  /**
   * Set the crop frame to a size, keeping its top-left corner where it is.
   * What the options bar's size fields do.
   */
  setCropSize(width: number, height: number): void {
    const { crop, plate } = this.state;
    if (!crop) return;
    this.set({ crop: resizeCropFrame(crop, width, height, minCropSize(plate)) });
  }

  /** Swap in a plate that may be a different size. */
  /**
   * Rebuild the plate, from whatever it is once a held block is down.
   *
   * Cropping, resizing, adding a layer: every one of them is computed
   * from the plate as it stands, and a block in hand is not in the plate
   * yet -- it is held out of it, over a hole. So the block lands first
   * and the new plate is built after, which is why this takes a thunk
   * rather than a plate: a plate passed in would already have been built
   * from the wrong one.
   */
  private restructure(build: () => Plate): void {
    this.commitFloating();
    this.replacePlate(build());
  }

  private restructureShallow(build: () => Plate): void {
    this.commitFloating();
    this.replacePlateShallow(build());
  }

  /**
   * The crop frame after the plate has been rebuilt.
   *
   * Kept where the canvas came out the same size, because the rebuild was
   * about something else -- a layer added, a mask set -- and the framing
   * still means what it meant. Put back around the canvas where the size
   * changed, which is the one thing a frame is measured against: an undone
   * crop leaves a frame describing a plate that is no longer there.
   */
  private nextCrop(plate: Plate): Rect | null {
    if (!this.state.crop) return null;
    const sameSize =
      plate.width === this.state.plate.width && plate.height === this.state.plate.height;
    return sameSize ? this.state.crop : fullFrame(plate.width, plate.height);
  }

  private replacePlate(plate: Plate): void {
    if (plate === this.state.plate) return;
    this.state = {
      ...this.state,
      plate,
      selection: this.state.selection
        ? resizeSelection(this.state.selection, plate.width, plate.height)
        : null,
      cursor: clampPoint(this.state.cursor, plate),
      crop: this.nextCrop(plate),
      hover: null,
      revision: this.state.revision + 1,
      dirty: true,
    };
    this.emit();
  }

  /** Swap in a plate of the same size, leaving cursor and selection alone. */
  private replacePlateShallow(plate: Plate): void {
    if (plate === this.state.plate) return;
    this.touch({ plate });
  }

  // ----------------------------------------------------------------- layers

  addLayer(): void {
    this.restructure(() => ops.addLayer(this.state.history, this.state.plate));
  }

  duplicateLayer(id: LayerId): void {
    this.restructure(() => ops.duplicateLayer(this.state.history, this.state.plate, id));
  }

  removeLayer(id: LayerId): void {
    this.restructure(() => ops.removeLayer(this.state.history, this.state.plate, id));
  }

  moveLayer(id: LayerId, toIndex: number): void {
    this.restructure(() => ops.moveLayer(this.state.history, this.state.plate, id, toIndex));
  }

  mergeLayerDown(id: LayerId): void {
    this.restructure(() => ops.mergeLayerDown(this.state.history, this.state.plate, id));
  }

  setLayerVisible(id: LayerId, visible: boolean): void {
    this.restructureShallow(() => ops.setLayerVisible(this.state.plate, id, visible));
  }

  setLayerLocked(id: LayerId, locked: boolean): void {
    this.restructureShallow(() => ops.setLayerLocked(this.state.plate, id, locked));
  }

  renameLayer(id: LayerId, name: string): void {
    this.restructureShallow(() => ops.renameLayer(this.state.plate, id, name));
  }

  selectLayer(id: LayerId): void {
    // A stroke ends where its layer does, rather than carrying on into
    // another one, which may be hidden.
    if (id !== this.state.plate.activeLayerId) this.finishStroke();
    this.restructureShallow(() => ({ ...this.state.plate, activeLayerId: id }));
  }

  /** Stencil a layer to the current selection. */
  /**
   * Mask a layer to the selection, which the mask then takes the place of.
   * Left behind, the selection was an outline that agreed with the mask
   * only until the mask was inverted. To Selection brings it back.
   */
  maskFromSelection(id: LayerId): void {
    const selection = this.state.selection;
    if (!selection) return;
    this.restructure(() =>
      ops.setLayerMask(this.state.history, this.state.plate, id, selection.mask),
    );
    this.set({ selection: null });
  }

  clearLayerMask(id: LayerId): void {
    this.restructure(() => ops.setLayerMask(this.state.history, this.state.plate, id, null));
  }

  invertLayerMask(id: LayerId): void {
    this.restructure(() => ops.invertLayerMask(this.state.history, this.state.plate, id));
  }

  setLayerMaskEnabled(id: LayerId, enabled: boolean): void {
    this.restructureShallow(() => ops.setLayerMaskEnabled(this.state.plate, id, enabled));
  }

  /** Select the cells a layer's stencil lets through. */
  selectLayerMask(id: LayerId): void {
    const layer = findLayer(this.state.plate, id);
    if (!layer?.mask) return;
    this.holdSelection();
    this.set({
      selection: selectionFromMask(
        layer.mask.slice(),
        this.state.plate.width,
        this.state.plate.height,
      ),
    });
  }

  // ------------------------------------------------------------------ plate

  /** Give the plate a frame, or take it away, keeping its settings either way. */
  setFrameEnabled(enabled: boolean): void {
    this.restructureShallow(() => ({
      ...this.state.plate,
      frame: { ...this.state.plate.frame, enabled },
    }));
  }

  /** Hide the art on the frame, or let it show; nothing is erased either way. */
  setFrameMasked(masked: boolean): void {
    this.restructureShallow(() => ({
      ...this.state.plate,
      frame: { ...this.state.plate.frame, masked },
    }));
  }

  /** Pick the rule the border is drawn with, or BORDER_NONE_ID for none. */
  setBorderStyle(border: string): void {
    this.restructureShallow(() => ({
      ...this.state.plate,
      frame: { ...this.state.plate.frame, border },
    }));
  }

  setMargin(axis: "x" | "y", value: number): void {
    this.restructureShallow(() => ({
      ...this.state.plate,
      frame: {
        ...this.state.plate.frame,
        inset: { ...this.state.plate.frame.inset, [axis]: Math.max(0, Math.round(value)) },
      },
    }));
  }

  /**
   * Back to the border, margin and mask a new plate starts with. Whether the frame is on, and its title and caption, are left as
   * they are: the one is the panel's switch, and the others are words.
   */
  resetFrame(): void {
    const { border, inset, masked } = this.state.prefs.newDocument.frame;
    this.restructureShallow(() => ({
      ...this.state.plate,
      frame: { ...this.state.plate.frame, border, masked, inset: { ...inset } },
    }));
  }

  setTextBlock(which: "title" | "caption", text: string): void {
    this.restructureShallow(() => ({ ...this.state.plate, [which]: { text } }));
  }

  /**
   * Change the theme, and set the default colours to the theme's own pair.
   *
   * A theme is a palette plus a starting paper and ink. Setting the
   * default colours here is what lets a plate drawn in Default flip from
   * black-on-white to light-on-dark by choosing VGA. Default colours that
   * had been customised are overwritten; that is the price of their not
   * having a "follows the theme" state of their own, and it is paid
   * rarely.
   */
  setTheme(themeId: string): void {
    this.applyTheme(themeId);
  }

  /**
   * Put a theme in the document, in the colours given or else its saved
   * ones, as one undo step. The Theme Editor passes the colours it has
   * been changing, so a theme can be tried out before it is saved.
   */
  applyTheme(themeId: string, colors?: ThemeColors): void {
    const theme = findTheme(themeId, this.state.prefs.themes);
    if (!theme) return;
    const chosen = colors ?? theme;
    this.editColors("Change theme", (plate) =>
      withTheme(plate, {
        ...theme,
        palette: chosen.palette,
        defaultColors: chosen.defaultColors,
      }),
    );
  }

  /**
   * Change the plate's colours as one undo step.
   *
   * Through the history, unlike the Background's other settings: a
   * palette is sixteen choices made one at a time, and choosing a theme
   * over them throws all sixteen away at once.
   */
  private editColors(label: string, build: (plate: Plate) => Plate): boolean {
    this.commitFloating();
    const before = this.state.plate;
    const after = build(before);
    if (!commitColors(this.state.history, label, before, after)) return false;
    this.touch({ plate: after });
    return true;
  }

  /** Change what one palette slot looks like, on this plate only. */
  setPaletteColor(slot: number, color: string): void {
    const hex = normalizeHex(color);
    if (hex === null || !isPaletteIndex(slot)) return;
    this.editColors("Edit color", (plate) => ({
      ...plate,
      palette: plate.palette.map((entry, i) => (i === slot ? hex : entry)),
    }));
  }

  /**
   * Put the palette and the default colours back to the theme the plate
   * names, as an undo step like any change of theme.
   */
  resetTheme(): void {
    const theme = findTheme(this.state.plate.themeId, this.state.prefs.themes);
    if (!theme) return;
    if (this.editColors("Reset theme", (plate) => withTheme(plate, theme)))
      this.setMessage("Theme reset");
  }

  /**
   * Why a theme may not take this name, or null when it may. The theme
   * being renamed, if any, does not count against its own name. An empty
   * name has no message: it is not a name, and is simply not taken.
   */
  themeNameProblem(name: string, renaming?: string): string | null {
    const trimmed = name.trim();
    if (trimmed === "") return null;
    const taken = trimmed.toLowerCase();
    const id = userThemeId(trimmed);
    const clash =
      THEMES.some((theme) => theme.name.toLowerCase() === taken) ||
      this.state.prefs.themes.some(
        (entry) => entry.id !== renaming && (entry.id === id || entry.name.toLowerCase() === taken),
      );
    return clash ? `A theme named ${trimmed} already exists. Choose another name.` : null;
  }

  /**
   * A name no theme has yet: the one given, or failing that the first of
   * it followed by 2, 3 and on. "Dracula copy", then "Dracula copy 2".
   */
  freeThemeName(stem: string): string {
    const base = stem.trim() || "Imported Theme";
    let name = base;
    for (let n = 2; this.themeNameProblem(name) !== null; n++) name = `${base} ${n}`;
    return name;
  }

  /**
   * Save colours as a new theme, named from the stem under a name no theme
   * has. With `use`, the document moves to the new theme too, as an undo
   * step: Save as New from the theme the document uses. Without it, the
   * theme is added and nothing else changes. Returns the new theme's id.
   */
  saveThemeAs(stem: string, colors: ThemeColors, use: boolean): string {
    const name = this.freeThemeName(stem);
    const theme: Theme = {
      id: userThemeId(name),
      name,
      palette: [...colors.palette],
      defaultColors: { ...colors.defaultColors },
    };
    this.updatePrefs({ themes: [...this.state.prefs.themes, theme] });
    if (use) this.editColors("Save theme", (plate) => ({ ...plate, themeId: theme.id }));
    this.setMessage(`Saved theme ${name}`);
    return theme.id;
  }

  /**
   * Add a theme read from a terminal's theme file, under its own name or
   * the next free one, without putting it in the document: the Theme
   * Browser shows it, selected, to be looked at, renamed or used. Returns
   * the new theme's id.
   */
  addTheme(scheme: ThemeScheme, stem: string): string {
    const theme = schemeToTheme(scheme, this.freeThemeName(stem));
    this.updatePrefs({ themes: [...this.state.prefs.themes, theme] });
    this.setMessage(`Imported theme ${theme.name}`);
    return theme.id;
  }

  /**
   * Save colours over a saved theme: Save Changes, for the theme the
   * document uses or one the Theme Editor has been changing. Not for a
   * built-in theme, nor one this machine does not have.
   */
  saveThemeColors(themeId: string, colors: ThemeColors): boolean {
    const { prefs } = this.state;
    const saved = prefs.themes.find((entry) => entry.id === themeId);
    if (!saved) return false;
    const theme: Theme = {
      ...saved,
      palette: [...colors.palette],
      defaultColors: { fg: colors.defaultColors.fg, bg: colors.defaultColors.bg },
    };
    this.updatePrefs({
      themes: prefs.themes.map((entry) => (entry.id === theme.id ? theme : entry)),
    });
    this.setMessage(`Saved theme ${theme.name}`);
    return true;
  }

  /**
   * Give a saved theme a new name, keeping its place in the list.
   *
   * Refused for a built-in name or the name of another saved theme, for
   * the same reason Save refuses a built-in one. The open plate follows
   * the theme to its new name; that is not an undo step, as renaming is
   * a change to the list of themes rather than to the plate's colours.
   * Other plates that named it read as not saved, as after a delete.
   */
  renameTheme(themeId: string, name: string): boolean {
    const trimmed = name.trim();
    if (trimmed === "") return false;
    const { plate, prefs } = this.state;
    const theme = prefs.themes.find((entry) => entry.id === themeId);
    if (!theme) return false;
    const id = userThemeId(trimmed);
    if (id === themeId) return true;
    const problem = this.themeNameProblem(trimmed, themeId);
    if (problem) {
      this.setMessage(problem);
      return false;
    }
    this.updatePrefs({
      themes: prefs.themes.map((entry) =>
        entry.id === themeId ? { ...entry, id, name: trimmed } : entry,
      ),
    });
    if (plate.themeId === themeId) this.touch({ plate: { ...plate, themeId: id } });
    this.setMessage(`Renamed theme ${theme.name} to ${trimmed}`);
    return true;
  }

  /**
   * Remove a saved theme. The open plate, if it names it, goes back to the
   * default theme rather than keeping colours that no longer belong to
   * anything in the list; that is an undo step like any change of theme.
   * Other plates keep their own copy of the colours.
   */
  deleteTheme(themeId: string): void {
    if (isBuiltInTheme(themeId)) return;
    const { themes } = this.state.prefs;
    const theme = themes.find((entry) => entry.id === themeId);
    if (!theme) return;
    this.updatePrefs({ themes: themes.filter((entry) => entry.id !== themeId) });
    if (this.state.plate.themeId === themeId) this.setTheme(DEFAULT_THEME_ID);
    this.setMessage(`Deleted theme ${theme.name}`);
  }

  /**
   * Set a default colour: the paper (bg) or the ink (fg). A colour of its
   * own, never Default or Transparent; a slot is copied as the colour it
   * holds, since a default colour is never tied to the palette.
   *
   * A colour step like a palette edit: the pair is half of what a theme
   * saves, so it undoes with the palette rather than with the art.
   */
  setDefaultColor(role: "fg" | "bg", color: ColorRef): void {
    const own = toDefaultColor(color, this.state.plate.palette);
    if (own === null) return;
    this.editColors("Change default color", (plate) => ({
      ...plate,
      defaultColors: { ...plate.defaultColors, [role]: own },
    }));
  }

  /**
   * Show or hide the Background: the paper, the border and the lettering,
   * together. Hidden, the art stands on a checker, which is how you see
   * which cells it has and has not painted.
   */
  setBackgroundVisible(visible: boolean): void {
    this.restructureShallow(() =>
      ops.setLayerVisible(this.state.plate, BACKGROUND_LAYER_ID, visible),
    );
  }

  /** Show one layer alone -- or, if it already is, bring the others back. */
  soloLayer(id: LayerId): void {
    this.restructureShallow(() => ops.soloLayer(this.state.plate, id));
  }

  // ------------------------------------------------------------------- view

  setViewport(viewport: Viewport): void {
    this.set({ viewport: { ...viewport, zoom: clampZoom(viewport.zoom) } });
  }

  zoomAround(zoom: number, px: number, py: number): void {
    this.set({ viewport: zoomAt(this.state.viewport, zoom, px, py) });
  }

  /**
   * Note how big the canvas is on screen and how big a cell is at 100%,
   * which only the canvas view can measure. The keyboard's zoom turns
   * about the middle of it, and a paste is put where it can be seen.
   */
  setViewMetrics(width: number, height: number, cellWidth: number, cellHeight: number): void {
    this.view = width > 0 && height > 0 ? { width, height, cellWidth, cellHeight } : null;
  }

  /**
   * Set the zoom outright, about the middle of the view, so what is in
   * the middle stays there. Without a view to measure, about the corner.
   */
  setZoom(zoom: number): void {
    const { view } = this;
    if (view) {
      this.zoomAround(zoom, view.width / 2, view.height / 2);
      return;
    }
    const { viewport } = this.state;
    this.set({ viewport: { ...viewport, zoom: clampZoom(zoom) } });
  }

  /**
   * Where a block of the given size is pasted: at the cursor when the
   * cursor is in view, and otherwise in the middle of the view, so it is
   * never set down somewhere it cannot be seen to be moved.
   */
  private pasteTarget(width: number, height: number): Point {
    const { cursor, viewport, plate } = this.state;
    const { view } = this;
    if (!view) return cursor;
    const cw = view.cellWidth * viewport.zoom;
    const ch = view.cellHeight * viewport.zoom;
    const left = -viewport.offsetX / cw;
    const top = -viewport.offsetY / ch;
    const across = view.width / cw;
    const down = view.height / ch;
    const seen =
      cursor.x >= left &&
      cursor.x + 1 <= left + across &&
      cursor.y >= top &&
      cursor.y + 1 <= top + down;
    if (seen) return cursor;
    const x = Math.round(left + (across - width) / 2);
    const y = Math.round(top + (down - height) / 2);
    return {
      x: Math.max(0, Math.min(x, plate.width - width)),
      y: Math.max(0, Math.min(y, plate.height - height)),
    };
  }

  /** Ask the canvas to fit the whole plate in view. */
  requestFit(): void {
    this.set({ viewRequest: { kind: "fit", id: this.state.viewRequest.id + 1 } });
  }

  /** Step the zoom by a factor, about the centre of whatever is in view. */
  zoomBy(factor: number): void {
    this.setZoom(this.state.viewport.zoom * factor);
  }

  panBy(dx: number, dy: number): void {
    const { viewport } = this.state;
    this.set({
      viewport: { ...viewport, offsetX: viewport.offsetX + dx, offsetY: viewport.offsetY + dy },
    });
  }

  /**
   * Change the plate's font.
   *
   * The plate's, not the default's: the font is part of the document,
   * because the plate's proportions are the font's. Not an undo step,
   * like the theme -- a view-level choice that is trivial to change back.
   */
  setFont(patch: Partial<FontSpec>): void {
    // The ambiguous width is the one part of the font that moves the art,
    // so it only changes through setAmbiguousWidth, which moves it too.
    const { ambiguousWidth } = this.state.plate.font;
    this.restructureShallow(() => ({
      ...this.state.plate,
      font: clampFont({ ...this.state.plate.font, ...patch, ambiguousWidth }),
    }));
  }

  /**
   * How many columns an ambiguous character takes on this plate, with the
   * art laid out again to match. An undo step, since it moves characters.
   */
  setAmbiguousWidth(width: 1 | 2): void {
    this.restructure(() => ops.setAmbiguousWidth(this.state.history, this.state.plate, width));
  }

  /** Back to the font a new plate starts with. */
  resetFont(): void {
    this.setFont(this.state.defaultFont);
    this.setAmbiguousWidth(this.state.defaultFont.ambiguousWidth);
  }

  /**
   * Put a real name to the default font, once the machine has said which
   * face the generic `monospace` draws in.
   *
   * The default and an untouched plate both hold the keyword at launch,
   * and both take the name; a plate that names a family already is left
   * alone. Naming the plate's font is not an edit -- the plate draws
   * exactly as before -- so it neither dirties the document nor goes on
   * the undo stack.
   */
  resolveDefaultFont(family: string): void {
    const { prefs, plate, revision } = this.state;
    const named = namedFont(plate, family);
    this.set({
      monospaceFamily: family,
      defaultFont: defaultFontOf(prefs, family),
      plate: named,
      revision: named === plate ? revision : revision + 1,
    });
  }

  /** The skin tone the picker shows emoji in; null for the default. */
  setSkinTone(skinTone: number | null): void {
    this.updatePrefs({ skinTone });
  }

  toggleGrid(): void {
    this.updatePrefs({ showGrid: !this.state.prefs.showGrid });
  }

  toggleGuides(): void {
    this.updatePrefs({ showGuides: !this.state.prefs.showGuides });
  }

  /** Divide the guides into this many parts, and show them: choosing a division is asking to see it. */
  setGuideDivisions(guideDivisions: GuideDivisions): void {
    this.updatePrefs({ guideDivisions, showGuides: true });
  }

  toggleMask(): void {
    this.updatePrefs({ showMask: !this.state.prefs.showMask });
  }

  setCanvasView(canvasView: CanvasView): void {
    this.updatePrefs({ canvasView });
  }

  /** Appearance in Settings: the system's, light or dark. */
  setAppearance(appearance: AppearanceSetting): void {
    this.updatePrefs({ appearance });
  }

  /** Backdrop in Settings: the canvas's, dark or light. */
  setBackdrop(backdrop: Backdrop): void {
    this.updatePrefs({ backdrop });
  }

  /**
   * The other of light and dark from the one `shown`, fixed, so a press
   * always changes the window, under the system's setting too.
   */
  nextAppearance(shown: "light" | "dark"): void {
    this.setAppearance(shown === "dark" ? "light" : "dark");
  }

  /** The view after the one shown, round from Plaintext to Color. */
  nextCanvasView(): void {
    const at = CANVAS_VIEWS.indexOf(this.state.prefs.canvasView);
    this.setCanvasView(CANVAS_VIEWS[(at + 1) % CANVAS_VIEWS.length]!);
  }

  toggleSplines(): void {
    this.updatePrefs({ showSplines: !this.state.prefs.showSplines });
  }

  /** Nothing without a picture: the switch is off and greyed then. */
  toggleReference(): void {
    if (!this.state.plate.reference) return;
    this.updatePrefs({ showReference: !this.state.prefs.showReference });
  }

  togglePreview(): void {
    if (!this.state.prefs.showPreview) this.raisePreview();
    this.updatePrefs({ showPreview: !this.state.prefs.showPreview });
  }

  toggleLookup(): void {
    if (!this.state.prefs.showLookup) this.raiseLookup();
    this.updatePrefs({ showLookup: !this.state.prefs.showLookup });
  }

  /** Bring the Character Lookup window in front of the floating panels. */
  raiseLookup(): void {
    if (this.state.lookupBehind || this.state.frontWindow !== "lookup") {
      this.set({ lookupBehind: false, frontWindow: "lookup" });
    }
  }

  /** Bring the preview window in front of the floating panels and Character Lookup. */
  raisePreview(): void {
    if (this.state.previewBehind || this.state.frontWindow !== "preview") {
      this.set({ previewBehind: false, frontWindow: "preview" });
    }
  }

  /** Move the Character Lookup window, which is kept for next time. */
  moveLookup(x: number, y: number): void {
    this.updatePrefs({ lookupPosition: { x: Math.round(x), y: Math.round(y) } });
  }

  /** A pen has touched the canvas: from now on it draws and fingers pan. */
  noticePen(): void {
    if (!this.state.prefs.penSeen) this.updatePrefs({ penSeen: true });
  }

  toggleBlinkAnimation(): void {
    this.updatePrefs({ animateBlink: !this.state.prefs.animateBlink });
  }

  /**
   * Put the preview where it was let go, and at the size it was given
   * when it was resized rather than moved. Called once when a move or a
   * resize is let go rather than on every step of one, since each call
   * writes the preferences out.
   */
  movePreview(x: number, y: number, size?: { width: number; height: number }): void {
    this.updatePrefs({
      previewPosition: { x: Math.round(x), y: Math.round(y) },
      ...(size
        ? {
            previewWidth: clampPreviewWidth(size.width),
            previewHeight: clampPreviewHeight(size.height),
          }
        : {}),
    });
  }

  togglePreviewSmooth(): void {
    this.updatePrefs({ previewSmooth: !this.state.prefs.previewSmooth });
  }

  /** Mirror the preview left to right ("h") or top to bottom ("v"), or put it back. */
  togglePreviewFlip(axis: "h" | "v"): void {
    const { prefs } = this.state;
    this.updatePrefs(
      axis === "h" ? { previewFlipH: !prefs.previewFlipH } : { previewFlipV: !prefs.previewFlipV },
    );
  }

  // ---------------------------------------------------------------- splines

  /**
   * The guide with that id, whether it is on the plate or still a draft.
   *
   * Every gesture works the same way on either, so everything below goes
   * through this pair rather than asking which it is.
   */
  private splineById(id: SplineId): Spline | null {
    if (this.state.draft?.id === id) return this.state.draft;
    return findSpline(this.state.plate.splines, id) ?? null;
  }

  /** Put a guide back where it came from. */
  private putSpline(next: Spline): void {
    if (this.state.draft?.id === next.id) {
      // A draft is not in the document, so writing to one does not dirty it.
      this.set({ draft: next });
      return;
    }
    this.writeSplines(replaceSpline(this.state.plate.splines, next));
  }

  private writeSplines(splines: Spline[]): void {
    this.touch({ plate: { ...this.state.plate, splines } });
  }

  /** The guide the options bar and the keyboard are about, or null. */
  targetSpline(): Spline | null {
    if (this.state.draft) return this.state.draft;
    const active = this.state.activeSpline;
    return active ? this.splineById(active.id) : null;
  }

  /**
   * Where the pointer is, to the pixel.
   *
   * Set on every move while the Spline tool is live, so it is deduped
   * here rather than at the call: an unchanged position would redraw the
   * canvas for nothing.
   */
  setSplinePointer(point: Point | null): void {
    const current = this.state.splinePointer;
    if (point === current) return;
    if (point && current && point.x === current.x && point.y === current.y) return;
    this.set({ splinePointer: point });
  }

  selectSpline(id: SplineId | null, point: number | null = null): void {
    this.set({ activeSpline: id === null ? null : { id, point } });
  }

  /**
   * Change the guides as one undo step.
   *
   * `edit` is given a copy to work on and hands back the list to keep, or
   * null to leave everything as it was.
   */
  editSplines(label: string, edit: (splines: Spline[]) => Spline[] | null): boolean {
    const before = this.state.plate.splines;
    const after = edit(cloneSplines(before));
    if (!after) return false;
    if (!commitSplines(this.state.history, label, before, after)) return false;
    this.writeSplines(after);
    return true;
  }

  /**
   * Take hold of the guides for the length of a gesture.
   *
   * The same shape as a stroke: the list as it stood is held here, the
   * drag writes through to the plate so the curve follows the pointer,
   * and the whole gesture commits as one step when the hand comes off.
   */
  beginSplineEdit(): void {
    this.pendingSplines = cloneSplines(this.state.plate.splines);
  }

  endSplineEdit(label: string): boolean {
    const before = this.pendingSplines;
    this.pendingSplines = null;
    if (!before) return false;
    return commitSplines(this.state.history, label, before, this.state.plate.splines);
  }

  cancelSplineEdit(): void {
    const before = this.pendingSplines;
    this.pendingSplines = null;
    if (before) this.writeSplines(before);
  }

  /** Move one control point. Live: the commit comes when the drag ends. */
  dragSplinePoint(id: SplineId, index: number, to: Point): void {
    const spline = this.splineById(id);
    if (!spline) return;
    this.putSpline(movePoint(spline, index, to));
  }

  /** Carry a whole guide, measured from the points it had when grabbed. */
  dragSpline(id: SplineId, origin: readonly Point[], dx: number, dy: number): void {
    const spline = this.splineById(id);
    if (!spline) return;
    const points = origin.map((p) => splinePoint(p.x + dx, p.y + dy));
    this.putSpline({ ...spline, points });
  }

  /** Put a point on the curve between two others. */
  insertSplinePoint(id: SplineId, index: number, at: Point): void {
    const spline = this.splineById(id);
    if (!spline) return;
    this.putSpline(insertPoint(spline, index, at));
    this.selectSpline(id, index);
  }

  /** Drop a point, and the guide itself once there is no line left. */
  deleteSplinePoint(id: SplineId, index: number): void {
    const spline = this.splineById(id);
    if (!spline) return;
    const next = removePoint(spline, index);
    if (!next) {
      this.deleteSpline(id);
      return;
    }
    if (this.state.draft?.id === id) {
      this.set({ draft: next, activeSpline: { id, point: null } });
      return;
    }
    this.editSplines("Delete point", (splines) => replaceSpline(splines, next));
    this.selectSpline(id, null);
  }

  deleteSpline(id: SplineId): void {
    if (this.state.draft?.id === id) {
      this.set({ draft: null, activeSpline: null });
      return;
    }
    this.editSplines("Delete spline", (splines) => splines.filter((s) => s.id !== id));
    this.selectSpline(null);
  }

  clearSplines(): void {
    this.set({ draft: null, activeSpline: null });
    this.editSplines("Clear splines", (splines) => (splines.length > 0 ? [] : null));
  }

  // ---------------------------------------------------------- ruler marks

  /** The ruler marks as they are drawn: a drag's, while one is under way. */
  shownRulerMarks(): readonly RulerMark[] {
    return this.state.rulerEdit?.marks ?? this.state.plate.rulerMarks;
  }

  /**
   * Show the marks a drag on a ruler would leave, or null to go back to
   * the plate's. Nothing is in the document until `setRulerMarks`.
   */
  previewRulerMarks(edit: RulerEdit | null): void {
    // Called on every pointer move of a drag, most of which stay in the
    // same cell and change nothing worth a redraw.
    const was = this.state.rulerEdit;
    if (edit === was) return;
    if (
      edit &&
      was &&
      edit.active === was.active &&
      edit.deleting === was.deleting &&
      sameRulerMarks(edit.marks, was.marks)
    ) {
      return;
    }
    this.set({ rulerEdit: edit });
  }

  /**
   * Put the ruler marks in the document as one undo step, and end any
   * drag. Shows them if they were hidden and some were added: a mark you
   * just made, gone at once, would look like a press that did nothing.
   */
  setRulerMarks(label: string, marks: readonly RulerMark[], select: number | null = null): boolean {
    const before = this.state.plate.rulerMarks;
    const after = withoutRepeats(
      fitRulerMarks(marks, this.state.plate.width, this.state.plate.height),
    );
    if (this.state.rulerEdit) this.set({ rulerEdit: null });
    if (!commitRulerMarks(this.state.history, label, before, after)) return false;
    if (after.length > before.length && !this.state.prefs.showRulerMarks) {
      this.updatePrefs({ showRulerMarks: true });
    }
    // Found again by what it is: taking out a repeat moves the ones after it.
    const chosen = select === null ? undefined : marks[select];
    const index = chosen ? after.findIndex((mark) => sameRulerMark(mark, chosen)) : -1;
    this.touch({
      plate: { ...this.state.plate, rulerMarks: after },
      rulerSelection: index < 0 ? null : { index, marks: after },
    });
    return true;
  }

  /**
   * The ruler mark or span selected for Delete, by its place in the
   * plate's list, or null. None while the marks are hidden, since what
   * cannot be seen should not be deleted by a key.
   */
  selectedRulerMark(): number | null {
    const { rulerSelection, plate, prefs } = this.state;
    if (!rulerSelection || !prefs.showRulerMarks) return null;
    return rulerSelection.marks === plate.rulerMarks ? rulerSelection.index : null;
  }

  /** Select a ruler mark or span by its place in the plate's list, or none. */
  selectRulerMark(index: number | null): void {
    const marks = this.state.plate.rulerMarks;
    const next = index === null || !marks[index] ? null : { index, marks };
    if (next === null && this.state.rulerSelection === null) return;
    this.set({ rulerSelection: next });
  }

  /** Delete the selected ruler mark or span. False when none is selected. */
  deleteSelectedRulerMark(): boolean {
    const index = this.selectedRulerMark();
    if (index === null) return false;
    this.deleteRulerMark(index);
    return true;
  }

  /** Delete one mark or span, by its place in the plate's list. */
  deleteRulerMark(index: number): void {
    const marks = this.state.plate.rulerMarks;
    const mark = marks[index];
    if (!mark) return;
    this.setRulerMarks(
      `Delete ${rulerMarkNoun(mark)}`,
      marks.filter((_, i) => i !== index),
    );
  }

  clearRulerMarks(): void {
    this.setRulerMarks("Clear ruler marks", []);
  }

  toggleRulerMarks(): void {
    this.updatePrefs({ showRulerMarks: !this.state.prefs.showRulerMarks });
  }

  // ------------------------------------------------------------ the draft

  /** Begin a path at a point. Nothing is in the document yet. */
  startDraft(at: Point): SplineId {
    const draft = createSpline([splinePoint(at.x, at.y)]);
    this.set({ draft, activeSpline: { id: draft.id, point: 0 }, message: SPLINE_DRAWING_HINT });
    return draft.id;
  }

  appendDraftPoint(at: Point): number {
    const draft = this.state.draft;
    if (!draft) return -1;
    const points = [...draft.points, splinePoint(at.x, at.y)];
    this.set({
      draft: { ...draft, points },
      activeSpline: { id: draft.id, point: points.length - 1 },
    });
    return points.length - 1;
  }

  /** Take back the last point placed, and end the path once none are left. */
  popDraftPoint(): void {
    const draft = this.state.draft;
    if (!draft) return;
    if (draft.points.length <= 1) {
      this.set({ draft: null, activeSpline: null });
      return;
    }
    const points = draft.points.slice(0, -1);
    this.set({
      draft: { ...draft, points },
      activeSpline: { id: draft.id, point: points.length - 1 },
    });
  }

  /**
   * Finish the path, and put it in the document if it is a line.
   *
   * One undo step for the whole path, which is why the draft was held out
   * of the document in the first place. A single point is not a line and
   * is dropped rather than kept as a dot only this tool can see.
   */
  finishDraft(): boolean {
    const draft = this.state.draft;
    if (!draft) return false;
    if (draft.points.length < MIN_SPLINE_POINTS) {
      this.set({ draft: null, activeSpline: null });
      return false;
    }
    const splines = [...this.state.plate.splines, draft];
    commitSplines(this.state.history, "Draw spline", this.state.plate.splines, splines);
    this.touch({
      plate: { ...this.state.plate, splines },
      draft: null,
      activeSpline: { id: draft.id, point: null },
    });
    return true;
  }

  cancelDraft(): void {
    if (this.state.draft) this.set({ draft: null, activeSpline: null });
  }

  // -------------------------------------------------------------- reference

  /*
   * None of these are undo steps. The picture is set up on the desk rather
   * than drawn, and an undo that moved it would have to be undone past
   * before the stroke under it could be. They do dirty the document,
   * because the picture is saved with it.
   *
   * The ones that work out a shape take a cell's width over its height:
   * a picture keeps its proportions on screen, and only the canvas knows
   * what the font measures there.
   */

  /**
   * Lay a picture over the plate, fitted to the whole canvas.
   *
   * One at a time: a picture already there is replaced. The new one keeps
   * the old one's opacity, which is a setting for the tracing rather than
   * for any one picture. The Reference tool is picked up with it, since
   * the next thing wanted is to put the picture where it belongs. A new
   * picture is always shown, even over one that was hidden.
   */
  setReferenceImage(
    src: string,
    naturalWidth: number,
    naturalHeight: number,
    aspect: number,
    name?: string,
  ): void {
    const replaced = this.state.plate.reference !== null;
    const opacity = this.state.plate.reference?.opacity ?? DEFAULT_REFERENCE_OPACITY;
    this.writeReference(
      createReference(
        src,
        naturalWidth,
        naturalHeight,
        referenceBox(this.state.plate),
        aspect,
        opacity,
      ),
    );
    this.updatePrefs({ showReference: true });
    this.setTool("reference");
    // Replacing is not an undo step, so it says so: the old picture and
    // where it was put are gone.
    const from = name ? ` with ${name}` : "";
    this.setMessage(
      replaced
        ? `Replaced the reference image${from}`
        : name
          ? `Reference image set from ${name}`
          : "Reference image set",
    );
  }

  /** Put the picture somewhere else, which is what every drag of it comes to. */
  moveReference(rect: Rect): void {
    const ref = this.state.plate.reference;
    if (ref) this.writeReference(placeReference(ref, rect));
  }

  /** Carry the picture by a distance in cells, which is what the arrow keys do. */
  nudgeReference(dx: number, dy: number): void {
    const ref = this.state.plate.reference;
    if (ref) this.writeReference(translateReference(ref, dx, dy));
  }

  /**
   * Draw the picture at a percent of the size it was fitted to the canvas
   * at, about its middle.
   */
  setReferenceScale(percent: number, aspect: number): void {
    const { plate } = this.state;
    const ref = plate.reference;
    if (ref) this.writeReference(scaleReference(ref, percent, referenceBox(plate), aspect));
  }

  setReferenceOpacity(opacity: number): void {
    const ref = this.state.plate.reference;
    if (!ref) return;
    const next = clampOpacity(opacity);
    if (next !== ref.opacity) this.writeReference({ ...ref, opacity: next });
  }

  /**
   * Put the picture back the way loading it left it: fitted to the
   * canvas, in its own shape, at the default opacity. Everything the
   * Reference tool's bar can change, so its Reset means all of it.
   */
  resetReference(aspect: number): void {
    const ref = this.state.plate.reference;
    if (!ref) return;
    const placed = placeReference(ref, fitRect(ref, referenceBox(this.state.plate), aspect));
    this.writeReference({ ...placed, opacity: DEFAULT_REFERENCE_OPACITY });
  }

  clearReference(): void {
    if (!this.state.plate.reference) return;
    this.writeReference(null);
    this.updatePrefs({ showReference: false });
    this.setMessage("Reference image cleared");
  }

  /**
   * The same picture under the name the desktop app now keeps it by.
   *
   * Not an edit: the picture is the one already there, so the document is
   * left as clean or as changed as it was. Nothing happens if the picture
   * was replaced or removed while it was being kept.
   */
  keptReference(src: string, name: string): void {
    const ref = this.state.plate.reference;
    if (ref?.src !== src) return;
    this.quietReference({ ...ref, src: name });
  }

  /**
   * Drop a picture that cannot be had: kept on another computer, or a
   * file that is no longer an image. The plate is treated as though it
   * never had one, without a word and without marking it as changed.
   */
  forgetReference(src: string): void {
    if (this.state.plate.reference?.src !== src) return;
    this.quietReference(null);
    this.updatePrefs({ showReference: false });
  }

  /** The picture's frame, for the canvas to draw and hit, or null for none. */
  referenceFrame(): Rect | null {
    const ref = this.state.plate.reference;
    return ref ? referenceRect(ref) : null;
  }

  private writeReference(reference: ReferenceImage | null): void {
    this.touch({ plate: { ...this.state.plate, reference } });
  }

  /** Change the picture without it counting as a change to the document. */
  private quietReference(reference: ReferenceImage | null): void {
    this.state = {
      ...this.state,
      plate: { ...this.state.plate, reference },
      revision: this.state.revision + 1,
    };
    this.emit();
  }

  // ----------------------------------------------------------------- panels

  /**
   * Put a panel at a point, lifting it out of the sidebar if it was in it.
   *
   * Called for every step of a drag as well as for the one-off move the
   * float button makes, and writes preferences each time. The blob is a
   * couple of kilobytes, which is nothing beside the cost of a gesture
   * that only half survived a reload.
   */
  movePanel(id: PanelId, x: number, y: number): void {
    const panels = { ...this.state.prefs.panels };
    panels[id] = { ...panels[id], floating: true, x: Math.round(x), y: Math.round(y) };
    // A panel being moved is one being handled, so it comes to the front.
    this.updatePrefs({ panels: restack(panels, id) });
  }

  /** Resize a floating panel, to where `resizePanel` has worked out. */
  sizePanel(id: PanelId, size: PanelSize): void {
    const panels = { ...this.state.prefs.panels };
    panels[id] = { ...panels[id], ...size };
    this.updatePrefs({ panels });
  }

  /** Fold a docked panel down to its title bar, or open it again. */
  setPanelFolded(id: PanelId, folded: boolean): void {
    const { foldedPanels } = this.state;
    if (foldedPanels.includes(id) === folded) return;
    this.set({
      foldedPanels: folded ? [...foldedPanels, id] : foldedPanels.filter((other) => other !== id),
    });
  }

  /** Show a category in the character picker; null is Recent. */
  setPickerShelf(pickerShelf: string | null): void {
    if (pickerShelf !== this.state.pickerShelf) this.set({ pickerShelf });
  }

  setPickerLarge(pickerLarge: boolean): void {
    if (pickerLarge !== this.state.pickerLarge) this.set({ pickerLarge });
  }

  /** Draw the sidebar as a strip of its panels' names, or as the sidebar again. */
  setSidebarCollapsed(sidebarCollapsed: boolean): void {
    if (sidebarCollapsed === this.state.sidebarCollapsed) return;
    this.set({ sidebarCollapsed });
  }

  /** Put an on-screen modifier key down, held, latched for the next stroke, or up. */
  setHeldKey(key: ModifierKey, held: HeldKeys[ModifierKey]): void {
    if (this.state.heldKeys[key] === held) return;
    this.set({ heldKeys: { ...this.state.heldKeys, [key]: held } });
  }

  /** Which on-screen modifier keys are down, held or latched. */
  heldModifiers(): Record<ModifierKey, boolean> {
    const { shift, alt, accel } = this.state.heldKeys;
    return { shift: shift !== null, alt: alt !== null, accel: accel !== null };
  }

  /** A stroke or a click has used the latched keys: they come up. Held ones stay down. */
  releaseLatchedKeys(): void {
    const keys = this.state.heldKeys;
    if (!MODIFIER_KEYS.some((key) => keys[key] === "latched")) return;
    const next = { ...keys };
    for (const key of MODIFIER_KEYS) if (next[key] === "latched") next[key] = null;
    this.set({ heldKeys: next });
  }

  toggleSidebar(): void {
    this.set({ sidebarCollapsed: !this.state.sidebarCollapsed });
  }

  /**
   * Put a panel back in the sidebar, in its own place in the column. The
   * dock button does this, and so does a drop anywhere on the column: the
   * column's order is fixed.
   */
  dockPanel(id: PanelId): void {
    const panels = { ...this.state.prefs.panels };
    if (!panels[id].floating) return;
    // The point is kept: pulling it out again returns it to where it was.
    panels[id] = { ...panels[id], floating: false };
    this.updatePrefs({ panels: restack(panels, null) });
  }

  /** Bring a floating panel to the front of the stack. */
  raisePanel(id: PanelId): void {
    const { panels } = this.state.prefs;
    if (!panels[id].floating) return;
    if (this.state.prefs.showLookup && !this.state.lookupBehind) this.set({ lookupBehind: true });
    if (this.state.prefs.showPreview && !this.state.previewBehind)
      this.set({ previewBehind: true });
    const restacked = restack(panels, id);
    if (restacked[id].z === panels[id].z) return;
    this.updatePrefs({ panels: restacked });
  }

  /**
   * Say which panel is being dragged over the sidebar, so the sidebar can
   * be outlined as the place it will go. Transient and never persisted.
   *
   * Set on every pointer move, so a target that has not changed is
   * dropped here rather than re-rendering the whole editor thirty times a
   * second. Only the panel is compared: the sidebar does not move while a
   * panel is carried over it.
   */
  setDocking(target: DockTarget | null): void {
    const current = this.state.docking;
    if (current === target) return;
    if (current && target && current.id === target.id) return;
    this.set({ docking: target });
  }

  // ---------------------------------------------------------------- hotkeys

  /*
   * The built-in sets are always there and are never stored; the saved
   * sets are yours. A built-in set can be rebound all the same, which is
   * kept as edits by its id and reads as modified, the way a theme does,
   * until it is reset.
   */

  /** Replace the saved sets, and choose one if asked; an id that is not a set falls back to the default. */
  setHotkeySets(hotkeySets: HotkeySet[], activeHotkeySetId?: string): void {
    const { hotkeyEdits } = this.state.prefs;
    const active = activeHotkeySetId ?? this.state.prefs.activeHotkeySetId;
    const exists = findHotkeySet(active, hotkeySets, hotkeyEdits) !== undefined;
    this.updatePrefs({
      hotkeySets,
      activeHotkeySetId: exists ? active : DEFAULT_HOTKEY_SET_ID,
    });
  }

  /** Choose a set. A built-in one keeps its edits; resetting is a command of its own. */
  setActiveHotkeySet(id: string): void {
    const { hotkeySets, hotkeyEdits } = this.state.prefs;
    if (!findHotkeySet(id, hotkeySets, hotkeyEdits)) return;
    this.updatePrefs({ activeHotkeySetId: id });
  }

  activeHotkeySet(): HotkeySet {
    const { hotkeySets, hotkeyEdits, activeHotkeySetId } = this.state.prefs;
    return (
      findHotkeySet(activeHotkeySetId, hotkeySets, hotkeyEdits) ??
      findHotkeySet(DEFAULT_HOTKEY_SET_ID, hotkeySets, hotkeyEdits) ??
      HOTKEY_SETS[0]!
    );
  }

  /**
   * Bind one key of a set, the active one unless another is named, to a
   * character; "" unbinds it. The status bar says what was done, since
   * the key is the only other place it shows.
   */
  bindHotkey(index: number, value: string, id = this.state.prefs.activeHotkeySetId): void {
    const key = HOTKEY_KEYS[index];
    if (key === undefined) return;
    const { hotkeySets, hotkeyEdits } = this.state.prefs;
    const set = findHotkeySet(id, hotkeySets, hotkeyEdits);
    if (!set) return;
    const next = setBinding(set, index, value);
    if (isBuiltInHotkeySet(set.id)) {
      const shipped = HOTKEY_SETS.find((entry) => entry.id === set.id)!;
      const { [set.id]: _, ...rest } = hotkeyEdits;
      // Rebinding a key back to how it ships can leave nothing edited.
      this.updatePrefs({
        hotkeyEdits: sameBindings(shipped.bindings, next.bindings)
          ? rest
          : { ...rest, [set.id]: next.bindings },
      });
    } else {
      this.updatePrefs({
        hotkeySets: hotkeySets.map((entry) => (entry.id === set.id ? next : entry)),
      });
    }
    const bound = next.bindings[index]!;
    this.setMessage(bound === "" ? `Cleared ${key}` : `Bound ${bound} to ${key}`);
  }

  /** Put a built-in set's keys back as they ship. */
  resetHotkeySet(id: string): void {
    const builtIn = HOTKEY_SETS.find((set) => set.id === id);
    if (!builtIn) return;
    const { [id]: _, ...rest } = this.state.prefs.hotkeyEdits;
    this.updatePrefs({ hotkeyEdits: rest });
    this.setMessage(`Reset ${builtIn.name}`);
  }

  /** The first "Untitled" no set of your own is called yet: Untitled, Untitled 2, and so on. */
  nextHotkeySetName(): string {
    const { hotkeySets } = this.state.prefs;
    const taken = new Set(hotkeySets.map((set) => set.name.toLowerCase()));
    if (!taken.has("untitled")) return "Untitled";
    let n = 2;
    while (taken.has(`untitled ${n}`)) n++;
    return `Untitled ${n}`;
  }

  /**
   * Add a set of your own and make it active: empty, or holding the keys
   * given, which is how a set is duplicated. Named as a rename is, so a
   * refused name adds nothing.
   */
  addHotkeySet(name = this.nextHotkeySetName(), bindings: readonly string[] = []): boolean {
    const trimmed = this.checkHotkeySetName(name);
    if (trimmed === null) return false;
    const created = createHotkeySet(trimmed, bindings);
    this.setHotkeySets([...this.state.prefs.hotkeySets, created], created.id);
    return true;
  }

  /**
   * Save a set's keys as it stands, edits and all, as a new set of your
   * own under the name given, and put it in use. The edits to a built-in
   * set go with the copy, and the built-in set is as it ships again: that
   * is how a built-in set, which cannot itself be saved, is kept. A
   * refused name saves nothing.
   */
  saveHotkeySetAs(id: string, name: string): boolean {
    const { hotkeySets, hotkeyEdits } = this.state.prefs;
    const source = findHotkeySet(id, hotkeySets, hotkeyEdits);
    if (!source) return false;
    if (!this.addHotkeySet(name, source.bindings)) return false;
    if (isBuiltInHotkeySet(id)) {
      const { [id]: _, ...rest } = this.state.prefs.hotkeyEdits;
      this.updatePrefs({ hotkeyEdits: rest });
    }
    this.setMessage(`Saved hotkey set ${name.trim()}`);
    return true;
  }

  /**
   * A set name trimmed, or null when it cannot be one. A saved set cannot
   * take a built-in one's name, so the list never shows two of one name
   * with different keys behind them.
   */
  private checkHotkeySetName(name: string): string | null {
    const trimmed = name.trim();
    if (trimmed === "") return null;
    if (builtInHotkeySetNamed(trimmed)) {
      this.setMessage(`${trimmed} is a built-in hotkey set. Choose another name.`);
      return null;
    }
    return trimmed;
  }

  /** Rename a set of your own. A built-in set keeps its name. */
  renameHotkeySet(id: string, name: string): boolean {
    const { hotkeySets } = this.state.prefs;
    if (!hotkeySets.some((set) => set.id === id)) return false;
    const trimmed = this.checkHotkeySetName(name);
    if (trimmed === null) return false;
    this.updatePrefs({
      hotkeySets: hotkeySets.map((set) => (set.id === id ? { ...set, name: trimmed } : set)),
    });
    return true;
  }

  /** Delete a set of your own; if it was active, the default set is. */
  deleteHotkeySet(id: string): void {
    const { hotkeySets } = this.state.prefs;
    if (!hotkeySets.some((set) => set.id === id)) return;
    this.setHotkeySets(hotkeySets.filter((set) => set.id !== id));
  }

  /**
   * Use whatever a function key is bound to: typed in the Text tool, and
   * loaded into the brush everywhere else. Returns false when unbound.
   */
  pressHotkey(index: number): boolean {
    const binding = getBinding(this.activeHotkeySet(), index);
    if (binding === "") return false;
    this.insertText(binding);
    return true;
  }

  /**
   * Text from outside the keyboard's own keys -- a function key, the
   * system character palette. The Text tool types it; any other tool
   * takes its first character as the brush's, as a pick from the
   * character panel would, since only the Text tool writes at the cursor.
   */
  insertText(text: string): void {
    if (typesText(this.state.tool)) {
      this.typeText(text);
      return;
    }
    const g = firstGrapheme(text);
    if (g !== "") this.chooseBrushChar(g);
  }

  // --------------------------------------------------------------- derived

  activeLayer(): Layer {
    return activeLayer(this.state.plate);
  }

  /**
   * The flattened plate, kept until something changes it.
   *
   * Compositing walks every cell of every layer, and the canvas asks for
   * the result on each draw -- which is every state change, including the
   * ones that change nothing about the artwork: a selection's ants crawl
   * fifteen times a second, and the pointer moving over the canvas redraws
   * whenever it crosses into another cell.
   *
   * Keyed on the plate and the revision together. The revision alone would
   * not do: a fresh document starts back at nought, and would be handed
   * the last one's cells.
   *
   * A stroke changes a few rows of one layer, so between its steps only
   * those rows are flattened again, in place. That is safe only when every
   * revision since the last composite was such a write -- see `damaged` --
   * and the plate is the same object, so its layers, frame and switches
   * are as they were. Anything else builds the whole plate again.
   */
  private composite: {
    plate: Plate;
    revision: number;
    grid: Grid;
    compositor: PlateCompositor;
    blink: boolean | null;
  } | null = null;

  /**
   * The rows written to in place since the composite was last brought up
   * to date, and the run of revisions they account for: every revision
   * after `since` up to `through` was nothing but those writes.
   */
  private damage: { since: number; through: number; rows: Set<number> } | null = null;

  /** The composite in Plaintext, kept for the plate and revision it was made from. */
  private plain: { plate: Plate; revision: number; grid: Grid } | null = null;

  /**
   * Note that the revision just bumped was cell writes to these rows and
   * nothing else. A bump that does not say so breaks the run, and the
   * next composite is a whole one.
   */
  private damaged(rows: Iterable<number>): void {
    const { revision } = this.state;
    const run = this.damage;
    if (run && run.through === revision - 1) {
      for (const y of rows) run.rows.add(y);
      run.through = revision;
    } else {
      this.damage = { since: revision - 1, through: revision, rows: new Set(rows) };
    }
  }

  /**
   * The composite as the canvas shows it: as it is, or in Plaintext, every
   * cell in the default colours with no attributes. What the canvas and
   * the preview draw; anything that reads the plate's cells reads
   * `composited`.
   */
  shown(): Grid {
    const grid = this.composited();
    const { plate, revision, prefs } = this.state;
    if (prefs.canvasView !== "plaintext") return grid;
    const cached = this.plain;
    if (cached && cached.plate === plate && cached.revision === revision) return cached.grid;
    const plain = plainGrid(grid, plate.backgroundVisible);
    this.plain = { plate, revision, grid: plain };
    return plain;
  }

  composited(): Grid {
    const { plate, revision } = this.state;
    const cached = this.composite;
    if (cached && cached.plate === plate) {
      if (cached.revision === revision) return cached.grid;
      const run = this.damage;
      if (run && run.since <= cached.revision && run.through === revision) {
        for (const y of run.rows) {
          if (y >= 0 && y < cached.grid.height) cached.compositor.row(cached.grid, y);
        }
        cached.revision = revision;
        // A blink found anywhere may be the one just painted out; one
        // not found anywhere can only have come in on these rows.
        cached.blink = cached.blink === false ? rowsBlink(cached.grid, run.rows) : null;
        this.damage = null;
        return cached.grid;
      }
    }
    const compositor = plateCompositor(plate);
    const grid = createGrid(plate.width, plate.height);
    for (let y = 0; y < plate.height; y++) compositor.row(grid, y);
    this.composite = { plate, revision, grid, compositor, blink: null };
    this.damage = null;
    return grid;
  }

  /**
   * Whether any cell of the flattened plate blinks, kept with it. Asked on
   * every render, and a scan of a large plate costs more than the draw.
   */
  compositedBlinks(): boolean {
    this.composited();
    const cached = this.composite!;
    cached.blink ??= gridHasAttr(cached.grid, ATTR_BLINK);
    return cached.blink;
  }

  borderRect(): Rect | null {
    return plateBorderRect(this.state.plate);
  }
}

/** Whether any cell on these rows blinks. */
function rowsBlink(grid: Grid, rows: Iterable<number>): boolean {
  for (const y of rows) {
    if (y < 0 || y >= grid.height) continue;
    for (let i = y * grid.width; i < (y + 1) * grid.width; i++) {
      if ((grid.attrs[i]! & ATTR_BLINK) !== 0) return true;
    }
  }
  return false;
}

/** localStorage where it exists and is reachable, else nothing. */
function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The one cell the text cursor covers. */
function cursorRect(cursor: Point): Rect {
  return { x: cursor.x, y: cursor.y, width: 1, height: 1 };
}

/** The bounds of every cell a step changed, and of the cursor it moved. */
function stepRect(patches: readonly LayerPatch[], width: number, cursor: Rect | null): Rect | null {
  let left = cursor ? cursor.x : Number.POSITIVE_INFINITY;
  let top = cursor ? cursor.y : Number.POSITIVE_INFINITY;
  let right = cursor ? cursor.x + 1 : Number.NEGATIVE_INFINITY;
  let bottom = cursor ? cursor.y + 1 : Number.NEGATIVE_INFINITY;
  for (const patch of patches) {
    for (const index of patch.indices) {
      const x = index % width;
      const y = Math.floor(index / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  if (right <= left) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function clampPoint(point: Point, plate: Plate): Point {
  return {
    x: Math.max(0, Math.min(plate.width - 1, point.x)),
    y: Math.max(0, Math.min(plate.height - 1, point.y)),
  };
}

export const store = new EditorStore();

/** Whether every cell of a grid shows nothing, as a click with the Stamp tests it. */
function gridShowsNothing(grid: Grid): boolean {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (!showsNothing(getCell(grid, x, y))) return false;
    }
  }
  return true;
}
