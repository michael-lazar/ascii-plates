/**
 * Editor state shape.
 *
 * The plate itself holds mutable grids that edits write through in place,
 * so state carries a revision counter: anything derived from the plate
 * re-reads when the revision changes.
 */

import type { Rect } from "@/core/border";
import type { ColorRef, Theme } from "@/core/colors";
import type { CropGrip } from "@/core/crop";
import {
  ATTR_BLINK,
  ATTR_BOLD,
  ATTR_ITALIC,
  ATTR_REVERSE,
  ATTR_STRIKE,
  ATTR_UNDERLINE,
  type CellAttrs,
  type Grid,
} from "@/core/grid";
import type { History } from "@/core/history";
import type { HotkeyEdits, HotkeySet } from "@/core/hotkeys";
import type { Nib } from "@/core/nib";
import type { FillPlan, PasteMode, RunPhase } from "@/core/paint";
import type { NewDocumentDefaults, Plate } from "@/core/plate";
import type { RulerMark } from "@/core/rulerMarks";
import type { Selection, SelectionMode } from "@/core/selection";
import type { ShapeKind, ShapeStyle } from "@/core/shapes";
import { MIN_SPLINE_POINTS, type Spline, type SplineGrip, type SplineId } from "@/core/spline";
import type { FontSpec, Viewport } from "@/render/metrics";
import type { Backdrop, CursorStyle } from "@/render/renderer";

/** The window's light or dark chrome, or the system's: Appearance, in Settings. */
export type AppearanceSetting = "system" | "light" | "dark";

export const APPEARANCE_SETTINGS: readonly AppearanceSetting[] = ["system", "light", "dark"];

export type ToolId =
  | "type"
  | "brush"
  | "line"
  | "box"
  | "ellipse"
  | "fill"
  | "erase"
  | "stamp"
  | "select"
  | "lasso"
  | "dropper"
  | "spline"
  | "reference"
  | "crop"
  | "pan";

export interface ToolDef {
  id: ToolId;
  name: string;
  hint: string;
  /** The hint while the tool is in Replace mode, for the tools that take it. */
  replaceHint?: string;
}

/**
 * The drawing tools come first.
 *
 * Only the first eight get a Ctrl+digit accelerator (see NUMBERED_TOOLS),
 * so the order decides which ones have a number: the tools a drawing
 * session lives in. The rest are picked from the tool column.
 *
 * The column is two buttons wide, so the tools go in pairs. The eight
 * that write to the canvas come first and take the numbers: Text and
 * Brush, Erase and Fill, then the Stamp, the Line, and Box beside
 * Ellipse. The rest change nothing on the canvas by themselves: the two
 * selection tools on a row of their own, the Dropper beside the Pan (the
 * two looking tools, each with a key held for it under any other tool:
 * Alt and Space), the Spline beside the Reference (the two that lay
 * things to compose against), and the Crop. The Spline is hidden for now
 * (HIDDEN_TOOLS), which puts the Reference beside the Crop.
 *
 * There are no single-letter shortcuts for tools. They used to be the
 * letters other editors teach, but a bare letter pressed while a drawing
 * tool was in hand changed tools when the hand meant to type it, and the
 * Text tool had to switch every one of them off anyway.
 *
 * The hints are the only place most gestures are written down, since the
 * keyboard shortcuts sheet went. These still work but no hint names them:
 *
 * - Text: Tab / Shift+Tab jump four columns, Home / End (or Cmd+Left /
 *   Cmd+Right on a Mac) go to the row's ends, Cmd+Up / Cmd+Down (Ctrl+Home
 *   / Ctrl+End elsewhere) to the top and bottom rows, Enter goes to the
 *   next row, Backspace erases and steps back -- or clears the selection
 *   when there is one -- and F1–F12 type the active hotkey set's bindings.
 * - Brush and Erase: Shift-click strokes straight on from where the last
 *   stroke ended.
 * - Line: Shift snaps it down, across, or to a stair of one, two, three
 *   or more cells a row.
 * - Brush, Erase, Line, Box, Ellipse and Fill: Alt-click picks up the cell
 *   as the Dropper does, and keeps the tool.
 * - Stamp: Alt-drag picks up the other way from the Copy/Cut switch, and
 *   with a stamp loaded takes a new one without Esc first; right-drag
 *   erases; Esc puts cut cells back, or else clears the stamp.
 * - Spline: Alt-click on the curve adds a point, Shift snaps a point
 *   placed to 15-degree steps from the one before and a drag to 15-degree
 *   steps from where it started, double-click finishes the path,
 *   Enter finishes and Esc abandons, Backspace / Delete takes back the
 *   last point mid-path and otherwise removes the selected point or guide.
 * - Reference: Shift-drag a corner keeps the proportions, Alt-drag a
 *   handle resizes about the middle, the arrows
 *   nudge a cell and Alt+arrows a tenth of one, and a picture dropped or
 *   pasted anywhere sets it.
 * - Anywhere: Space-drag or middle-drag pans, Ctrl/Cmd+wheel or a pinch zooms about the
 *   pointer, the arrows carry a lifted block a cell at a time (ten with
 *   Shift), Shift+arrows select from the cursor, and Esc cancels a drag,
 *   resets a crop, or else deselects.
 */
/**
 * What a paste says as it lands, since placing it waits on Enter or Esc,
 * keys nobody would guess. A message like any other, so it goes at the
 * next click or key press, as the crop tool's hint does.
 */
export const PASTE_HINT = "Drag to move the selection. Press Enter to place it or Esc to cancel.";

/**
 * What the Stamp says once it holds something, said once as PASTE_HINT
 * is: Esc is how it is emptied, and nobody would guess that either.
 */
export const STAMP_LOADED_HINT = "Click to stamp, or press Esc to clear the stamp";

/** What the Stamp says when a click on a cell that shows nothing is refused. */
export const STAMP_NOTHING_MESSAGE = "Nothing to pick up";

/**
 * What the Spline tool says as a spline is begun, said once as PASTE_HINT
 * is: how it ends is not on the canvas, and the bar's Cancel and Finish
 * are where the eye is not.
 */
export const SPLINE_DRAWING_HINT = "Click to add points. Press Enter to finish or Esc to cancel.";

/**
 * Whether a spline being drawn has a line to keep yet: Finish, Enter and
 * a double-click wait for a second point, since one is dropped.
 */
export function draftCanFinish(draft: Spline | null): boolean {
  return draft !== null && draft.points.length >= MIN_SPLINE_POINTS;
}

/**
 * What the Stamp says while cut cells follow the pointer. Delete is
 * named here and nowhere else on screen.
 */
export const STAMP_LIFTED_HINT =
  "Click to place the cells. Press Esc to cancel or Delete to remove them.";

export const TOOLS: readonly ToolDef[] = [
  { id: "type", name: "Text", hint: "Click a cell and type" },
  {
    id: "brush",
    name: "Brush",
    hint: "Drag to paint. Right-drag to erase.",
    replaceHint: "Drag to replace a color. Right-drag to erase.",
  },
  { id: "erase", name: "Erase", hint: "Drag to erase cells" },
  { id: "fill", name: "Fill", hint: "Click to fill an area of identical cells" },
  { id: "stamp", name: "Stamp", hint: "Click or drag to pick up cells" },
  {
    id: "line",
    name: "Line",

    hint: "Drag to draw a straight line. Right-drag to erase along it.",
    replaceHint: "Drag a line to replace a color. Right-drag to erase along it.",
  },
  {
    id: "box",
    name: "Box",
    hint: "Drag to draw a box. Hold Shift for a square.",
    replaceHint: "Drag a box to replace a color. Hold Shift for a square.",
  },
  {
    id: "ellipse",
    name: "Ellipse",

    hint: "Drag from the center to draw an ellipse. Hold Shift for a circle.",
    replaceHint: "Drag an ellipse from its center to replace a color. Hold Shift for a circle.",
  },
  {
    id: "select",
    name: "Select",

    hint: "Drag to select an area. Drag inside the selection to move it.",
  },
  { id: "lasso", name: "Lasso", hint: "Drag around an area to select it" },
  {
    id: "dropper",
    name: "Dropper",

    hint: "Click a cell to pick up its character and colors",
  },
  { id: "pan", name: "Pan", hint: "Drag to move the view" },
  {
    id: "spline",
    name: "Spline",

    hint: "Click to add points. Drag a point to move it, or Alt-click to remove it.",
  },
  {
    id: "reference",
    name: "Reference",

    hint: "Drag to move the image. Drag a handle to resize it.",
  },
  {
    id: "crop",
    name: "Crop",

    hint: "Drag the edges of the crop area, then press Enter to crop",
  },
];

/**
 * How the painting tools lay a stroke down.
 *
 * Paint writes the brush over the cells, the parts Affects asks for.
 * Replace leaves the characters and attributes alone, and changes
 * only the colors that are the background color to the foreground color:
 * the background swatch is what it finds, the foreground what it paints,
 * which is the rule Moebius's Replace Colour and Photoshop's Background
 * Swatch sampling use. A string rather than a flag, so that another
 * mode is one more value.
 */
export type PaintMode = "paint" | "replace";

export const PAINT_MODES: readonly PaintMode[] = ["paint", "replace"];

/**
 * Whether a tool takes the paint mode: the ones that lay the brush along
 * a stroke. Fill is not one -- every cell it reaches is the same, so a
 * replace inside it is a plain fill or nothing -- and neither is Text,
 * which writes what the keyboard sends.
 */
export function takesPaintMode(tool: ToolId): boolean {
  return tool === "brush" || tool === "line" || shapeFor(tool) !== null;
}

/**
 * Tools kept in the code but given no button, so nothing in the window
 * picks them up. The Spline tool is parked here while its look is
 * reconsidered: its splines still load, save and draw, and the View
 * menu's switch for them stays.
 */
export const HIDDEN_TOOLS: ReadonlySet<ToolId> = new Set<ToolId>(["spline"]);

/** The tools the tool column shows, in TOOLS' order. */
export const SHOWN_TOOLS: readonly ToolDef[] = TOOLS.filter((def) => !HIDDEN_TOOLS.has(def.id));

/** A tool's hint as it stands in the given paint mode. */
export function toolHint(def: ToolDef, mode: PaintMode): string {
  return mode === "replace" && def.replaceHint ? def.replaceHint : def.hint;
}

/**
 * How many tools, from the front of TOOLS, Ctrl+1 to Ctrl+8 pick.
 *
 * Eight rather than nine because Ctrl+9 is Fit to Window, as in the View
 * menu, and Ctrl+0 is Actual Size beside it.
 */
export const NUMBERED_TOOLS = 8;

/**
 * The shape a tool drags out, or null when it is not a shape tool.
 * The two ids line up with the two shapes, which keeps the mapping honest.
 */
export function shapeFor(tool: ToolId): ShapeKind | null {
  return tool === "box" || tool === "ellipse" ? tool : null;
}

/**
 * Whether the nib has anything to do, given the tool and the shape style.
 *
 * The nib is what a stroke is drawn with, so it belongs to the tools that
 * draw one. A filled shape has no stroke -- its extent is the box that was
 * dragged -- and nothing else on the toolbar writes a run of cells at all.
 */
export function usesNib(tool: ToolId, shapeStyle: ShapeStyle): boolean {
  if (tool === "brush" || tool === "erase" || tool === "line") return true;
  return shapeFor(tool) !== null && shapeStyle === "outline";
}

/**
 * Whether the tool offers a choice of nib shape, or only a size.
 *
 * The shapes draw with the nib that matches them, so an outline is as
 * thick all the way round. Box takes the square: its edges run only
 * across and down, and its corners stay corners, where a disc would round
 * them. Ellipse takes the circle: a square is widest across its diagonal,
 * so it thickens the ring wherever the curve runs at a slant.
 */
export function choosesNibShape(tool: ToolId): boolean {
  return shapeFor(tool) === null;
}

/** The nib a tool actually draws with: the live one, or the shape's own. */
export function toolNib(tool: ToolId, nib: Nib): Nib {
  if (choosesNibShape(tool)) return nib;
  return { shape: tool === "ellipse" ? "circle" : "square", size: nib.size };
}

/**
 * Whether the paste mode means anything under a tool.
 *
 * The three tools whose business is a block of cells rather than a
 * stroke: the selection tools are how one is lifted and where Ctrl+V
 * lands it, and the Stamp picks one up and puts it down. How a block
 * covers what is under it belongs to all three.
 */
export function pastes(tool: ToolId): boolean {
  return tool === "select" || tool === "lasso" || tool === "stamp";
}

/** Whether the Stamp picks up a copy of the cells or cuts them out. */
export type StampPick = "copy" | "cut";

/**
 * Where a block of the given size is held under the pointer: by its
 * middle, as the brush's nib is. Where there is no middle, an even
 * width or height, it leans down and to the right, as an even nib does.
 */
export function stampHold(width: number, height: number): Point {
  return { x: Math.floor((width - 1) / 2), y: Math.floor((height - 1) / 2) };
}

/**
 * The bare key that picks each paste mode, its first letter. Live only
 * where the mode shows on the options bar, and never in the Text tool,
 * where a letter is typed.
 */
export const PASTE_MODE_KEYS: Readonly<Record<PasteMode, string>> = {
  transparent: "T",
  over: "O",
  under: "U",
};

/**
 * What the canvas is being asked to do with the view: fit the plate to
 * the window, centred, or scroll as little as it takes to show some
 * cells -- the text cursor moved from the keyboard, the cells an undo put
 * back -- or leave the view as it was put back after a reload. Bumped by
 * id, so asking twice fits twice.
 */
export type ViewRequest =
  | { kind: "fit"; id: number }
  | { kind: "reveal"; rect: Rect; id: number }
  /** The view stands as the store has it: a plate opened with this is not fitted. */
  | { kind: "hold"; id: number };

/**
 * What the character picker is being asked to show.
 *
 * Bumped like a ViewRequest, so asking for the same character twice is
 * two requests: the picker may have been scrolled away from it between.
 */
export interface PickerRequest {
  char: string;
  id: number;
}

/** The four parts of a cell, named the way the controls for them are. */
export type Channel = "char" | "fg" | "bg" | "attr";

/**
 * Which of the four a tool will actually consult the apply flags for.
 *
 * The flags are not uniform and never were, so the controls for them
 * should not be either. `brushCell` composes a cell out of all four, and
 * the brush, the line, the two shapes and the fill all paint through it.
 * Type writes whatever the keyboard sent, so its character is not a choice
 * -- only the two colours and the attributes are. Erase clears a cell
 * outright and never looks, and nothing else writes a cell at all.
 */
export function writableChannels(tool: ToolId): readonly Channel[] {
  if (tool === "type") return ["fg", "bg", "attr"];
  if (tool === "brush" || tool === "line" || tool === "fill") return ["char", "fg", "bg", "attr"];
  return shapeFor(tool) !== null ? ["char", "fg", "bg", "attr"] : [];
}

/**
 * Whether choosing a character out of the palette changes anything here.
 *
 * Picking one is a thing you do in order to draw with it, so the tools
 * that would write it keep their place and the rest hand over to the
 * brush: in the eraser or the crop tool the click would otherwise load a
 * brush that nothing was about to use, and so appear to do nothing at all.
 * Type is on the wrong side of this line on purpose -- it writes what the
 * keyboard sends, not what the palette holds.
 */
export function writesBrushChar(tool: ToolId): boolean {
  if (tool === "brush" || tool === "line" || tool === "fill") return true;
  return shapeFor(tool) !== null;
}

/**
 * Whether what the keyboard sends is written at the cursor.
 *
 * Only in the Text tool. Everywhere else a character typed by accident
 * would land wherever the cursor was last left, out of sight of the
 * stroke being drawn, and the bare keys are free for the tool's own
 * commands: X and D for the colours, the brackets for the nib.
 */
export function typesText(tool: ToolId): boolean {
  return tool === "type";
}

/**
 * Whether a selection means anything to a tool, and so survives choosing
 * it.
 *
 * The two that make one, and the one that moves the view. A selection is
 * a gesture's result rather than a mode the editor sits in, and ants
 * left crawling under a tool that has nothing to do with them say the
 * opposite: that the next thing drawn will somehow be about that
 * rectangle. Picking up the eraser is as plain a statement as there is
 * that the selecting is finished with.
 *
 * Panning is not. It moves the window, not the artwork, which is the
 * same reason space-drag pans without changing tool at all -- losing a
 * selection for having scrolled to look at something would be a strange
 * price to pay.
 *
 * What this costs is worth saying out loud: a selection can no longer be
 * made and then painted inside, since taking up the brush is what clears
 * it. Masks are the feature for stencilling a layer -- made from a
 * selection, kept on the layer, invertible, and still there tomorrow --
 * so that was the same idea offered a second time in a form that nothing
 * on screen distinguished from an idle marquee.
 */
export function keepsSelection(tool: ToolId): boolean {
  return tool === "select" || tool === "lasso" || tool === "pan";
}

/**
 * Everything a fill's plan depends on. While none of it has changed, a
 * plan made on the press is the fill the release would work out again.
 */
export type FillBasis = Pick<
  EditorState,
  "revision" | "plate" | "selection" | "brush" | "apply" | "fillContiguous"
>;

/** The basis a fill planned now would be made from. */
export function fillBasis(state: EditorState): FillBasis {
  const { revision, plate, selection, brush, apply, fillContiguous } = state;
  return { revision, plate, selection, brush, apply, fillContiguous };
}

/** Whether a fill planned on one basis still holds on another. */
export function sameFillBasis(a: FillBasis, b: FillBasis): boolean {
  return (Object.keys(a) as Array<keyof FillBasis>).every((key) => a[key] === b[key]);
}

/**
 * A block of cells lifted off the layer and not yet set down.
 *
 * A move is not finished when the mouse comes up. The cells are held
 * here, out of the layer, and go on being held -- through a release,
 * through a second drag that nudges them further -- until something
 * commits them: a press outside, a change of tool, a key. Until then the
 * block can be moved again without picking up whatever it last landed on,
 * which is the thing that made repeated nudges destructive.
 *
 * The erase that lifted it lives in an open stroke transaction, so the
 * lift and the eventual landing commit together, as one undo step.
 */
export interface Floating {
  /** The cells, as they were lifted. */
  grid: Grid;
  /** Where the block's top-left corner sits now. */
  at: Point;
  /**
   * Its outline, as a stencil the size of the block rather than of the
   * plate, so the part of it hanging off an edge is kept: a block pasted
   * over the edge and carried back on is selected all the way across.
   */
  shape: Selection;
  /**
   * Where its top-left corner started: where it was lifted from, or where
   * it was pasted. A block that is still there has not been moved.
   */
  home: Point;
  /**
   * The selection before the block was taken up, which undoing its
   * landing puts back: the one it was lifted with, or for a paste
   * whatever was selected before it.
   */
  before: Selection | null;
  /**
   * Whether it came off the clipboard rather than off the layer. A pasted
   * block left no hole behind, so letting it go puts nothing back -- it
   * is dropped -- and it lands as a Paste rather than a Move.
   */
  pasted?: boolean;
  /**
   * Whether the Stamp cut it out, rather than a selection being lifted.
   * It follows the pointer rather than a drag, is held by no selection,
   * and lands as Move cells.
   */
  stamp?: boolean;
}

/**
 * The guide being worked on, and which of its points is in hand.
 *
 * A selection rather than a fact about the document, so it lives here and
 * not on the plate: which guide the options bar is about is no more part
 * of the plate than which cell the cursor is on.
 */
export interface ActiveSpline {
  id: SplineId;
  point: number | null;
}

/** Which parts of a cell a paint operation writes. */
export interface ApplyFlags {
  char: boolean;
  fg: boolean;
  bg: boolean;
  /** All six attributes together, as one part. */
  attr: boolean;
}

export interface Brush {
  char: string;
  fg: ColorRef;
  bg: ColorRef;
  /** The attributes the character is written in. */
  attrs: CellAttrs;
}

export type AttrId = "bold" | "italic" | "underline" | "strike" | "blink" | "reverse";

export interface AttrDef {
  id: AttrId;
  bit: CellAttrs;
  name: string;
  /** The letter the accelerator is on, with or without Shift. */
  key: string;
  shift: boolean;
  /** Undo labels, for setting the style on a selection and taking it off. */
  setLabel: string;
  clearLabel: string;
}

/**
 * The six switches between the tools and the view toggles.
 *
 * Each is on a modifier, never a bare letter, so that a bare letter is
 * always a character. Strikethrough has no letter of its own in any editor, so it
 * takes the one Pages and Google Docs give it. Blink is Bold's letter
 * with Shift. Reverse is on R. It was on V, for reverse video, but Shift
 * and V is a paste of some kind everywhere else -- paste and match style,
 * paste in place, paste as plain text -- and an attribute switched on by a
 * reach for Paste is a change nobody sees being made.
 */
export const ATTRS: readonly AttrDef[] = [
  {
    id: "bold",
    bit: ATTR_BOLD,
    name: "Bold",
    key: "b",
    shift: false,
    setLabel: "Bold",
    clearLabel: "Remove bold",
  },
  {
    id: "italic",
    bit: ATTR_ITALIC,
    name: "Italic",
    key: "i",
    shift: false,
    setLabel: "Italic",
    clearLabel: "Remove italic",
  },
  {
    id: "underline",
    bit: ATTR_UNDERLINE,
    name: "Underline",
    key: "u",
    shift: false,
    setLabel: "Underline",
    clearLabel: "Remove underline",
  },
  {
    id: "strike",
    bit: ATTR_STRIKE,
    name: "Strikethrough",
    key: "x",
    shift: true,
    setLabel: "Strike through",
    clearLabel: "Remove strikethrough",
  },
  {
    id: "blink",
    bit: ATTR_BLINK,
    name: "Blink",
    key: "b",
    shift: true,
    setLabel: "Blink",
    clearLabel: "Remove blink",
  },
  {
    id: "reverse",
    bit: ATTR_REVERSE,
    name: "Reverse",
    key: "r",
    shift: true,
    setLabel: "Reverse",
    clearLabel: "Remove reverse",
  },
];

export function attrDef(id: AttrId): AttrDef {
  return ATTRS.find((def) => def.id === id)!;
}

export interface CharDrag {
  char: string;
  cell: Point | null;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * The sidebar's panels, in the order they are stacked out of the box.
 *
 * Each one can be lifted out of the column and left loose over the canvas,
 * so each needs a name to be remembered by. The order is no longer fixed
 * by this list -- dropping a panel back at a different height in the column
 * rewrites it -- so this is only where a fresh install starts.
 *
 * There was a View panel once; its font went to the Document panel as
 * part of the plate, its three switches went to the foot of the tool
 * column, and its zoom field went altogether. The Document panel was
 * then the font and two size fields; the size went, since crop, the
 * size in the status bar and Canvas Size all set it, and what was left
 * became the Font panel. The Font and Frame panels then went back into
 * one Document panel, with the size fields again.
 */
export const PANEL_IDS = ["colors", "characters", "layers", "document", "frame"] as const;

export type PanelId = (typeof PANEL_IDS)[number];

/** Where one panel is, and -- when it is loose -- whereabouts. */
export interface PanelPlacement {
  /** Loose over the canvas rather than docked in the sidebar column. */
  floating: boolean;
  /**
   * The top-left corner, in viewport pixels. Only read while floating,
   * but kept across a dock so putting one back and pulling it out again
   * returns it to where it was rather than to the corner.
   */
  x: number;
  y: number;
  /**
   * Position in the floating stack, lowest first.
   *
   * Renumbered 0..n-1 on every change rather than counted upwards, so the
   * ladder stays short enough to add to a z-index without running into
   * the one the modal sits on.
   */
  z: number;
  /**
   * How much wider and taller than its docked size the panel has been
   * made while floating, in pixels. Only the Characters panel resizes, so
   * for the rest these stay at zero. Kept across a dock, as the corner is.
   */
  growX: number;
  growY: number;
}

export type PanelLayout = Record<PanelId, PanelPlacement>;

/**
 * A panel being dragged over the sidebar, which it would go back into if
 * it were let go now, in its own place.
 */
export interface DockTarget {
  id: PanelId;
  /**
   * The sidebar's box, in viewport pixels, for the outline that says it
   * will take the panel. Carried rather than measured again at paint time
   * because the drag that found it had the sidebar measured in front of
   * it, and because the outline is drawn out in the body, not in the
   * sidebar, which scrolls.
   */
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * The ways the canvas can be looked at. Standard is the art with its colours and attributes;
 * Grayscale is each colour as a grey as light as it, for checking values;
 * Plaintext is the art as a copy in plain text would show it, every cell in
 * the default colours with no attributes. Only the view: the document,
 * its export and the swatches are the same in all three.
 */
export const CANVAS_VIEWS = ["color", "grayscale", "plaintext"] as const;

export type CanvasView = (typeof CANVAS_VIEWS)[number];

/**
 * How many equal parts the guides divide the art into, across and down:
 * halves to fifths. Thirds is the default, as the guides were thirds
 * alone before. A count rather than a spacing, as a camera's grid or
 * Lightroom's crop overlay is; lines every so many cells are the grid's
 * and the ruler marks' to draw.
 */
export const GUIDE_DIVISIONS = [2, 3, 4, 5] as const;

export type GuideDivisions = (typeof GUIDE_DIVISIONS)[number];

/**
 * Each division's name, as the View menu and the Guides button's menu list
 * it: a grid, by its cells, as a camera's viewfinder lists its grids.
 * Thirds is not named for the rule, so the four read as one kind.
 */
export const GUIDE_DIVISION_LABELS: Record<GuideDivisions, string> = {
  2: "Grid (2 × 2)",
  3: "Grid (3 × 3)",
  4: "Grid (4 × 4)",
  5: "Grid (5 × 5)",
};

/** Each view's name, as the View menu and the status bar give it. */
export const CANVAS_VIEW_LABELS: Record<CanvasView, string> = {
  color: "Standard",
  grayscale: "Grayscale",
  plaintext: "Plain Text",
};

/**
 * Preferences that outlive a document.
 *
 * Not all of them outlive the app: those in SESSION_PREFS (see
 * persistence.ts) last only while it runs, and every launch and every new
 * window starts them over.
 */
export interface Preferences {
  showGrid: boolean;
  showGuides: boolean;
  /** How many parts the guides divide the art into across and down, 2 to 5. */
  guideDivisions: GuideDivisions;
  /** Whether the cells the active layer's mask hides are washed red. */
  showMask: boolean;
  /** How the canvas, and the preview with it, shows the art. */
  canvasView: CanvasView;
  /**
   * Whether the guides are drawn under the other tools.
   *
   * Only under the others: picking up the Spline tool shows them whatever
   * this says, since a tool that edits a thing has to show the thing.
   */
  showSplines: boolean;
  /** Whether the marks and spans set on the rulers are drawn, on the rulers and the canvas. */
  showRulerMarks: boolean;
  /**
   * Whether the reference image is drawn.
   *
   * The switch at the foot of the tool column. Picking up the Reference
   * tool turns it on, as the Spline tool does the guides: a tool that
   * moves a thing has to show the thing.
   */
  showReference: boolean;
  /**
   * Whether the preview window is open: the plate as it would export,
   * in a window that floats as the panels do.
   */
  showPreview: boolean;
  /**
   * Where the preview window was last left: its top-left corner, in
   * viewport pixels, or null until it has been moved, when it opens in
   * the canvas's bottom right.
   */
  previewPosition: { x: number; y: number } | null;
  /**
   * The size the preview was last given, in CSS pixels. Both give way
   * when the app's window is smaller. A null height is the plate's shape at the
   * width, as a window sized before it could take any shape has.
   */
  previewWidth: number;
  previewHeight: number | null;
  /**
   * Whether the preview is scaled smoothly or by nearest pixel.
   *
   * Smooth reads like a thumbnail; nearest keeps every glyph's edge hard
   * but shimmers at scales that are not whole fractions.
   */
  previewSmooth: boolean;
  /** Whether the preview is mirrored left to right, to see the composition fresh. */
  previewFlipH: boolean;
  /** Whether the preview is mirrored top to bottom. */
  previewFlipV: boolean;
  /** Whether the Character Lookup window is open. */
  showLookup: boolean;
  /**
   * Where the Character Lookup window was last left: its top-left corner,
   * in viewport pixels, or null until it has been anywhere.
   */
  lookupPosition: { x: number; y: number } | null;
  /** The sets of your own; the built-in ones are in HOTKEY_SETS. */
  hotkeySets: HotkeySet[];
  /** A built-in set's id or a saved one's. */
  activeHotkeySetId: string;
  /** Built-in sets that have been rebound, and what to. */
  hotkeyEdits: HotkeyEdits;
  recentChars: string[];
  /**
   * The skin tone the picker shows emoji in, as an index into SKIN_TONES,
   * or null for the default yellow.
   */
  skinTone: number | null;
  /**
   * The themes saved from a plate's palette, after the built-in ones.
   *
   * Here rather than with a document because a theme is what several
   * plates start from. Each plate still carries its own copy of the
   * colours, so deleting one changes no plate.
   */
  themes: Theme[];
  pasteMode: PasteMode;
  /** How the Type tool's cursor is drawn, and whether it blinks. */
  cursorStyle: CursorStyle;
  /**
   * Whether blinking cells and the cursor blink on screen.
   *
   * Off, both hold lit. Only what is seen: an export still animates.
   */
  animateBlink: boolean;
  /** The window's chrome, light or dark or the system's, in every window. */
  appearance: AppearanceSetting;
  /** What the backdrop behind the canvas is, in every window: the appearance's, the canvas's, or fixed dark or light. */
  backdrop: Backdrop;
  /** Whether a launch and every new window start with the sidebar collapsed. */
  collapseSidebar: boolean;
  /**
   * Whether a pen has touched the canvas: from then on only a pen (or a
   * mouse) draws, and one finger pans. Until then a finger draws, so a
   * touch screen without a pen can draw at all. There is no setting.
   */
  penSeen: boolean;
  /** Which panels are docked, and where the loose ones are. */
  panels: PanelLayout;
  /** What a new document starts with, from the New Documents tab of Settings. */
  newDocument: NewDocumentDefaults;
}

/** The modifier keys a touch screen has buttons for, at the foot of the tool column. */
export const MODIFIER_KEYS = ["shift", "alt", "accel"] as const;
export type ModifierKey = (typeof MODIFIER_KEYS)[number];

/**
 * Each on-screen modifier key: held while a finger is on it, latched for
 * the next stroke by a tap, or up.
 */
export type HeldKeys = Record<ModifierKey, "held" | "latched" | null>;

/** The Fancy Text dialog's text, and the style chosen, by its id. */
export interface TextStylesDraft {
  text: string;
  styleId: string;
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
  /** Whether the box and ellipse tools draw an edge or a solid. */
  shapeStyle: ShapeStyle;
  /** The block a stroke is drawn with, and which of its cells it covers. */
  nib: Nib;
  /** Whether the painting tools paint the brush or replace a color. */
  paintMode: PaintMode;
  apply: ApplyFlags;
  /**
   * Which parts of a cell the Erase tool clears.
   *
   * Kept apart from `apply` on purpose: turning the character off to
   * recolour with the brush must not quietly change what the eraser
   * takes away.
   */
  eraseApply: ApplyFlags;
  /** Which parts of a cell the Dropper picks up. Its own, for the same reason. */
  pickApply: ApplyFlags;
  /** Whether Fill spreads only through touching cells, or across the layer. */
  fillContiguous: boolean;
  selection: Selection | null;
  /**
   * The last selection that went away -- deselected, cleared with Esc,
   * clicked away or dropped by a tool -- for Reselect to bring back.
   */
  lastSelection: Selection | null;
  /** Cells lifted by a move and not yet set down, or null when none are. */
  floating: Floating | null;
  /**
   * What the Stamp has picked up and lays down, or null while it is
   * empty. Not the clipboard: the stamp is filled and emptied by its own
   * gestures, and Copy and Paste leave it alone.
   */
  stamp: Grid | null;
  /**
   * Whether the stamp is one character from the Characters panel or a
   * function key rather than cells picked up. On Cut it goes down once
   * and the stamp empties, as cut cells do.
   */
  stampFromChar: boolean;
  /** Which way the Stamp picks up, as its bar's switch has it. Alt flips it. */
  stampPick: StampPick;
  /**
   * Whether Alt is down on the keyboard. Only the Stamp's switch reads
   * it, to show the way Alt has flipped it; the gestures go by the
   * pointer's own Alt.
   */
  altDown: boolean;
  cursor: Point;
  /**
   * Whether the text cursor is shown under a tool other than Text: set
   * when the keys move it, cleared by a press on the canvas or a change of
   * tool. It is where a paste lands and Shift and the arrows select from,
   * so a cursor the keys have moved is one worth seeing.
   */
  cursorShown: boolean;
  /** Cell under the pointer, or null when it is away from the canvas. */
  hover: Point | null;

  /** In-progress drag, used for previews; null when idle. */
  drag: DragState | null;

  /**
   * The crop tool's standing frame, or null under every other tool.
   *
   * The canvas as it would be once the crop is applied: inside the plate
   * where the crop trims, outside it where the crop adds room. It is not a
   * drag -- it stands between gestures, and survives a pan, an adjustment
   * and a second thought -- so it is not kept in `drag`, which every
   * gesture in the editor writes over.
   */
  crop: Rect | null;

  /**
   * The path being drawn, which is not on the plate yet.
   *
   * Held out of the document the way `floating` holds cells that have
   * been lifted and not yet set down, and committed as one undo step when
   * the path is finished. So undo during drawing is not a per-click
   * stutter, a path of fewer than two points is discarded rather than
   * kept, and placing points does not dirty the document until there is
   * something to dirty it with.
   */
  draft: Spline | null;

  /** The guide the Spline tool is working on, or null. */
  activeSpline: ActiveSpline | null;

  /**
   * Where the pointer is, in fractional cells, while the Spline tool is
   * live -- and null under every other tool.
   *
   * `hover` is the cell the pointer is in, which is all any other tool
   * needs. A guide does not sit on the grid, so the path trailing the
   * pointer and the handle lighting up under it both want the position
   * itself. Tracked only for the one tool that reads it, because it
   * changes with every pixel rather than with every cell crossed.
   */
  splinePointer: Point | null;

  /**
   * A drag on a ruler under way, or null.
   *
   * Out of the plate until the pointer comes off, as a spline draft is:
   * the marks drawn are these, and the plate keeps the ones it had, so a
   * drag that is let go off the ruler, or abandoned, leaves nothing.
   */
  rulerEdit: RulerEdit | null;

  /**
   * The ruler mark or span selected for Delete, or null. Read it through
   * `store.selectedRulerMark()`.
   *
   * Kept with the list it is a place in, and good only while the plate
   * still has that list: an undo, a crop or another tab puts a new one
   * there, and the selection lapses with nothing to clear by hand.
   * Session state, never saved.
   */
  rulerSelection: { index: number; marks: readonly RulerMark[] } | null;

  clipboard: Grid | null;
  viewport: Viewport;
  /**
   * A standing ask for the canvas to put the plate, or part of it, in view.
   *
   * Only the canvas knows how large the viewport is, so the request
   * travels rather than the computation. The id is bumped on every ask,
   * including one that repeats the last: two Fits in a row are two
   * requests, and the canvas acts on each.
   */
  viewRequest: ViewRequest;
  /**
   * A standing ask for the character picker to open a character's
   * category and scroll it into view. Only the picker knows its layout, so
   * the request travels rather than the computation, as with viewRequest.
   */
  pickerRequest: PickerRequest;
  /**
   * Whether the Character Lookup window is behind the floating panels.
   * A press on either brings it in front of the other; opening the
   * window brings it in front. Not kept between sessions.
   */
  lookupBehind: boolean;
  /** Whether the preview window is behind the floating panels, as `lookupBehind` is. */
  previewBehind: boolean;
  /**
   * Which of Character Lookup and the preview was last brought forward,
   * and so is in front of the other.
   */
  frontWindow: "lookup" | "preview";
  /**
   * A character being dragged out of a list, and the plate cell under the
   * pointer, which the canvas shows it in; null for a cell off the canvas.
   */
  charDrag: CharDrag | null;
  /**
   * Whether the Theme Editor is open. Held here rather than by the Colors
   * panel, so the menu bar can open it too and folding the panel does not
   * close it.
   */
  themesOpen: boolean;
  /** Whether the Font Browser is open. Held here for the same reason. */
  fontsOpen: boolean;
  /** Whether the Fancy Text dialog is open. Held here for the same reason. */
  textStylesOpen: boolean;
  /**
   * What Fancy Text was left holding, so reopening it after a Place is
   * one click from the next. Not kept between sessions.
   */
  textStylesDraft: TextStylesDraft;
  /** Whether the Hotkey Editor is open. Held here for the same reason. */
  hotkeysOpen: boolean;
  /**
   * The font a new plate starts in: the one in Settings, with a generic
   * family put under the real name of the face it draws in once the
   * machine has said.
   */
  defaultFont: FontSpec;
  /**
   * The face `monospace` draws in, or null until the machine has said.
   * Found out on every launch rather than saved, so it is never stale.
   */
  monospaceFamily: string | null;
  prefs: Preferences;

  /**
   * The panel being dragged over the sidebar, and where in the column it
   * would land. Null whenever no drag would dock anything.
   */
  docking: DockTarget | null;

  /**
   * The sidebar drawn as a strip of its panels' names instead. Every
   * launch and every new window start as the Startup setting says, so
   * this itself is never persisted. The options bar's Sidebar switch
   * changes it, and View > Sidebar and its key.
   */
  sidebarCollapsed: boolean;
  /**
   * The docked panels folded down to their title bars. Held here rather
   * than by each panel so a tab keeps it across a reload. A floating panel
   * is never in it.
   */
  foldedPanels: readonly PanelId[];
  /**
   * The category the character picker shows, or null for Recent, and
   * whether its characters are drawn large. Held here for the same reason.
   */
  pickerShelf: string | null;
  pickerLarge: boolean;
  /** The on-screen modifier keys, which a press reads as if the keyboard's were down. */
  heldKeys: HeldKeys;

  /**
   * A part of the canvas outlined for a moment, to show where something
   * just happened that no pointer was there for: what the agent bridge
   * changed. The id tells one outline from the next over the same cells.
   */
  highlight: { rect: Rect; id: number } | null;

  /** Transient line of text for the status bar. */
  message: string;
}

/** The ruler marks as a drag on a ruler would leave them. */
export interface RulerEdit {
  marks: readonly RulerMark[];
  /** The one in hand, by its place in `marks`, or null while it is still a click. */
  active: number | null;
  /** Whether letting go here deletes it: dragged off the ruler, away from the canvas. */
  deleting: boolean;
}

export type DragState =
  /**
   * A press in the Type tool, before it is known whether it is a click or
   * the start of a drag. Draws nothing: moving off the pressed cell turns
   * it into a marquee and switches to Select, releasing on it does not.
   */
  | { kind: "typePress"; from: Point }
  /**
   * A press with an empty Stamp, or an Alt-press with a loaded one,
   * picking up what it is dragged over. The cells it would take are
   * worked out as it goes, so the outline drawn is the one that lands.
   */
  | {
      kind: "stampGrab";
      from: Point;
      /** The cells it would take: the glyph pressed, until it leaves that cell. */
      rect: Rect;
      strayed: boolean;
      /** Whether it cuts rather than copies. */
      cut: boolean;
    }
  /**
   * A stroke with a loaded Stamp: the block is laid once per its own
   * size, on a lattice from where the stroke began, so a drag tiles it.
   */
  | {
      kind: "stamp";
      /** Where the first block's top-left corner went. */
      origin: Point;
      /** The lattice slot the last block went in, counted in blocks. */
      slot: Point;
    }
  /**
   * A press with the Fill tool, which fills on release. The region it
   * would reach is shown while the button is down; moving out of it
   * before letting go fills nothing.
   */
  | {
      kind: "fill";
      from: Point;
      plan: FillPlan | null;
      inside: boolean;
      /** What the plan was worked out from, so the release can tell it still holds. */
      basis: FillBasis;
    }
  | {
      kind: "paint";
      last: Point;
      erasing: boolean;
      /**
       * Where the stroke's last glyph landed on each row.
       *
       * A stroke is many pointer events, and a double-width brush has to
       * step two columns at a time across all of them: without this the
       * next event re-anchors one column along and detaches the glyph it
       * just put down.
       */
      phase: RunPhase;
    }
  | {
      kind: "line";
      from: Point;
      to: Point;
      erasing: boolean;
      /**
       * Snapped with Shift to a stair of this many cells along each row,
       * drawn as even runs rather than as a line between the two ends.
       */
      run?: number | undefined;
    }
  | {
      kind: "shape";
      shape: ShapeKind;
      from: Point;
      to: Point;
      /** Shift held: the bounding box is squared off on screen. */
      square: boolean;
      /**
       * A cell's width over its height, taken when the drag began.
       *
       * Carried on the drag rather than looked up twice, so the preview and
       * the shape that finally lands cannot disagree about what "square"
       * means.
       */
      aspect: number;
      erasing: boolean;
    }
  | {
      kind: "marquee";
      from: Point;
      to: Point;
      mode: SelectionMode;
      /**
       * The pointer has been off the cell the drag began on. Released back
       * on that cell, the drag selects it alone: only a press that never
       * went anywhere is a click.
       */
      strayed: boolean;
      /** The selection it replaces, which Escape puts back. */
      before: Selection | null;
    }
  | { kind: "lasso"; points: Point[]; mode: SelectionMode; before: Selection | null }
  /**
   * A grab on the floating block. The block itself is on the state, not
   * on the drag: it outlives this gesture and may be grabbed again.
   */
  | {
      kind: "move";
      /** The cell the grab started on. */
      from: Point;
      /** Where the block sat when the grab started. */
      origin: Point;
      /**
       * The pointer has been off the cell the grab began on, as a
       * marquee's can: a block carried away and brought back was moved,
       * not clicked.
       */
      strayed: boolean;
    }
  /**
   * A handle of the crop frame in hand. The frame itself is on the state,
   * not here: it outlives this gesture and may be taken hold of again.
   */
  | {
      kind: "crop";
      /** Which part of the frame the press landed on. */
      grip: CropGrip;
      /** The frame the drag is measured from. */
      origin: Rect;
      /** The frame as it stood before the press, for a cancel to put back. */
      before: Rect;
      /** The cell the press landed on, so the drag reads as a delta. */
      from: Point;
    }
  /**
   * A control point, or a whole guide, in hand.
   *
   * The guide itself is on the plate (or, while it is being drawn, on the
   * state) rather than here: this gesture is one of several that may take
   * hold of it, and the thing outlives any of them.
   */
  | {
      kind: "spline";
      /** The guide being dragged. */
      id: SplineId;
      /** What the press took hold of. */
      grip: SplineGrip;
      /** Where the pointer was when the press landed, in fractional cells. */
      from: Point;
      /** The points as they stood then, so a drag reads as a delta. */
      origin: Point[];
      /** What the finished gesture is called in the undo stack. */
      label: string;
      /**
       * The point before one just placed, which Shift snaps its angle
       * from. Absent when the point was already there.
       */
      anchor?: Point;
    }
  /**
   * The reference image, or one of its handles, in hand. The picture is on
   * the plate rather than here; this is only what the drag is measured
   * from, and what a cancel puts back.
   */
  | {
      kind: "reference";
      /** Which part of the frame the press landed on. */
      grip: CropGrip;
      /** The frame as it stood when the press landed, in cells. */
      origin: Rect;
      /** Where the pointer was then, in fractional cells. */
      from: Point;
    }
  | {
      kind: "pan";
      /** Where the pointer was at the last event, in pixels. */
      last: Point;
    };

/**
 * True while a marquee is still only a click: a plain press that has not
 * left its cell, which on release goes back to typing rather than
 * selecting. Nothing is drawn or counted for it, or every click away from
 * a selection would flash a one-cell box. A press with shift or alt held
 * is a deliberate add or subtract, so it shows from the start.
 */
export function marqueeIsClick(drag: Extract<DragState, { kind: "marquee" }>): boolean {
  return !drag.strayed && drag.mode === "replace";
}
