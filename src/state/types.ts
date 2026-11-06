/**
 * Editor state shape.
 *
 * The plate itself holds mutable grids that edits write through in place,
 * so state carries a revision counter: anything derived from the plate
 * re-reads when the revision changes.
 */

import type { ColorRef } from "@/core/colors";
import type { Grid } from "@/core/grid";
import type { History } from "@/core/history";
import type { HotkeySet } from "@/core/hotkeys";
import type { PasteMode } from "@/core/paint";
import type { Plate } from "@/core/plate";
import type { Selection, SelectionMode } from "@/core/selection";
import type { FontSpec, Viewport } from "@/render/metrics";

export type ToolId =
  | "type"
  | "brush"
  | "line"
  | "fill"
  | "erase"
  | "select"
  | "lasso"
  | "dropper"
  | "crop";

export interface ToolDef {
  id: ToolId;
  name: string;
  /** Single-key shortcut, shown in the tool's tooltip. */
  key: string;
  hint: string;
}

export const TOOLS: readonly ToolDef[] = [
  { id: "type", name: "Type", key: "t", hint: "Click a cell, then type" },
  { id: "brush", name: "Brush", key: "b", hint: "Drag to paint; shift-click to line" },
  { id: "line", name: "Line", key: "l", hint: "Drag from one end to the other" },
  { id: "fill", name: "Fill", key: "g", hint: "Click to flood fill matching cells" },
  { id: "erase", name: "Erase", key: "e", hint: "Drag to clear cells" },
  { id: "select", name: "Select", key: "s", hint: "Drag a box; drag inside it to move" },
  { id: "lasso", name: "Lasso", key: "q", hint: "Trace a shape to select it" },
  { id: "dropper", name: "Dropper", key: "i", hint: "Click to pick up a cell" },
  { id: "crop", name: "Crop", key: "c", hint: "Drag a box, then Enter to crop" },
];

/** Which parts of a cell a paint operation writes. */
export interface ApplyFlags {
  char: boolean;
  fg: boolean;
  bg: boolean;
}

export interface Brush {
  char: string;
  fg: ColorRef;
  bg: ColorRef;
}

export interface Point {
  x: number;
  y: number;
}

/** Preferences that outlive a document and are persisted. */
export interface Preferences {
  font: FontSpec;
  showGrid: boolean;
  showGuides: boolean;
  hotkeySets: HotkeySet[];
  activeHotkeySetId: string;
  recentChars: string[];
  pasteMode: PasteMode;
}

export interface EditorState {
  plate: Plate;
  history: History;
  /** Bumped on every change, including in-place writes to a layer grid. */
  revision: number;

  /** Display name of the open document. */
  fileName: string;
  /** Filesystem path, when the host provides one. */
  filePath: string | null;
  dirty: boolean;

  tool: ToolId;
  brush: Brush;
  apply: ApplyFlags;
  selection: Selection | null;
  cursor: Point;
  /** Cell under the pointer, or null when it is away from the canvas. */
  hover: Point | null;

  /** In-progress drag, used for previews; null when idle. */
  drag: DragState | null;

  clipboard: Grid | null;
  viewport: Viewport;
  /**
   * Incremented to ask the canvas to fit the plate in view. Only the canvas
   * knows how large the viewport is, so the request travels rather than the
   * computation.
   */
  fitRequest: number;
  prefs: Preferences;

  /** Transient line of text for the status bar. */
  message: string;
}

export type DragState =
  | { kind: "paint"; last: Point; erasing: boolean }
  | { kind: "line"; from: Point; to: Point; erasing: boolean }
  | { kind: "marquee"; from: Point; to: Point; mode: SelectionMode }
  | { kind: "lasso"; points: Point[]; mode: SelectionMode }
  | {
      kind: "move";
      from: Point;
      to: Point;
      /** The lifted cells, travelling with the drag. */
      floating: Grid;
      /** Where the lifted cells currently sit. */
      at: Point;
      /** The selection as it was when the drag began. */
      base: Selection;
    }
  | { kind: "crop"; from: Point; to: Point }
  | { kind: "pan"; from: Point; origin: Viewport };
