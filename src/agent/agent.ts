/**
 * The agent bridge, as one document sees it.
 *
 * Answers the requests in protocol.ts against a store. Nothing here
 * knows about windows, sockets or the DOM: the page hands it a host for
 * the few things only a page can do (draw a PNG, ask about a font), and
 * the `plates` command hands it one that writes files, so the same
 * answers come from the running app and from a file with the app closed.
 *
 * Three rules hold for every request that changes anything:
 *
 *  - It is one undo step, named for the instruction, however many things
 *    the script did. A script that throws leaves nothing behind.
 *  - What an undo cannot bring back is refused unless it was allowed:
 *    replacing the document, which takes its history with it.
 *  - Preferences are not on the history, so a copy is kept before a
 *    script changes them, and can be put back.
 */

import type { Rect } from "@/core/border";
import {
  blockNames,
  blockShelf,
  type CharacterCatalog,
  type CharEntry,
  categoryShelf,
  codePointLabel,
  loadCatalog,
  searchCatalog,
} from "@/core/characters";
import { diffGrids, findCells, maskRegions, maskRuns } from "@/core/find";
import { serializePlate } from "@/core/format";
import { cellWidth, cloneGrid, type Grid } from "@/core/grid";
import type { HistoryEntry } from "@/core/history";
import { getBinding } from "@/core/hotkeys";
import { clonePlate, findLayer, type Plate } from "@/core/plate";
import { referenceRect } from "@/core/reference";
import { isClosed } from "@/core/spline";
import { plateToAnsi, plateToText } from "@/core/transfer";
import { toGraphemes } from "@/core/unicode";
import type { FontSpec } from "@/render/metrics";
import { EditorStore } from "@/state/store";
import { ATTRS, type Preferences } from "@/state/types";
import { toHexString } from "./colorMath";
import type { Ink } from "./ink";
import {
  AgentError,
  type AgentReply,
  type AgentRequest,
  type DocumentInfo,
  type LayerRef,
} from "./protocol";
import type { Pixels } from "./referencePixels";
import { compileScript, createScope, insideRect, resolveLayer } from "./script";
import { cellRows, clipRect, viewGrid } from "./view";

/** What only the surroundings can do: a page, or the command on its own. */
export interface AgentHost {
  /** The canvas as a PNG. Left out where nothing can draw one. */
  png?(
    store: EditorStore,
    options: { scale: number; editor: boolean },
  ): Promise<{ base64: string; width: number; height: number }>;
  /** The reference image's bytes, or null when they are not to be had. */
  reference?(store: EditorStore): Promise<{ base64: string; type: string } | null>;
  /** The reference image decoded to pixels, for a script to read colours from. */
  referencePixels?(store: EditorStore): Promise<Pixels | null>;
  /**
   * Whether the plate's font has each character, whether any font draws
   * it, and where its ink falls in its cell as the canvas draws it. Null
   * for not known.
   */
  glyphs?(
    chars: readonly string[],
    font: FontSpec,
    options: { bitmap: boolean },
  ): Promise<Record<string, { inFont: boolean | null; drawn: boolean | null; ink: Ink | null }>>;
  /** Characters drawn in their cells as a picture, in the plate's font, labelled and headed. */
  charSheet?(
    entries: readonly { char: string; label: string }[],
    font: FontSpec,
    heading: string,
  ): Promise<{ base64: string; width: number; height: number }>;
  /** Write a plate to a path. */
  write(path: string, contents: string): Promise<void>;
  /** Keep the preferences as they were, somewhere that outlasts the page. */
  keepPrefs?(prefs: Preferences | null): void;
  /** The preferences last kept, if any. */
  keptPrefs?(): Preferences | null;
}

/** What every step automation takes is named with, so it can be told from the person's own. */
const STEP_PREFIX = "Automation: ";

/** The step a run is recorded as: its label, said to come from automation. */
export function stepLabel(label: string | undefined): string {
  const text = label?.trim();
  return `${STEP_PREFIX}${text ? text : "Run script"}`;
}

/** How long the outline around a change stays up. */
const HIGHLIGHT_MS = 1600;

/** How many earlier revisions `changed` can be asked about. */
const REMEMBERED = 12;

/** The most cells `cells` hands back in one answer. */
const MAX_CELLS_READ = 6000;

/** The most characters `chars` draws on one sheet. */
const MAX_SHEET = 256;

/** The most rows of a dry run's result shown back. */
const MAX_PREVIEW_ROWS = 60;

function baseName(path: string): string {
  return path.split(/[\\/]/).at(-1) || path;
}

/** A value as JSON can carry it: typed arrays as arrays, and nothing that cannot be written. */
function plain(value: unknown): unknown {
  if (value === undefined) return null;
  try {
    return JSON.parse(
      JSON.stringify(value, (_key, inner: unknown) =>
        ArrayBuffer.isView(inner) ? Array.from(inner as unknown as ArrayLike<number>) : inner,
      ) ?? "null",
    );
  } catch {
    return String(value);
  }
}

function attrNames(attrs: number): string[] {
  return ATTRS.filter((attr) => (attrs & attr.bit) !== 0).map((attr) => attr.id);
}

/** The cells of a grid that hold a grapheme, counted and boxed. */
function inked(grid: Grid): { cells: number; bounds: Rect | null } {
  const found = findCells(grid, { empty: false });
  return { cells: found.count, bounds: found.bounds };
}

/** The preferences that differ between two moments. */
function changedPrefs(before: Preferences, after: Preferences): string[] {
  if (before === after) return [];
  return (Object.keys(after) as (keyof Preferences)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}

/**
 * Put back what a run did to the Recent characters. Typing and choosing
 * a brush note each character there, which is for the person's own
 * hands: a script that types a paragraph would fill the strip with its
 * letters.
 */
function keepRecents(store: EditorStore, before: Preferences): void {
  const { prefs } = store.getState();
  if (prefs.recentChars !== before.recentChars) {
    store.restorePreferences({ ...prefs, recentChars: before.recentChars });
  }
}

/**
 * What changed between two flattenings of different sizes: the cells of
 * the area both share that differ, and every cell with something in it
 * outside that area.
 */
function diffResized(before: Grid, after: Grid): { count: number; bounds: Rect | null } {
  let count = 0;
  let minX = after.width;
  let minY = after.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < after.height; y++) {
    for (let x = 0; x < after.width; x++) {
      const i = y * after.width + x;
      let differs: boolean;
      if (x < before.width && y < before.height) {
        const j = y * before.width + x;
        differs =
          before.chars[j] !== after.chars[i] ||
          before.fg[j] !== after.fg[i] ||
          before.bg[j] !== after.bg[i] ||
          before.attrs[j] !== after.attrs[i];
      } else {
        differs = after.chars[i] !== "";
      }
      if (!differs) continue;
      count++;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  const bounds =
    count === 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  return { count, bounds };
}

/** How many changed cells lie outside a rectangle. */
/** The frame's title and caption, as one string to compare. */
function letteringOf(plate: Plate): string {
  return `${plate.title.text}\n${plate.caption.text}`;
}

function changedOutside(before: Grid, after: Grid, area: Rect): number {
  let count = 0;
  for (let y = 0; y < after.height; y++) {
    for (let x = 0; x < after.width; x++) {
      if (x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height) {
        continue;
      }
      const i = y * after.width + x;
      if (
        before.chars[i] !== after.chars[i] ||
        before.fg[i] !== after.fg[i] ||
        before.bg[i] !== after.bg[i] ||
        before.attrs[i] !== after.attrs[i]
      ) {
        count++;
      }
    }
  }
  return count;
}

/** A run's changes, the same shape whether or not the canvas changed size. */
function summarize(before: Grid, after: Grid): { cells: number; bounds: Rect | null } {
  const resized = before.width !== after.width || before.height !== after.height;
  const diff = resized ? diffResized(before, after) : diffGrids(before, after);
  return { cells: diff.count, bounds: diff.bounds };
}

/** Everything about the editor but the cells, as the `state` request gives it. */
export function describeState(store: EditorStore): unknown {
  const state = store.getState();
  const { plate, prefs } = state;
  const hotkeys = store.activeHotkeySet();
  return {
    canvas: { width: plate.width, height: plate.height },
    // Bottom first, as the plate keeps them: the last one is on top.
    layers: plate.layers.map((layer, index) => ({
      id: layer.id,
      name: layer.name,
      index,
      active: layer.id === plate.activeLayerId,
      visible: layer.visible,
      locked: layer.locked,
      mask: layer.mask ? { enabled: layer.maskEnabled } : null,
      ...inked(layer.grid),
    })),
    selection: state.selection
      ? {
          bounds: state.selection.bounds,
          cells: state.selection.mask.reduce((sum, bit) => sum + bit, 0),
        }
      : null,
    cursor: state.cursor,
    tool: state.tool,
    brush: { ...state.brush, attrNames: attrNames(state.brush.attrs) },
    shapeStyle: state.shapeStyle,
    nib: state.nib,
    paintMode: state.paintMode,
    affects: { brush: state.apply, erase: state.eraseApply, dropper: state.pickApply },
    fillContiguous: state.fillContiguous,
    colors: {
      themeId: plate.themeId,
      palette: plate.palette,
      // The default colours are references like any cell's; the hex is what they draw as.
      defaultColors: {
        fg: { color: plate.defaultColors.fg, hex: toHexString(plate, -1, "fg") },
        bg: { color: plate.defaultColors.bg, hex: toHexString(plate, -1, "bg") },
      },
      swatches: plate.swatches,
      backgroundVisible: plate.backgroundVisible,
    },
    frame: plate.frame,
    title: plate.title,
    caption: plate.caption,
    font: plate.font,
    splines: plate.splines.map((spline) => ({ ...spline, closed: isClosed(spline) })),
    reference: plate.reference
      ? { ...referenceRect(plate.reference), opacity: plate.reference.opacity }
      : null,
    history: { undo: store.undoLabel, redo: store.redoLabel },
    viewport: state.viewport,
    // What is in hand and not yet part of the document.
    inHand: {
      floating: state.floating !== null,
      drag: state.drag?.kind ?? null,
      draftSpline: state.draft !== null,
    },
    hotkeys: {
      id: hotkeys.id,
      name: hotkeys.name,
      // F1 to F12, in order. "" is a key with nothing on it.
      bindings: Array.from({ length: 12 }, (_, i) => getBinding(hotkeys, i)),
    },
    preferences: prefs,
  };
}

/** The state a copy of the document needs to answer as the real one would. */
function copyOf(store: EditorStore): EditorStore {
  const state = store.getState();
  const copy = new EditorStore({ storage: null });
  copy.openPlate(clonePlate(state.plate), state.fileName, state.filePath);
  const { selection } = state;
  copy.set({
    prefs: state.prefs,
    tool: state.tool,
    brush: state.brush,
    shapeStyle: state.shapeStyle,
    nib: state.nib,
    paintMode: state.paintMode,
    apply: state.apply,
    eraseApply: state.eraseApply,
    pickApply: state.pickApply,
    fillContiguous: state.fillContiguous,
    cursor: state.cursor,
    viewport: state.viewport,
    clipboard: state.clipboard,
    selection: selection ? { ...selection, mask: selection.mask.slice() } : null,
    message: "",
  });
  return copy;
}

/** A plate's layers, as far as telling whether a script changed them goes. */
function layerList(plate: Plate): string[] {
  return plate.layers.map((layer) => layer.name);
}

export class Agent {
  private readonly store: EditorStore;
  private readonly host: AgentHost;
  /** The canvas as it was at revisions that were read, for `changed`. */
  private readonly remembered = new Map<number, Grid>();
  /** Where the history stood when each checkpoint was made. */
  private readonly checkpoints = new Map<string, HistoryEntry | null>();
  private prefsBackup: Preferences | null = null;
  private catalog: Promise<CharacterCatalog> | null = null;

  constructor(store: EditorStore, host: AgentHost) {
    this.store = store;
    this.host = host;
    this.prefsBackup = host.keptPrefs?.() ?? null;
  }

  private document(): DocumentInfo {
    const { fileName, filePath, dirty, revision } = this.store.getState();
    return { fileName, filePath, dirty, revision };
  }

  /** Answer one request. Never throws: a failure is a reply that says so. */
  async handle(request: AgentRequest): Promise<AgentReply> {
    try {
      const result = await this.answer(request);
      this.remember();
      return { ok: true, document: this.document(), result: plain(result) };
    } catch (error) {
      const code = error instanceof AgentError ? error.code : "script";
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, document: this.document(), error: message, code };
    }
  }

  /** Keep the canvas as it is at this revision, so a later `changed` can be answered. */
  private remember(): void {
    const { revision } = this.store.getState();
    if (this.remembered.has(revision)) return;
    this.remembered.set(revision, cloneGrid(this.store.composited()));
    while (this.remembered.size > REMEMBERED) {
      this.remembered.delete(this.remembered.keys().next().value!);
    }
  }

  private grid(layer: LayerRef | undefined): Grid {
    if (layer === undefined || layer === "composite") return this.store.composited();
    const { plate } = this.store.getState();
    return findLayer(plate, resolveLayer(plate, layer))!.grid;
  }

  private answer(request: AgentRequest): unknown {
    switch (request.cmd) {
      case "info":
        return null;
      case "state":
        return describeState(this.store);
      case "view":
        return viewGrid(this.grid(request.layer), {
          rect: request.rect,
          colors: request.colors,
          rulers: request.rulers,
        });
      case "cells":
        return this.cells(request.layer, request.rect);
      case "find":
        return this.find(request);
      case "changed":
        return this.changed(request.since);
      case "run":
        return request.dryRun ? this.dryRun(request) : this.run(request);
      case "undo":
        return this.undo(request);
      case "redo":
        return this.redo(request.steps ?? 1);
      case "checkpoint":
        return this.checkpoint(request.name ?? "checkpoint");
      case "group":
        return this.group(request.since, request.label);
      case "prefs":
        return this.prefs(request.action);
      case "glyphs":
        return this.glyphs(request.chars, request.bitmap === true);
      case "chars":
        return this.chars(request);
      case "png":
        return this.png(request.scale ?? 2, request.editor === true);
      case "reference":
        return this.reference();
      case "show":
        return this.show(request.rect, request.reveal !== false);
      case "export":
        return this.export(request.format);
      case "save":
        return this.save(request.path);
      default:
        throw new AgentError(
          "bad-request",
          `Unknown request "${(request as { cmd?: unknown }).cmd}".`,
        );
    }
  }

  private cells(layer: LayerRef | undefined, rect: Rect | undefined): unknown {
    const grid = this.grid(layer);
    const area = clipRect(grid, rect);
    if (area.width * area.height > MAX_CELLS_READ) {
      throw new AgentError(
        "bad-request",
        `That is ${area.width * area.height} cells. Ask for ${MAX_CELLS_READ} or fewer at a time with --rect.`,
      );
    }
    return { rect: area, rows: cellRows(grid, area) };
  }

  private find(request: Extract<AgentRequest, { cmd: "find" }>): unknown {
    const grid = this.grid(request.layer);
    const { char, fg, bg, attrs, empty } = request;
    const query = {
      ...(char !== undefined ? { char } : {}),
      ...(fg !== undefined ? { fg } : {}),
      ...(bg !== undefined ? { bg } : {}),
      ...(attrs !== undefined ? { attrs } : {}),
      // A search for a colour alone is for what was painted in it.
      ...(empty !== undefined ? { empty } : char === undefined ? {} : { empty: false }),
    };
    const found = findCells(grid, query, request.rect);
    const runs = maskRuns(found.mask, grid.width, grid.height);
    const regions = maskRegions(found.mask, grid.width, grid.height);
    const MAX = 400;
    return {
      count: found.count,
      bounds: found.bounds,
      regions: regions.slice(0, 50),
      regionCount: regions.length,
      // Each run is [x, y, length]: `length` matching cells from (x, y) rightward.
      runs: runs.slice(0, MAX).map((run) => [run.x, run.y, run.length]),
      runsTruncated: runs.length > MAX,
    };
  }

  private changed(since: number): unknown {
    const { revision, plate } = this.store.getState();
    const before = this.remembered.get(since);
    if (!before) {
      throw new AgentError(
        "stale",
        `Revision ${since} is not one that was read recently. Read the canvas again.`,
      );
    }
    const now = this.store.composited();
    if (before.width !== now.width || before.height !== now.height) {
      return {
        since,
        revision,
        resized: {
          from: { width: before.width, height: before.height },
          to: { width: plate.width, height: plate.height },
        },
      };
    }
    const diff = diffGrids(before, now);
    return { since, revision, cells: diff.count, bounds: diff.bounds, rows: diff.rows };
  }

  /** Refuse while something is in hand that a write would land under. */
  private refuseIfBusy(): void {
    const { drag } = this.store.getState();
    if (drag) {
      throw new AgentError("busy", `A ${drag.kind} drag is under way in the window.`);
    }
  }

  private refuseIfStale(ifRevision: number | undefined): void {
    const { revision } = this.store.getState();
    if (ifRevision !== undefined && ifRevision !== revision) {
      throw new AgentError(
        "stale",
        `The document is at revision ${revision}, not ${ifRevision}: it changed since it was read. Read it again.`,
      );
    }
  }

  private async run(request: Extract<AgentRequest, { cmd: "run" }>): Promise<unknown> {
    this.refuseIfBusy();
    this.refuseIfStale(request.ifRevision);
    const { store } = this;
    const label = stepLabel(request.label);
    const script = compileScript(request.code);

    const before = cloneGrid(store.composited());
    const lettering = letteringOf(store.getState().plate);
    const layersBefore = layerList(store.getState().plate);
    const prefsBefore = store.getState().prefs;
    const { scope, logs } = createScope(store, {
      label,
      allowDestructive: request.allowDestructive === true,
      args: request.args,
      referencePixels: this.pixelsOf(store),
    });

    const group = store.beginGroup();
    let value: unknown;
    try {
      value = await script(scope);
    } catch (error) {
      // Nothing half done is left: the cells go back through the history,
      // and the preferences, which are not on it, are put back by hand.
      store.abandonGroup(group);
      if (store.getState().prefs !== prefsBefore) store.restorePreferences(prefsBefore);
      if (error instanceof AgentError) throw error;
      const text = error instanceof Error ? (error.stack ?? error.message) : String(error);
      throw new AgentError("script", `The script failed, and nothing was changed.\n${text}`);
    }
    const stepped = store.endGroup(group, label);
    keepRecents(store, prefsBefore);

    const prefsChanged = changedPrefs(prefsBefore, store.getState().prefs);
    if (prefsChanged.length > 0) this.keepPrefs(prefsBefore);

    const after = store.composited();
    const resized = before.width !== after.width || before.height !== after.height;
    const changed = summarize(before, after);
    const layersAfter = layerList(store.getState().plate);
    if (changed.bounds) this.highlight(changed.bounds);
    store.setMessage(label);

    const notes: string[] = [];
    if (prefsChanged.length > 0) {
      notes.push(
        "Preferences are not undone by Undo. `plates prefs restore` puts them back as they were before this run.",
      );
    }
    // The commonest reason a script draws less than it meant to, and one
    // nothing in its own output would say.
    const { selection } = store.getState();
    if (selection) {
      const { x, y, width, height } = selection.bounds;
      notes.push(
        `There is a selection at ${x},${y} (${width}×${height}), and edits were kept inside it. ` +
          "Pass { clip: false } to edit, or select(null), to write anywhere.",
      );
    }
    // Art that ran out over the frame's rule or into its margin, which
    // nothing on the canvas stops and nothing in the output would say.
    // Not where the title or caption changed: those cells are the frame's.
    const { plate } = store.getState();
    if (!resized && plate.frame.enabled && letteringOf(plate) === lettering) {
      const inside = insideRect(plate);
      const over = changedOutside(before, after, inside);
      if (over > 0) {
        notes.push(
          `${over} changed cell${over === 1 ? " is" : "s are"} outside the frame's inside ` +
            `(${inside.x},${inside.y} ${inside.width}×${inside.height}). ` +
            'If that was not meant, edit with { clip: "frame" }.',
        );
      }
    }

    return {
      result: plain(value),
      logs,
      // The step Undo would take back, or null when the script changed nothing on the history.
      step: stepped ? label : null,
      changed: resized
        ? { ...changed, resized: { width: after.width, height: after.height } }
        : changed,
      layers:
        JSON.stringify(layersBefore) === JSON.stringify(layersAfter)
          ? undefined
          : { before: layersBefore, after: layersAfter },
      preferencesChanged: prefsChanged.length > 0 ? prefsChanged : undefined,
      notes: notes.length > 0 ? notes : undefined,
    };
  }

  /** Run a script against a copy of the document, and say what it would do. */
  private async dryRun(request: Extract<AgentRequest, { cmd: "run" }>): Promise<unknown> {
    const copy = copyOf(this.store);
    const before = cloneGrid(copy.composited());
    const layersBefore = layerList(copy.getState().plate);
    const prefsBefore = copy.getState().prefs;
    const label = stepLabel(request.label);
    const { scope, logs } = createScope(copy, {
      label,
      // The copy is there to be thrown away: nothing done to it is lost.
      allowDestructive: true,
      args: request.args,
      referencePixels: this.pixelsOf(copy),
    });
    let value: unknown;
    try {
      value = await compileScript(request.code)(scope);
    } catch (error) {
      if (error instanceof AgentError) throw error;
      const text = error instanceof Error ? (error.stack ?? error.message) : String(error);
      throw new AgentError("script", `The script failed.\n${text}`);
    }
    keepRecents(copy, prefsBefore);
    const after = copy.composited();
    const resized = before.width !== after.width || before.height !== after.height;
    const changed = summarize(before, after);
    const layersAfter = layerList(copy.getState().plate);
    const shown =
      changed.bounds && changed.bounds.height > MAX_PREVIEW_ROWS
        ? { ...changed.bounds, height: MAX_PREVIEW_ROWS }
        : changed.bounds;
    return {
      dryRun: true,
      result: plain(value),
      logs,
      changed: resized
        ? { ...changed, resized: { width: after.width, height: after.height } }
        : changed,
      layers:
        JSON.stringify(layersBefore) === JSON.stringify(layersAfter)
          ? undefined
          : { before: layersBefore, after: layersAfter },
      preferencesChanged: changedPrefs(prefsBefore, copy.getState().prefs),
      // The changed part of the canvas as it would be, to read before it is real.
      view: shown ? viewGrid(after, { rect: shown }) : undefined,
      viewTruncated: shown !== changed.bounds ? true : undefined,
    };
  }

  /** A way for a script to decode the reference image, where the host can. */
  private pixelsOf(store: EditorStore): (() => Promise<Pixels | null>) | undefined {
    const { host } = this;
    if (!host.referencePixels) return undefined;
    return () => host.referencePixels!(store);
  }

  /**
   * Fold every step since a checkpoint into one, as though it had been
   * one run. Only steps automation took: a stroke the person made in the
   * window in the meantime is theirs, and is not folded into a step named
   * for something else.
   */
  private group(since: string, label: string | undefined): unknown {
    this.refuseIfBusy();
    const { store } = this;
    const { history } = store.getState();
    if (!this.checkpoints.has(since)) {
      throw new AgentError("bad-request", `There is no checkpoint "${since}".`);
    }
    const mark = this.checkpoints.get(since)!;
    const at = mark === null ? 0 : history.entries.indexOf(mark) + 1;
    if (mark !== null && (at === 0 || at > history.position)) {
      throw new AgentError(
        "stale",
        `The checkpoint "${since}" is no longer in the history: the steps before it were undone or replaced.`,
      );
    }
    const taken = history.entries.slice(at, history.position);
    if (taken.length === 0) {
      throw new AgentError("bad-request", `Nothing has been done since the checkpoint "${since}".`);
    }
    const theirs = taken.filter((entry) => !entry.label.startsWith(STEP_PREFIX));
    if (theirs.length > 0) {
      throw new AgentError(
        "stale",
        `Since "${since}" the window has taken steps of its own (${theirs
          .map((entry) => entry.label)
          .join(", ")}). Automation cannot fold them.`,
      );
    }
    const name = stepLabel(label ?? since);
    store.endGroup({ history, mark: { position: at, limit: history.limit } }, name);
    return { grouped: taken.length, steps: taken.map((entry) => entry.label), step: name };
  }

  private highlight(rect: Rect): void {
    const id = this.store.showHighlight(rect);
    setTimeout(() => {
      this.store.clearHighlight(id);
    }, HIGHLIGHT_MS);
  }

  private show(rect: Rect, reveal: boolean): unknown {
    const { plate } = this.store.getState();
    const area = clipRect(plate, rect);
    if (area.width === 0 || area.height === 0) {
      throw new AgentError("bad-request", "That rectangle is outside the canvas.");
    }
    if (reveal) this.store.reveal(area);
    this.highlight(area);
    return { shown: area };
  }

  private undo(request: Extract<AgentRequest, { cmd: "undo" }>): unknown {
    this.refuseIfBusy();
    const { store } = this;
    const { history } = store.getState();
    let steps = 0;
    const taken: string[] = [];
    const back = () => {
      taken.push(store.undoLabel ?? "");
      store.undo();
      steps++;
    };
    if (request.to !== undefined) {
      if (!this.checkpoints.has(request.to)) {
        throw new AgentError("bad-request", `There is no checkpoint "${request.to}".`);
      }
      const mark = this.checkpoints.get(request.to)!;
      const at = mark === null ? 0 : history.entries.indexOf(mark) + 1;
      if (mark !== null && (at === 0 || at > history.position)) {
        throw new AgentError(
          "stale",
          `The checkpoint "${request.to}" is no longer in the history: the steps before it were undone or replaced.`,
        );
      }
      while (history.position > at && store.canUndo) back();
    } else {
      for (let i = 0; i < (request.steps ?? 1) && store.canUndo; i++) back();
    }
    return { undone: steps, steps: taken, next: store.undoLabel };
  }

  private redo(count: number): unknown {
    this.refuseIfBusy();
    const taken: string[] = [];
    for (let i = 0; i < count && this.store.canRedo; i++) {
      taken.push(this.store.redoLabel ?? "");
      this.store.redo();
    }
    return { redone: taken.length, steps: taken };
  }

  private checkpoint(name: string): unknown {
    const { history } = this.store.getState();
    this.checkpoints.set(name, history.entries[history.position - 1] ?? null);
    return { checkpoint: name, after: this.store.undoLabel };
  }

  private keepPrefs(prefs: Preferences | null): void {
    this.prefsBackup = prefs;
    this.host.keepPrefs?.(prefs);
  }

  private prefs(action: "status" | "restore"): unknown {
    const backup = this.prefsBackup;
    if (action === "status") {
      return {
        kept: backup !== null,
        wouldRestore: backup ? changedPrefs(this.store.getState().prefs, backup) : [],
      };
    }
    if (!backup) {
      throw new AgentError(
        "bad-request",
        "No script has changed the preferences. There is nothing to reset.",
      );
    }
    const restored = changedPrefs(this.store.getState().prefs, backup);
    this.store.restorePreferences(backup);
    this.keepPrefs(null);
    this.store.setMessage("Automation: Restored preferences");
    return { restored };
  }

  private async glyphs(text: string, bitmap: boolean): Promise<unknown> {
    const chars = [...new Set(toGraphemes(text))].filter((char) => char.trim() !== "");
    const { font } = this.store.getState().plate;
    const known = (await this.host.glyphs?.(chars, font, { bitmap })) ?? {};
    return {
      font: font.family,
      glyphs: chars.map((char) => ({
        char,
        codePoint: codePointLabel(char),
        // How many cells it takes on the canvas.
        width: cellWidth(char),
        // Whether the plate's own font has it, and failing that whether
        // any font on the machine draws it. Null where that is not known.
        inFont: known[char]?.inFont ?? null,
        drawn: known[char]?.drawn ?? null,
        // Where the ink falls, as fractions of the cell the character
        // takes, measured from the canvas's own drawing. Null without a page.
        ink: known[char]?.ink ?? null,
      })),
    };
  }

  private async chars(request: Extract<AgentRequest, { cmd: "chars" }>): Promise<unknown> {
    this.catalog ??= loadCatalog();
    const catalog = await this.catalog;
    const query = request.query?.trim() ?? "";
    let entries: CharEntry[];
    let blocks: string[] | undefined;
    if (request.block !== undefined || request.category !== undefined) {
      const shelf =
        request.block !== undefined
          ? blockShelf(catalog, request.block)
          : categoryShelf(catalog, request.category!);
      if (!shelf) {
        const names =
          request.block !== undefined
            ? blockNames(catalog)
            : catalog.categories.map((c) => `${c.name} (${c.id})`);
        throw new AgentError(
          "bad-request",
          request.block !== undefined
            ? `There is no block "${request.block}". The blocks are: ${names.join(", ")}.`
            : `There is no category "${request.category}". The categories are: ${names.join(", ")}.`,
        );
      }
      blocks = shelf.names;
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      entries = shelf.entries.filter((entry) =>
        terms.every((term) => entry.name.toLowerCase().includes(term)),
      );
    } else if (query) {
      entries = searchCatalog(catalog, query, { limit: Number.MAX_SAFE_INTEGER });
    } else {
      throw new AgentError("bad-request", "Give something to search for, a block or a category.");
    }

    const total = entries.length;
    const skip = Math.max(0, Math.floor(request.skip ?? 0));
    // A whole shelf is listed whole unless a limit says otherwise; a
    // search, which ranks, stops at its best few.
    let limit = request.limit ?? (blocks ? total : 40);
    if (request.sheet) limit = Math.min(limit, MAX_SHEET);
    const shown = entries.slice(skip, skip + Math.max(0, limit));
    const result: Record<string, unknown> = {
      ...(blocks ? { blocks } : {}),
      total,
      ...(shown.length < total ? { from: skip, to: skip + shown.length } : {}),
      chars: shown.map((entry) => ({
        char: entry.char,
        name: entry.name,
        codePoint: codePointLabel(entry.char),
        width: entry.width,
      })),
    };
    if (request.sheet) {
      if (!this.host.charSheet) {
        throw new AgentError(
          "unsupported",
          "A picture needs the app: open the document in Ascii Plates and ask again without --file.",
        );
      }
      const { font } = this.store.getState().plate;
      const what = blocks ? blocks.join(", ") : `"${query}"`;
      const range = shown.length < total ? ` (${skip + 1}-${skip + shown.length} of ${total})` : "";
      result.sheet = await this.host.charSheet(
        shown.map((entry) => ({
          char: entry.char,
          label: codePointLabel(entry.char).replace(/U\+/g, ""),
        })),
        font,
        `${what}${query && blocks ? ` matching "${query}"` : ""}${range} in ${font.family} ${font.size}px`,
      );
    }
    return result;
  }

  private async png(scale: number, editor: boolean): Promise<unknown> {
    if (!this.host.png) {
      throw new AgentError(
        "unsupported",
        "A PNG needs the app: open the document in Ascii Plates and ask again without --file.",
      );
    }
    this.store.commitFloating();
    return this.host.png(this.store, { scale: Math.max(1, Math.min(4, scale)), editor });
  }

  private async reference(): Promise<unknown> {
    const { reference } = this.store.getState().plate;
    if (!reference) return null;
    const image = (await this.host.reference?.(this.store)) ?? null;
    return {
      // Where it sits, in cells. It may reach outside the canvas.
      rect: referenceRect(reference),
      opacity: reference.opacity,
      naturalWidth: reference.naturalWidth,
      naturalHeight: reference.naturalHeight,
      shown: this.store.getState().prefs.showReference,
      image,
    };
  }

  private export(format: "txt" | "ans" | "ans24" | "plate"): unknown {
    this.store.commitFloating();
    const { plate } = this.store.getState();
    if (format === "plate") return { contents: serializePlate(plate) };
    if (format === "txt") return { contents: plateToText(plate) };
    return { contents: plateToAnsi(plate, { truecolor: format === "ans24" }) };
  }

  private async save(path: string | undefined): Promise<unknown> {
    this.refuseIfBusy();
    this.store.commitFloating();
    const state = this.store.getState();
    const target = path ?? state.filePath;
    if (!target) {
      throw new AgentError(
        "bad-request",
        `"${state.fileName}" has never been saved and has no file. Give a path to save it to.`,
      );
    }
    await this.host.write(target, serializePlate(state.plate));
    this.store.markSaved(baseName(target), target);
    return { saved: target };
  }
}
