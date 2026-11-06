/**
 * The editor store.
 *
 * A plain observable holding one EditorState. Edits that write through to a
 * layer grid do so in place -- copying every grid on each keystroke would be
 * wasteful -- so every mutation bumps `revision`, and views that read the
 * plate re-render on that.
 */

import type { Rect } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, type ColorRef } from "@/core/colors";
import { type Cell, cloneGrid, type Grid, getCell, isWideCont } from "@/core/grid";
import {
  canRedo,
  canUndo,
  commit,
  createHistory,
  redo as redoHistory,
  Transaction,
  undo as undoHistory,
} from "@/core/history";
import { getBinding, type HotkeySet } from "@/core/hotkeys";
import type { Layer, LayerId } from "@/core/layer";
import * as ops from "@/core/ops";
import {
  copySelection,
  eraseCell,
  eraseSelection,
  type PaintContext,
  type PasteMode,
  paintCell,
  stampGrid,
} from "@/core/paint";
import {
  activeLayer,
  type BorderSpec,
  compositePlate,
  createPlate,
  findLayer,
  type Plate,
  plateBorderRect,
  type TextBlock,
} from "@/core/plate";
import {
  rectSelection,
  resizeSelection,
  type Selection,
  selectAll as selectAllCells,
  selectionFromMask,
} from "@/core/selection";
import { textToGrid } from "@/core/transfer";
import { firstGrapheme, graphemeWidth, toGraphemes } from "@/core/unicode";
import { clampFont, clampZoom, type FontSpec, type Viewport, zoomAt } from "@/render/metrics";
import { loadPreferences, savePreferences } from "@/state/persistence";
import type { ApplyFlags, EditorState, Point, Preferences, ToolId } from "@/state/types";

type Listener = () => void;

/** What the brush is loaded with before anything is picked. */
export const DEFAULT_BRUSH_CHAR = "\u2588";

function initialState(prefs: Preferences): EditorState {
  return {
    plate: createPlate(),
    history: createHistory(),
    revision: 0,
    fileName: "Untitled",
    filePath: null,
    dirty: false,
    tool: "type",
    brush: { char: DEFAULT_BRUSH_CHAR, fg: COLOR_DEFAULT, bg: COLOR_INHERIT },
    apply: { char: true, fg: true, bg: true },
    selection: null,
    cursor: { x: 0, y: 0 },
    hover: null,
    drag: null,
    clipboard: null,
    viewport: { zoom: 1, offsetX: 0, offsetY: 0 },
    fitRequest: 0,
    prefs,
    message: "",
  };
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

  constructor(options: EditorStoreOptions = {}) {
    this.storage = options.storage === undefined ? browserStorage() : options.storage;
    this.state = initialState(loadPreferences(this.storage));
  }

  getState = (): EditorState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    for (const listener of this.listeners) listener();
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
    const prefs = { ...this.state.prefs, ...patch };
    savePreferences(prefs, this.storage);
    this.set({ prefs });
  }

  // ---------------------------------------------------------------- context

  context(): PaintContext {
    return {
      plate: this.state.plate,
      layerId: this.state.plate.activeLayerId,
      selection: this.state.selection,
    };
  }

  /** Compose the cell a paint writes, honouring the apply flags. */
  brushCell(existing: Cell): Cell {
    const { brush, apply } = this.state;
    return {
      char: apply.char ? brush.char : existing.char,
      fg: apply.fg ? brush.fg : existing.fg,
      bg: apply.bg ? brush.bg : existing.bg,
    };
  }

  cellAt(x: number, y: number): Cell {
    return getCell(activeLayer(this.state.plate).grid, x, y);
  }

  /** Open a transaction against the current plate. */
  transaction(): Transaction {
    return new Transaction(this.state.plate);
  }

  /** Commit a transaction, bumping the revision when it changed anything. */
  commit(tx: Transaction, label: string): boolean {
    if (!commit(this.state.history, tx, label)) return false;
    this.touch();
    return true;
  }

  /** Run a one-shot edit inside its own undo step. */
  edit(label: string, run: (tx: Transaction, ctx: PaintContext) => void): void {
    const tx = this.transaction();
    run(tx, this.context());
    this.commit(tx, label);
  }

  /**
   * Open a transaction that spans a whole drag, so a stroke lands as one
   * undo step however many cells it crosses.
   */
  beginStroke(): Transaction {
    this.pending = this.transaction();
    return this.pending;
  }

  /** The open stroke transaction, or null between strokes. */
  stroke(): Transaction | null {
    return this.pending;
  }

  /** Commit the open stroke. */
  endStroke(label: string): void {
    const tx = this.pending;
    this.pending = null;
    if (tx) this.commit(tx, label);
  }

  /** Abandon the open stroke without recording it. */
  cancelStroke(): void {
    this.pending = null;
  }

  // ------------------------------------------------------------------- file

  newDocument(width?: number, height?: number): void {
    this.state = {
      ...initialState(this.state.prefs),
      viewport: this.state.viewport,
      plate: createPlate(width, height),
    };
    this.emit();
  }

  openPlate(plate: Plate, fileName: string, filePath: string | null = null): void {
    this.state = {
      ...this.state,
      plate,
      history: createHistory(),
      revision: this.state.revision + 1,
      fileName,
      filePath,
      dirty: false,
      selection: null,
      cursor: { x: 0, y: 0 },
      hover: null,
      drag: null,
      message: `Opened ${fileName}`,
    };
    this.emit();
  }

  markSaved(fileName: string, filePath: string | null): void {
    this.set({ dirty: false, fileName, filePath, message: `Saved ${fileName}` });
  }

  setMessage(message: string): void {
    this.set({ message });
  }

  // ------------------------------------------------------------------- tool

  setTool(tool: ToolId): void {
    this.set({ tool, drag: null });
  }

  setBrushChar(char: string): void {
    this.set({ brush: { ...this.state.brush, char } });
    if (char !== "") this.pushRecent(char);
  }

  setBrushColor(role: "fg" | "bg", color: ColorRef): void {
    this.set({ brush: { ...this.state.brush, [role]: color } });
  }

  swapBrushColors(): void {
    const { fg, bg } = this.state.brush;
    this.set({ brush: { ...this.state.brush, fg: bg, bg: fg } });
  }

  setApply(patch: Partial<ApplyFlags>): void {
    const apply = { ...this.state.apply, ...patch };
    // Painting nothing is never what is wanted; keep at least one channel on.
    if (!apply.char && !apply.fg && !apply.bg) return;
    this.set({ apply });
  }

  pushRecent(char: string): void {
    const recentChars = [char, ...this.state.prefs.recentChars.filter((c) => c !== char)];
    this.updatePrefs({ recentChars: recentChars.slice(0, 60) });
  }

  // ----------------------------------------------------------------- cursor

  setCursor(x: number, y: number): void {
    const { plate } = this.state;
    this.set({
      cursor: {
        x: Math.max(0, Math.min(plate.width - 1, x)),
        y: Math.max(0, Math.min(plate.height - 1, y)),
      },
    });
  }

  moveCursor(dx: number, dy: number): void {
    this.setCursor(this.state.cursor.x + dx, this.state.cursor.y + dy);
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
    if (text === "") return;
    const { plate } = this.state;
    const startX = this.state.cursor.x;
    let { x, y } = this.state.cursor;

    const tx = this.transaction();
    const ctx = this.context();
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
      paintCell(tx, ctx, x, y, {
        char: g,
        fg: this.state.apply.fg ? this.state.brush.fg : existing.fg,
        bg: this.state.apply.bg ? this.state.brush.bg : existing.bg,
      });
      x += width;
    }

    this.commit(tx, "Type");
    this.setCursor(x, y);

    // The last character placed becomes the current one, so the status
    // readout means something and the brush is loaded with it. A trailing
    // newline moved the cursor rather than placing anything, so look past it.
    const last = toGraphemes(text)
      .filter((g) => g !== "\n")
      .at(-1);
    if (last !== undefined) {
      this.set({ brush: { ...this.state.brush, char: last } });
      this.pushRecent(last);
    }
  }

  /** Type one grapheme at the cursor, then step past it. */
  typeGrapheme(char: string): void {
    const g = firstGrapheme(char);
    if (g === "") return;
    this.typeText(g);
  }

  backspace(): void {
    const { x, y } = this.state.cursor;
    if (x <= 0) return;
    // Step over both columns when the cell to the left is a wide glyph's tail.
    const step = isWideCont(this.cellAt(x - 1, y).char) ? 2 : 1;
    const target = Math.max(0, x - step);
    this.edit("Backspace", (tx, ctx) => {
      eraseCell(tx, ctx, target, y);
    });
    this.setCursor(target, y);
  }

  deleteAtCursor(): void {
    const { x, y } = this.state.cursor;
    this.edit("Delete", (tx, ctx) => {
      eraseCell(tx, ctx, x, y);
    });
  }

  // -------------------------------------------------------------- selection

  setSelection(selection: Selection | null): void {
    this.set({ selection });
  }

  selectAll(): void {
    const { plate } = this.state;
    this.set({ selection: selectAllCells(plate.width, plate.height) });
  }

  clearSelection(): void {
    this.set({ selection: null });
  }

  deleteSelection(): void {
    const { selection } = this.state;
    if (!selection) return;
    this.edit("Delete selection", (tx, ctx) => {
      eraseSelection(tx, ctx, selection.bounds);
    });
  }

  // -------------------------------------------------------------- clipboard

  /** Lift the selection, or the whole active layer when nothing is selected. */
  copy(): Grid | null {
    const { plate, selection } = this.state;
    const grid = selection
      ? copySelection(plate, plate.activeLayerId, selection)
      : cloneGrid(activeLayer(plate).grid);
    this.set({ clipboard: grid, message: "Copied" });
    return grid;
  }

  cut(): Grid | null {
    const grid = this.copy();
    if (grid) this.deleteSelection();
    this.setMessage("Cut");
    return grid;
  }

  setClipboard(grid: Grid | null): void {
    this.set({ clipboard: grid });
  }

  setPasteMode(pasteMode: PasteMode): void {
    this.updatePrefs({ pasteMode });
  }

  /** Stamp the clipboard at the cursor, or at an explicit position. */
  paste(at?: Point): void {
    const grid = this.state.clipboard;
    if (!grid) return;
    const target = at ?? this.state.cursor;
    this.edit("Paste", (tx, ctx) => {
      stampGrid(tx, ctx, grid, target.x, target.y, this.state.prefs.pasteMode);
    });
    this.set({
      selection: rectSelection(
        { x: target.x, y: target.y, width: grid.width, height: grid.height },
        this.state.plate.width,
        this.state.plate.height,
      ),
    });
  }

  /** Paste text from the host clipboard as a grid at the cursor. */
  pasteText(text: string): void {
    if (text === "") return;
    this.set({ clipboard: textToGrid(text, this.state.brush.fg, this.state.brush.bg) });
    this.paste();
  }

  // ---------------------------------------------------------------- history

  undo(): void {
    const next = undoHistory(this.state.history, this.state.plate);
    if (next) this.applyHistoryResult(next);
  }

  redo(): void {
    const next = redoHistory(this.state.history, this.state.plate);
    if (next) this.applyHistoryResult(next);
  }

  private applyHistoryResult(plate: Plate): void {
    // A structural step returns a different plate, which may be a new size.
    const structural = plate !== this.state.plate;
    this.state = {
      ...this.state,
      plate,
      selection:
        structural && this.state.selection
          ? resizeSelection(this.state.selection, plate.width, plate.height)
          : this.state.selection,
      cursor: clampPoint(this.state.cursor, plate),
      // The pointer has not moved, but the cell under it has changed; the
      // next move reports the real one.
      hover: null,
      revision: this.state.revision + 1,
      dirty: true,
    };
    this.emit();
  }

  get canUndo(): boolean {
    return canUndo(this.state.history);
  }

  get canRedo(): boolean {
    return canRedo(this.state.history);
  }

  // -------------------------------------------------------------- structure

  resize(width: number, height: number): void {
    this.replacePlate(ops.resizePlate(this.state.history, this.state.plate, width, height));
  }

  crop(rect: Rect): void {
    this.replacePlate(ops.cropPlate(this.state.history, this.state.plate, rect));
    this.set({ selection: null });
  }

  cropToBorder(): void {
    this.replacePlate(ops.cropToBorder(this.state.history, this.state.plate));
    this.set({ selection: null });
  }

  /** Swap in a plate that may be a different size. */
  private replacePlate(plate: Plate): void {
    if (plate === this.state.plate) return;
    this.state = {
      ...this.state,
      plate,
      selection: this.state.selection
        ? resizeSelection(this.state.selection, plate.width, plate.height)
        : null,
      cursor: clampPoint(this.state.cursor, plate),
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
    this.replacePlate(ops.addLayer(this.state.history, this.state.plate));
  }

  duplicateLayer(id: LayerId): void {
    this.replacePlate(ops.duplicateLayer(this.state.history, this.state.plate, id));
  }

  removeLayer(id: LayerId): void {
    this.replacePlate(ops.removeLayer(this.state.history, this.state.plate, id));
  }

  moveLayer(id: LayerId, toIndex: number): void {
    this.replacePlate(ops.moveLayer(this.state.history, this.state.plate, id, toIndex));
  }

  mergeLayerDown(id: LayerId): void {
    this.replacePlate(ops.mergeLayerDown(this.state.history, this.state.plate, id));
  }

  setLayerVisible(id: LayerId, visible: boolean): void {
    this.replacePlateShallow(ops.setLayerVisible(this.state.plate, id, visible));
  }

  setLayerLocked(id: LayerId, locked: boolean): void {
    this.replacePlateShallow(ops.setLayerLocked(this.state.plate, id, locked));
  }

  renameLayer(id: LayerId, name: string): void {
    this.replacePlateShallow(ops.renameLayer(this.state.plate, id, name));
  }

  selectLayer(id: LayerId): void {
    this.replacePlateShallow({ ...this.state.plate, activeLayerId: id });
  }

  /** Stencil a layer to the current selection. */
  maskFromSelection(id: LayerId): void {
    const { selection, plate } = this.state;
    if (!selection) return;
    this.replacePlate(ops.setLayerMask(this.state.history, plate, id, selection.mask));
  }

  clearLayerMask(id: LayerId): void {
    this.replacePlate(ops.setLayerMask(this.state.history, this.state.plate, id, null));
  }

  invertLayerMask(id: LayerId): void {
    this.replacePlate(ops.invertLayerMask(this.state.history, this.state.plate, id));
  }

  setLayerMaskEnabled(id: LayerId, enabled: boolean): void {
    this.replacePlateShallow(ops.setLayerMaskEnabled(this.state.plate, id, enabled));
  }

  /** Select the cells a layer's stencil lets through. */
  selectLayerMask(id: LayerId): void {
    const layer = findLayer(this.state.plate, id);
    if (!layer?.mask) return;
    this.set({
      selection: selectionFromMask(
        layer.mask.slice(),
        this.state.plate.width,
        this.state.plate.height,
      ),
    });
  }

  // ------------------------------------------------------------------ plate

  setBorder(patch: Partial<BorderSpec>): void {
    this.replacePlateShallow({
      ...this.state.plate,
      border: { ...this.state.plate.border, ...patch },
    });
  }

  setBorderInset(side: keyof BorderSpec["inset"], value: number): void {
    this.setBorder({
      inset: { ...this.state.plate.border.inset, [side]: Math.max(0, Math.round(value)) },
    });
  }

  setTextBlock(which: "title" | "caption", patch: Partial<TextBlock>): void {
    this.replacePlateShallow({
      ...this.state.plate,
      [which]: { ...this.state.plate[which], ...patch },
    });
  }

  setTheme(themeId: string): void {
    this.replacePlateShallow({ ...this.state.plate, themeId });
  }

  setDefaultColor(role: "fg" | "bg", color: ColorRef): void {
    const key = role === "fg" ? "defaultFg" : "defaultBg";
    this.replacePlateShallow({ ...this.state.plate, [key]: color });
  }

  /** Swap the canvas defaults, which is how the plate is inverted. */
  invertDefaults(): void {
    const { plate } = this.state;
    this.replacePlateShallow({ ...plate, defaultFg: plate.defaultBg, defaultBg: plate.defaultFg });
  }

  // ------------------------------------------------------------------- view

  setViewport(viewport: Viewport): void {
    this.set({ viewport: { ...viewport, zoom: clampZoom(viewport.zoom) } });
  }

  zoomAround(zoom: number, px: number, py: number): void {
    this.set({ viewport: zoomAt(this.state.viewport, zoom, px, py) });
  }

  /** Ask the canvas to fit the whole plate in view. */
  requestFit(): void {
    this.set({ fitRequest: this.state.fitRequest + 1 });
  }

  /** Step the zoom by a factor, about the centre of whatever is in view. */
  zoomBy(factor: number): void {
    const { viewport } = this.state;
    this.set({ viewport: { ...viewport, zoom: clampZoom(viewport.zoom * factor) } });
  }

  panBy(dx: number, dy: number): void {
    const { viewport } = this.state;
    this.set({
      viewport: { ...viewport, offsetX: viewport.offsetX + dx, offsetY: viewport.offsetY + dy },
    });
  }

  setFont(patch: Partial<FontSpec>): void {
    this.updatePrefs({ font: clampFont({ ...this.state.prefs.font, ...patch }) });
  }

  toggleGrid(): void {
    this.updatePrefs({ showGrid: !this.state.prefs.showGrid });
  }

  toggleGuides(): void {
    this.updatePrefs({ showGuides: !this.state.prefs.showGuides });
  }

  // ---------------------------------------------------------------- hotkeys

  setHotkeySets(hotkeySets: HotkeySet[], activeHotkeySetId?: string): void {
    const active = activeHotkeySetId ?? this.state.prefs.activeHotkeySetId;
    const exists = hotkeySets.some((s) => s.id === active);
    this.updatePrefs({
      hotkeySets,
      activeHotkeySetId: exists ? active : (hotkeySets[0]?.id ?? ""),
    });
  }

  setActiveHotkeySet(id: string): void {
    this.updatePrefs({ activeHotkeySetId: id });
  }

  activeHotkeySet(): HotkeySet | undefined {
    const { hotkeySets, activeHotkeySetId } = this.state.prefs;
    return hotkeySets.find((s) => s.id === activeHotkeySetId) ?? hotkeySets[0];
  }

  /** Type whatever a function key is bound to. Returns false when unbound. */
  pressHotkey(index: number): boolean {
    const binding = getBinding(this.activeHotkeySet(), index);
    if (binding === "") return false;
    this.typeText(binding);
    return true;
  }

  // --------------------------------------------------------------- derived

  activeLayer(): Layer {
    return activeLayer(this.state.plate);
  }

  composited(): Grid {
    return compositePlate(this.state.plate);
  }

  borderRect(): Rect | null {
    return plateBorderRect(this.state.plate);
  }
}

/** localStorage where it exists and is reachable, else nothing. */
function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function clampPoint(point: Point, plate: Plate): Point {
  return {
    x: Math.max(0, Math.min(plate.width - 1, point.x)),
    y: Math.max(0, Math.min(plate.height - 1, point.y)),
  };
}

export const store = new EditorStore();
