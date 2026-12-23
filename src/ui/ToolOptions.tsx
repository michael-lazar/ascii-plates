/**
 * The options bar: what the live tool is about to do, in one line.
 *
 * The toolbar says which tool; this says how it behaves. It is the only
 * home for a tool's options -- they used to be spread across the toolbar
 * column, a fieldset in the Colors panel and three radio items in the Edit
 * menu, which is not a decision anybody made, just the places each one
 * happened to be invented in. The one rule about what lives here rather
 * than in the toolbar column: the column holds what acts on the selection
 * or the view whatever the tool (the attributes, the view switches), and the
 * bar holds how the tool in your hand behaves.
 *
 * Settings sit on the left in three zones, always in this order, and a
 * tool skips any zone it has nothing for:
 *
 * 1. The cell: which parts of a cell the tool writes, clears or picks up.
 * 2. Behaviour: how it lays cells down, or what it reaches -- shape, nib,
 *    curve, paste mode, the fill's reach, the crop's size.
 * 3. Display: what you see rather than what is in the document.
 *
 * Commands come last, in a zone of their own after the etched rule. An
 * option says what the tool is; a command is a thing you do with it, and
 * the rule keeps the two from reading as one row. They used to sit apart
 * at the far right, after a spacer, where they read as a second toolbar,
 * moved with the window's width, and were six hundred pixels from the
 * name they belonged to. No tool with commands has a segment that comes
 * and goes (Nib, when a shape is filled), so in the line they are still in
 * the same place every time their tool is picked.
 *
 * Within a zone, a caption and its control are one pair, close together,
 * and pairs sit further apart, so a caption reads as the name of what
 * follows it rather than of what came before.
 *
 * Each kind of control has one widget, so its job shows before it is
 * read: separate toggles where any can be on, segmented buttons where one
 * of a few is, a checkbox for a yes or no, a dropdown for one of many, a
 * field for a number, and a plain button for a command. The bar is one
 * height, always: a tool with no options still names itself, so the strip
 * never collapses and the canvas below it never shifts.
 */

import { Fragment } from "react";
import { COLOR_INHERIT, type ColorRef, resolveColor } from "@/core/colors";
import { cropChangesCanvas, minCropSize } from "@/core/crop";
import {
  MAX_NIB_SIZE,
  MIN_NIB_SIZE,
  NIB_SHAPES,
  type Nib,
  type NibShape,
  nibSlots,
} from "@/core/nib";
import type { PasteMode } from "@/core/paint";
import { maxHeightFor, maxWidthFor, plateTheme } from "@/core/plate";
import {
  DEFAULT_REFERENCE_OPACITY,
  MIN_REFERENCE_OPACITY,
  REFERENCE_OPACITY_STEP,
  REFERENCE_SCALE_STEP,
  referenceBox,
  referenceScale,
} from "@/core/reference";
import type { ShapeStyle } from "@/core/shapes";
import { colorName } from "@/core/themes";
import { commitCrop } from "@/state/interactions";
import type { EditorStore } from "@/state/store";
import {
  type ApplyFlags,
  type Channel,
  choosesNibShape,
  draftCanFinish,
  type EditorState,
  PAINT_MODES,
  PASTE_MODE_KEYS,
  type PaintMode,
  pastes,
  type StampPick,
  shapeFor,
  TOOLS,
  type ToolId,
  takesPaintMode,
  toolNib,
  usesNib,
  writableChannels,
} from "@/state/types";
import { TRANSPARENT_SWATCH } from "@/ui/checker";
import { DELETE_CHORD, DELETE_KEY } from "@/ui/dom";
import { useEditor, useStore } from "@/ui/hooks";
import { CHANNEL_ICON, LEGEND_ARROW_ICON, nibMark, PASTE_MODE_ICON } from "@/ui/icons";
import { NumberField } from "@/ui/NumberField";
import { cellAspect, chooseReferenceImage } from "@/ui/reference";
import { accelChord, accelLabel } from "@/ui/webKeys";

/**
 * The two shape styles.
 *
 * Named "Shape ..." rather than plainly: the Fill tool is a tool, and two
 * controls called Fill is one too many to tell apart by ear. The button
 * shows only the word, with no caption before it: under a tool called Box
 * or Ellipse, Fill and Outline say what they choose. The group is still
 * named Shape for a screen reader.
 */
const SHAPE_STYLES: ReadonlyArray<{
  id: ShapeStyle;
  name: string;
  word: string;
  hint: string;
}> = [
  { id: "fill", name: "Shape fill", word: "Fill", hint: "Draw every cell the shape covers" },
  { id: "outline", name: "Shape outline", word: "Outline", hint: "Draw the shape's edge only" },
];

/**
 * The paint modes as the Mode dropdown names them. Replace rather than
 * Replace color, for the width: the legend beside it says what is
 * replaced, and the dropdown is as wide as its longest name.
 */
const PAINT_MODE_NAMES: Record<PaintMode, string> = {
  paint: "Paint",
  replace: "Replace",
};

/**
 * How a block of cells lands on what is already there.
 *
 * The same three the Edit menu offers, named for the bar: the menu has
 * room to explain itself in a sentence, a twenty-eight pixel strip does
 * not, so the explanation is the tooltip.
 */
const PASTE_MODES: ReadonlyArray<{ id: PasteMode; name: string; hint: string }> = [
  {
    id: "transparent",
    name: "Transparent",
    hint: "Paste only non-blank cells",
  },
  { id: "over", name: "Over", hint: "Paste every cell" },
  { id: "under", name: "Under", hint: "Paste only into empty cells" },
];

/** The Stamp's two ways of picking up, as its switch names them. */
const STAMP_PICKS: ReadonlyArray<{ id: StampPick; name: string; hint: string }> = [
  { id: "copy", name: "Copy", hint: "Copy the cells" },
  { id: "cut", name: "Cut", hint: "Cut the cells" },
];

/**
 * What a paste mode is called when the name has to stand on its own.
 *
 * "Transparent" is already a button in the Colors panel, where it means a
 * background slot that lets the layer below show through -- a different
 * thing, and one word. Under the caption the eye has the context; a
 * screen reader reading the control alone does not, so it hears the
 * caption folded in.
 */
function pasteLabel(name: string): string {
  return `Paste ${name.toLowerCase()}`;
}

/**
 * How far a fill reaches: through the cells touching the one clicked, or
 * to every identical cell on the layer. Segments rather than a checkbox,
 * so both states are named: "Contiguous" off said nothing about where the
 * fill would go instead.
 */
const FILL_REACHES: ReadonlyArray<{
  contiguous: boolean;
  name: string;
  hint: string;
}> = [
  {
    contiguous: true,
    name: "Touching",
    hint: "Fill matching cells that touch the clicked cell",
  },
  {
    contiguous: false,
    name: "Layer",
    hint: "Fill all matching cells on the layer",
  },
];

/**
 * The commands a tool carries, as against the options it has.
 *
 * A command earns its place here by being part of the tool's own gesture
 * -- the thing you reach for while that tool is in your hand, mid-task.
 * Applying a crop is how a crop ends; selecting everything and selecting
 * nothing are where a selection starts and stops. Undo, Copy, Export and the rest are things done to a
 * document rather than with a tool, and they stay in the menus. Without
 * that line this strip becomes a second menu bar.
 */
interface ToolCommand {
  name: string;
  hint: string;
  run: (store: EditorStore) => void;
  /** Left out for a command that is always available. */
  enabled?: (state: CommandState) => boolean;
  /**
   * Its key, as `data-shortcut` takes it, so the button sinks when it is
   * pressed. A function for a button the key stands in for only some of
   * the time, giving the key only while it does what the button does.
   */
  shortcut?: string | ((state: CommandState) => string | undefined) | undefined;
  /**
   * What it says while it does something else, for a button whose job
   * changes with the state, as the Stamp's does with cut cells in hand.
   * Null, or left out, for its usual name and hint.
   */
  named?: (state: CommandState) => { name: string; hint: string } | null;
}

/** What a command is allowed to ask about in deciding whether it applies. */
type CommandState = Pick<
  EditorState,
  "selection" | "floating" | "drag" | "crop" | "plate" | "draft" | "activeSpline" | "stamp"
>;

/** Whether there is a reference image for a command to act on. */
function hasReference(state: CommandState): boolean {
  return state.plate.reference !== null;
}

/** Whether the crop frame would leave a canvas different from this one. */
function cropIsLive(state: CommandState): boolean {
  return (
    state.crop !== null && cropChangesCanvas(state.crop, state.plate.width, state.plate.height)
  );
}

/**
 * A tool's commands, and what a screen reader hears them grouped as.
 *
 * They carry no caption on the bar: standing apart at the right says they
 * are commands, and each button names what it acts on wherever the verb
 * alone would not -- "Select all" rather than a bare "Select". Under a tool
 * that makes its object plain, the bare verb does: the Spline tool's
 * "Delete".
 *
 * A command that changes the art goes in `apart`, a group behind a rule
 * of its own after the ones that only set up what the tool works on:
 * Delete after the commands that pick the cells, Apply after the ones that
 * place the crop area. It is then never the button beside the one you
 * meant. The Spline tool's commands all change the art, so there the
 * group behind the rule is the one that wipes out everything it has made.
 */
interface CommandGroup {
  label: string;
  commands: readonly ToolCommand[];
  apart?: CommandGroup;
}

const SELECTION_COMMANDS: CommandGroup = {
  label: "Selection",
  commands: [
    {
      name: "Select all",
      hint: `Select the whole canvas (${accelLabel("A")})`,
      shortcut: accelChord("A"),
      run: (store) => {
        store.selectAll();
      },
    },
    {
      name: "Deselect",
      hint: `Deselect (${accelLabel("D")})`,
      shortcut: accelChord("D"),
      enabled: (state) => state.selection !== null,
      run: (store) => {
        store.clearSelection();
      },
    },
    {
      name: "Invert",
      hint: `Select every cell outside the selection (${accelLabel("Shift+I")})`,
      shortcut: accelChord("Shift+I"),
      run: (store) => {
        store.invertSelection();
      },
    },
  ],
  apart: {
    label: "Selected cells",
    commands: [
      {
        // What the Delete key does: the cells are cleared and the selection
        // goes with them, so there is no Esc to press after.
        name: "Delete",
        hint: `Clear the selected cells and deselect (${DELETE_KEY})`,
        shortcut: DELETE_CHORD,
        enabled: (state) => state.selection !== null || state.floating !== null,
        run: (store) => {
          store.deleteSelection();
        },
      },
    ],
  },
};

const COMMANDS: Record<ToolId, CommandGroup | null> = {
  type: null,
  brush: null,
  line: null,
  box: null,
  ellipse: null,
  fill: null,
  erase: null,
  stamp: {
    label: "Stamp",
    commands: [
      {
        // What Esc does: empties the stamp, or puts back cut cells.
        // Cancel in both cases, so the label never changes with what is
        // in hand; the tooltip says which it will do.
        name: "Cancel",
        hint: "Clear the stamp (Esc)",
        named: (state) =>
          state.floating?.stamp ? { name: "Cancel", hint: "Put the cells back (Esc)" } : null,
        shortcut: "Escape",
        enabled: (state) => state.stamp !== null || state.floating?.stamp === true,
        run: (store) => {
          store.clearStamp();
        },
      },
    ],
  },
  select: SELECTION_COMMANDS,
  lasso: SELECTION_COMMANDS,
  dropper: null,
  pan: null,
  spline: {
    // Three groups, each about one thing: the spline that is selected, the
    // one being drawn, and all of them. Delete is never the way out of a
    // spline in progress (its own key only takes back the last point
    // there), so it waits for a finished one; Cancel and Finish are the
    // pair for the one in hand, as Esc and Enter are. Neither the two
    // groups nor any label change, only what is enabled.
    label: "Selected spline",
    commands: [
      {
        name: "Delete spline",
        hint: "Delete the selected spline",
        enabled: (state) => state.draft === null && state.activeSpline !== null,
        // The delete key removes a selected point, not the spline, so it
        // is this button's key only while the spline is selected by its
        // line and the two do the same thing.
        shortcut: (state) =>
          state.draft === null && state.activeSpline?.point === null ? DELETE_CHORD : undefined,
        run: (store) => {
          const active = store.getState().activeSpline;
          if (active) store.deleteSpline(active.id);
        },
      },
    ],
    apart: {
      label: "Spline being drawn",
      commands: [
        {
          name: "Cancel",
          hint: "Stop drawing and remove this spline (Esc)",
          shortcut: "Escape",
          enabled: (state) => state.draft !== null,
          run: (store) => {
            store.cancelDraft();
          },
        },
        {
          // A double-click or Enter does it too, but neither is in reach
          // with a finger and no keyboard. Grayed until there is a line to
          // keep: one point is dropped, which is Cancel's job.
          name: "Finish",
          hint: "Finish the spline (Enter)",
          shortcut: "Enter",
          enabled: (state) => draftCanFinish(state.draft),
          run: (store) => {
            store.finishDraft();
          },
        },
      ],
      apart: {
        label: "All splines",
        commands: [
          {
            name: "Clear all",
            hint: "Delete all splines",
            enabled: (state) => state.plate.splines.length > 0 || state.draft !== null,
            run: (store) => {
              store.clearSplines();
            },
          },
        ],
      },
    },
  },
  reference: {
    label: "Reference image",
    commands: [
      {
        name: "Open…",
        hint: "Open a new reference image",
        run: (store) => {
          chooseReferenceImage(store);
        },
      },
      {
        name: "Clear",
        hint: "Clear the reference image",
        enabled: hasReference,
        run: (store) => {
          store.clearReference();
        },
      },
    ],
  },
  crop: {
    label: "Crop area",
    commands: [
      {
        name: "Fit to content",
        hint: "Fit the crop area to the content",
        // Always enabled, as Crop to Content is: knowing whether there is
        // art means scanning every layer, on every render of the bar.
        run: (store) => {
          store.fitCropToContent();
        },
      },
      {
        name: "Reset",
        hint: "Reset the crop area (Esc)",
        shortcut: "Escape",
        enabled: cropIsLive,
        run: (store) => {
          store.resetCrop();
        },
      },
    ],
    apart: {
      label: "Canvas",
      commands: [
        {
          name: "Apply",
          hint: "Crop the canvas to this area (Enter)",
          shortcut: "Enter",
          // Only while the frame says something. One sitting exactly on the
          // canvas edges has nothing to cut to, and applying it would push an
          // undo step that changed nothing.
          enabled: cropIsLive,
          run: (store) => {
            commitCrop(store);
          },
        },
      ],
    },
  },
};

const CHANNEL_NAMES: Record<Channel, string> = {
  char: "Char",
  fg: "Fg",
  bg: "Bg",
  attr: "Attr",
};

/** What each part of a cell is called in a sentence, for the tooltips. */
const CHANNEL_NOUNS: Record<Channel, string> = {
  char: "the character",
  fg: "the foreground color",
  bg: "the background color",
  attr: "the attributes",
};

const ALL_CHANNELS: readonly Channel[] = ["char", "fg", "bg", "attr"];

/**
 * The cell parts a tool works on, which set of flags holds them, and
 * what the bar calls them.
 *
 * Painting, erasing and picking up are three different sets on purpose:
 * turning the character off to recolour with the brush must not quietly
 * change what the eraser clears or what the dropper takes. The paint set
 * is the one the painting tools share, and only for the parts each will
 * actually consult.
 */
interface ChannelSet {
  caption: string;
  verb: string;
  channels: readonly Channel[];
  flags: ApplyFlags;
  set: (store: EditorStore, patch: Partial<ApplyFlags>) => void;
}

function channelSet(tool: ToolId, state: EditorState): ChannelSet | null {
  if (tool === "erase") {
    return {
      caption: "Affects",
      verb: "Erase",
      channels: ALL_CHANNELS,
      flags: state.eraseApply,
      set: (store, patch) => store.setEraseApply(patch),
    };
  }
  if (tool === "dropper") {
    return {
      caption: "Picks",
      verb: "Pick up",
      channels: ALL_CHANNELS,
      flags: state.pickApply,
      set: (store, patch) => store.setPickApply(patch),
    };
  }
  const channels = writableChannels(tool);
  if (channels.length === 0) return null;
  /*
   * A replace never writes the character or the attributes, so those two
   * leave the bar while it is on, and the colors say where it looks.
   */
  if (takesPaintMode(tool) && state.paintMode === "replace") {
    return {
      caption: "Affects",
      verb: "Replace",
      channels: ["fg", "bg"],
      flags: state.apply,
      set: (store, patch) => store.setApply(patch),
    };
  }
  return {
    caption: "Affects",
    verb: "Change",
    channels,
    flags: state.apply,
    set: (store, patch) => store.setApply(patch),
  };
}

const NIB_SHAPE_NAMES: Record<NibShape, string> = {
  square: "Square",
  cross: "Cross",
  circle: "Circle",
};

/**
 * What a nib comes to on the plate, for the size field's tooltip.
 *
 * The size is a number on a scale of the app's own, so the tooltip says
 * what it counts: columns and rows for a narrow glyph, whole glyphs for a
 * wide one, since an emoji nib is counted in emoji.
 */
function nibFootprint(nib: Nib, span: 1 | 2): string {
  const { across, down } = nibSlots(nib, span);
  const noun = span === 2 ? "glyph" : "cell";
  return `${across} × ${down} ${across * down === 1 ? noun : `${noun}s`}`;
}

/** A rule between two zones, in the chrome's own groove. */
function Separator(): React.ReactElement {
  return <span className="tool-options-rule" aria-hidden="true" />;
}

/**
 * A caption for the control after it.
 *
 * Quieter than the controls, and closed with a colon in the stylesheet,
 * so "Paste" reads as the name of what follows rather than as the first
 * of four words in a row.
 */
function Caption({
  id,
  disabled = false,
  children,
}: {
  id: string;
  disabled?: boolean;
  children: string;
}): React.ReactElement {
  return (
    <span className={disabled ? "tool-options-label is-disabled" : "tool-options-label"} id={id}>
      {children}
    </span>
  );
}

/** A unit after a field: %, cols, rows. */
function Unit({
  disabled = false,
  children,
}: {
  disabled?: boolean;
  children: string;
}): React.ReactElement {
  return (
    <span
      className={disabled ? "tool-options-unit is-disabled" : "tool-options-unit"}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

/**
 * A caption and what it names, held together: four pixels apart inside,
 * twelve from the next pair, so the caption is read with its control.
 */
function Pair({ children }: { children: React.ReactNode }): React.ReactElement {
  return <span className="tool-options-pair">{children}</span>;
}

/**
 * One of a few, as segmented buttons: raised buttons edge to edge, the
 * chosen one sunk. The joined shape says "pick one" before the buttons
 * are read, where a row of separate buttons says "any of these".
 */
function Segments({
  labelledBy,
  label,
  children,
}: {
  /** The caption's id, or, for a group with no caption, its name in `label`. */
  labelledBy?: string;
  label?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <fieldset className="tool-options-segments" aria-labelledby={labelledBy} aria-label={label}>
      {children}
    </fieldset>
  );
}

export function ToolOptions(): React.ReactElement {
  const state = useEditor();
  const {
    tool,
    shapeStyle,
    nib: liveNib,
    prefs,
    selection,
    floating,
    drag,
    crop,
    plate,
    draft,
    activeSpline,
    fillContiguous,
    paintMode,
    brush,
    stamp,
    stampPick,
    altDown,
  } = state;
  const store = useStore();

  const parts = channelSet(tool, state);
  const shape = shapeFor(tool);
  const nibbed = usesNib(tool, shapeStyle);
  const pasting = pastes(tool);
  const commands = COMMANDS[tool];

  // ---- zone 1: the cell

  const cellZone: React.ReactNode[] = [];
  const moded = takesPaintMode(tool);
  const replacing = moded && paintMode === "replace";

  /*
   * Paint or Replace, first in the zone since it changes what
   * Affects means. A dropdown rather than segments: it holds any number
   * of modes at one width, and it keeps its caption, since a closed
   * dropdown shows only the value.
   */
  if (moded) {
    cellZone.push(
      <Pair key="mode">
        <Caption id="mode-label">Mode</Caption>
        <select
          className="tool-options-select"
          aria-labelledby="mode-label"
          title="Drawing mode"
          value={paintMode}
          onChange={(event) => {
            store.setPaintMode(event.target.value as PaintMode);
          }}
        >
          {PAINT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {PAINT_MODE_NAMES[mode]}
            </option>
          ))}
        </select>
      </Pair>,
    );
  }

  if (parts) {
    cellZone.push(
      <Pair key="affects">
        <Caption id="affects-label">{parts.caption}</Caption>
        {/*
         * Toggles rather than segments: any of the three can be on at
         * once, and keeping them separate buttons is what says so, beside
         * the joined ones that say one of a few.
         */}
        <fieldset className="tool-options-group" aria-labelledby="affects-label">
          {parts.channels.map((channel) => (
            <button
              key={channel}
              type="button"
              className="tool-options-toggle"
              aria-pressed={parts.flags[channel]}
              title={`${parts.verb} ${CHANNEL_NOUNS[channel]}`}
              onClick={() => {
                parts.set(store, { [channel]: !parts.flags[channel] });
              }}
            >
              {CHANNEL_ICON[channel]}
              {CHANNEL_NAMES[channel]}
            </button>
          ))}
        </fieldset>
      </Pair>,
    );
  }

  /*
   * While replacing, the two colors the rule reads, in its order: the
   * background color it finds, then the foreground color it paints. In
   * the Colors panel's painting, so Default and Transparent look as they
   * do there. Swap reverses the replace, except where it cannot run.
   */
  if (replacing) {
    const theme = plateTheme(plate);
    const swatch = (color: ColorRef, role: "fg" | "bg") =>
      color === COLOR_INHERIT
        ? TRANSPARENT_SWATCH
        : resolveColor(color, theme, role, plate.defaultColors);
    const rule = `Replace ${colorName(brush.bg)} with ${colorName(brush.fg)}`;
    const swaps = brush.bg !== COLOR_INHERIT;
    cellZone.push(
      <span
        key="legend"
        className="tool-options-legend"
        role="img"
        aria-label={rule}
        title={swaps ? `${rule} (X to swap)` : rule}
      >
        <span className="tool-options-swatch" style={{ background: swatch(brush.bg, "bg") }} />
        {LEGEND_ARROW_ICON}
        <span className="tool-options-swatch" style={{ background: swatch(brush.fg, "fg") }} />
      </span>,
    );
  }

  // ---- zone 2: how the tool lays cells down

  const behaviourZone: React.ReactNode[] = [];
  if (shape !== null) {
    behaviourZone.push(
      <Pair key="shape">
        <Segments label="Shape">
          {SHAPE_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              className="tool-options-segment"
              aria-pressed={shapeStyle === style.id}
              aria-label={style.name}
              title={`${style.name} — ${style.hint}`}
              onClick={() => {
                store.setShapeStyle(style.id);
              }}
            >
              {style.word}
            </button>
          ))}
        </Segments>
      </Pair>,
    );
  }

  /*
   * The nib: a shape, one of three, and a size to cut it to. Last in its
   * zone. Box and Ellipse offer the size alone, since each draws with
   * the nib that matches it, and keep it under Fill, greyed: a filled shape has no
   * stroke to size, and a field that vanished there made the bar jump.
   */
  const sized = nibbed || shape !== null;
  if (nibbed && choosesNibShape(tool)) {
    behaviourZone.push(
      <Pair key="nib">
        <Caption id="nib-label">Nib</Caption>
        <Segments labelledBy="nib-label">
          {NIB_SHAPES.map((nibShape) => (
            <button
              key={nibShape}
              type="button"
              className="tool-options-segment tool-options-segment-icon nib-button"
              aria-pressed={liveNib.shape === nibShape}
              aria-label={NIB_SHAPE_NAMES[nibShape]}
              title={`${NIB_SHAPE_NAMES[nibShape]} nib`}
              onClick={() => {
                store.setNibShape(nibShape);
              }}
            >
              {nibMark(nibShape)}
            </button>
          ))}
        </Segments>
      </Pair>,
    );
  }
  if (sized) {
    behaviourZone.push(
      <Pair key="nib-size">
        <Caption id="nib-size-label" disabled={!nibbed}>
          Size
        </Caption>
        <NumberField
          label="Nib size"
          title={
            nibbed
              ? `${nibFootprint(toolNib(tool, liveNib), store.brushSpan())} ([ and ] to resize)`
              : "Filled shapes have no nib size"
          }
          className="tool-options-number tool-options-number-short"
          min={MIN_NIB_SIZE}
          max={MAX_NIB_SIZE}
          value={liveNib.size}
          disabled={!nibbed}
          stepper
          onCommit={(size) => {
            store.setNibSize(size);
          }}
        />
      </Pair>,
    );
  }

  /*
   * How a block lands. The same preference Edit > Paste uses, and it
   * keeps its place in that menu: Ctrl+V works under any tool, so its
   * mode has to be reachable from wherever you are. Here it is not a copy
   * of a command but the tool's own behaviour -- putting a block down is
   * what the selection tools are a prelude to.
   */
  /*
   * Copy or Cut, for the Stamp's next pick-up. Alt picks up the other
   * way, and while it is held the other segment shows pressed, so the
   * bar says what a grab now would do.
   */
  if (tool === "stamp") {
    const flipped = altDown || store.heldModifiers().alt;
    const shown: StampPick = flipped ? (stampPick === "cut" ? "copy" : "cut") : stampPick;
    behaviourZone.push(
      <Pair key="pick">
        <Caption id="pick-label">Pick up</Caption>
        <Segments labelledBy="pick-label">
          {STAMP_PICKS.map((pick) => (
            <button
              key={pick.id}
              type="button"
              className="tool-options-segment"
              aria-pressed={shown === pick.id}
              title={pick.hint}
              onClick={() => {
                store.setStampPick(pick.id);
              }}
            >
              {pick.name}
            </button>
          ))}
        </Segments>
      </Pair>,
    );
  }

  if (pasting) {
    behaviourZone.push(
      <Pair key="paste">
        <Caption id="paste-label">Paste</Caption>
        <Segments labelledBy="paste-label">
          {PASTE_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className="tool-options-segment"
              aria-pressed={prefs.pasteMode === mode.id}
              aria-label={pasteLabel(mode.name)}
              title={`${mode.hint} (${PASTE_MODE_KEYS[mode.id]})`}
              data-shortcut={PASTE_MODE_KEYS[mode.id]}
              onClick={() => {
                store.setPasteMode(mode.id);
              }}
            >
              {PASTE_MODE_ICON[mode.id]}
              {mode.name}
            </button>
          ))}
        </Segments>
      </Pair>,
    );
  }

  /*
   * How far a fill reaches. What it reaches is always cells the same as
   * the one clicked, in all three parts: picking cells out by one part
   * alone is a job for selecting, not for the fill.
   */
  if (tool === "fill") {
    behaviourZone.push(
      <Pair key="reach">
        <Caption id="reach-label">Reach</Caption>
        <Segments labelledBy="reach-label">
          {FILL_REACHES.map((reach) => (
            <button
              key={reach.name}
              type="button"
              className="tool-options-segment"
              aria-pressed={fillContiguous === reach.contiguous}
              title={reach.hint}
              onClick={() => {
                store.setFillContiguous(reach.contiguous);
              }}
            >
              {reach.name}
            </button>
          ))}
        </Segments>
      </Pair>,
    );
  }

  /*
   * The crop area's size, to set it to an exact one or to read what Apply
   * will leave. Typing grows or shrinks it from its top-left corner, the
   * way the Document panel's size fields do; the handles are for anything
   * else, and the fields follow them while they are dragged.
   */
  if (tool === "crop" && crop) {
    const least = minCropSize(plate);
    behaviourZone.push(
      <Pair key="size">
        <Caption id="size-label">Size</Caption>
        <NumberField
          integer
          label="Crop width (columns)"
          className="tool-options-number"
          min={least.width}
          max={maxWidthFor(crop.height)}
          value={crop.width}
          stepper
          onCommit={(width) => {
            store.setCropSize(width, crop.height);
          }}
        />
        <Unit>cols</Unit>
        <NumberField
          integer
          label="Crop height (rows)"
          className="tool-options-number"
          min={least.height}
          max={maxHeightFor(crop.width)}
          value={crop.height}
          stepper
          onCommit={(height) => {
            store.setCropSize(crop.width, height);
          }}
        />
        <Unit>rows</Unit>
      </Pair>,
    );
  }

  // ---- zone 3: what you see

  const displayZone: React.ReactNode[] = [];

  /*
   * The switches here that are about seeing rather than drawing: on the
   * Spline and Reference tools, each for the thing its tool edits. The
   * same setting as the one in View > Show (and, for the reference image,
   * the tool column's button); there is only one of each. Picking the
   * tool up shows the thing again, so turning it off is for a look
   * without it before moving on. Greyed and off with no reference image,
   * as the rest of the Reference bar is greyed, so nothing moves when one
   * arrives.
   */
  if (tool === "spline" || tool === "reference") {
    const spline = tool === "spline";
    displayZone.push(
      <label
        key="show"
        className="tool-options-check"
        title={spline ? "Show splines" : "Show the reference image"}
      >
        <input
          type="checkbox"
          checked={spline ? prefs.showSplines : prefs.showReference}
          disabled={!spline && plate.reference === null}
          onChange={() => {
            if (spline) store.toggleSplines();
            else store.toggleReference();
          }}
        />
        Show
      </label>,
    );
  }

  /*
   * How much of the picture shows, a step of 5% at a time from the
   * faintest, onto a multiple of 5 from a number typed between. With no picture it stays, greyed, so nothing on the bar
   * moves when one arrives or goes.
   */
  if (tool === "reference") {
    const none = plate.reference === null;
    const percent = Math.round((plate.reference?.opacity ?? DEFAULT_REFERENCE_OPACITY) * 100);
    displayZone.push(
      <Pair key="opacity">
        <Caption id="opacity-label" disabled={none}>
          Opacity
        </Caption>
        <NumberField
          label="Reference opacity (%)"
          title="Reference image opacity"
          className="tool-options-number"
          min={Math.round(MIN_REFERENCE_OPACITY * 100)}
          max={100}
          step={Math.round(REFERENCE_OPACITY_STEP * 100)}
          value={percent}
          disabled={none}
          stepper
          snap
          onCommit={(value) => {
            store.setReferenceOpacity(value / 100);
          }}
        />
        <Unit disabled={none}>%</Unit>
      </Pair>,
    );

    /*
     * How big the picture is drawn, as a percent of the size it was fitted
     * to the canvas at -- 100 on loading it, and after Reset -- for nudging
     * it bigger or smaller without finding a handle. It grows about its
     * middle. A frame stretched by an edge reads by its width, and a step
     * keeps the stretch. Steps go by 5, onto a multiple of 5, as the
     * opacity's do; a number typed is taken as it is.
     *
     * After it, Reset: the picture back the way loading it left it,
     * fitted to the canvas at the default opacity. Beside the settings it
     * puts back rather than with Open and Clear, which change the picture.
     */
    const ref = plate.reference;
    const scale = ref
      ? Math.round(referenceScale(ref, referenceBox(plate), cellAspect(plate.font)))
      : 100;
    displayZone.push(
      <Pair key="scale">
        <Caption id="scale-label" disabled={none}>
          Scale
        </Caption>
        <NumberField
          label="Reference scale (%)"
          title="Reference image scale"
          className="tool-options-number"
          min={REFERENCE_SCALE_STEP}
          step={REFERENCE_SCALE_STEP}
          value={scale}
          disabled={none}
          integer
          stepper
          snap
          onCommit={(value) => {
            store.setReferenceScale(value, cellAspect(store.getState().plate.font));
          }}
        />
        <Unit disabled={none}>%</Unit>
      </Pair>,
      // Apart from the scale, as one setting is from the next: it puts
      // back the opacity too, not the scale alone.
      <fieldset key="reset" className="tool-options-group" aria-label="Reset">
        <button
          type="button"
          className="tool-options-button"
          title="Reset the reference image"
          disabled={none}
          onClick={() => {
            store.resetReference(cellAspect(store.getState().plate.font));
          }}
        >
          Reset
        </button>
      </fieldset>,
    );
  }

  const commandButton = (command: ToolCommand): React.ReactElement => {
    const commandState: CommandState = {
      selection,
      floating,
      drag,
      crop,
      plate,
      draft,
      activeSpline,
      stamp,
    };
    const shown = command.named?.(commandState) ?? command;
    return (
      // Keyed by its usual name, so a button that is renamed for a while
      // stays the same button, focus and key press and all.
      <button
        key={command.name}
        type="button"
        className="tool-options-button"
        title={shown.hint}
        data-shortcut={
          typeof command.shortcut === "function" ? command.shortcut(commandState) : command.shortcut
        }
        disabled={command.enabled?.(commandState) === false}
        onClick={() => {
          command.run(store);
        }}
      >
        {shown.name}
      </button>
    );
  };

  const commandZone: React.ReactNode[] = [];
  // Each group set apart stands behind a rule of its own, in order.
  const apartZones: [string, React.ReactNode[]][] = [];
  if (commands) {
    commandZone.push(
      <fieldset key="commands" className="tool-options-group" aria-label={commands.label}>
        {commands.commands.map(commandButton)}
      </fieldset>,
    );
    for (let group = commands.apart; group; group = group.apart) {
      apartZones.push([
        `apart-${apartZones.length}`,
        [
          <fieldset key="apart" className="tool-options-group" aria-label={group.label}>
            {group.commands.map(commandButton)}
          </fieldset>,
        ],
      ]);
    }
  }

  const zones = (
    [
      ["cell", cellZone],
      ["behaviour", behaviourZone],
      ["display", displayZone],
      ["commands", commandZone],
      ...apartZones,
    ] as [string, React.ReactNode[]][]
  ).filter(([, zone]) => zone.length > 0);

  return (
    <div className="tool-options">
      {/*
       * The bar runs the window's width. The tool's line has all of it
       * but the far end, and is clipped there when the window is too
       * narrow for it.
       */}
      <section className="tool-options-line" aria-label="Tool options">
        {/*
         * The tool, named. The status bar says what to do with it, which is
         * a longer thing and a different one; this is the label on the
         * controls to its right, and without it they belong to nothing.
         * It carried the tool's icon too, until that read as what it was:
         * a smaller copy of the toolbar button latched an inch below. Set
         * in the title bars' type, small bold caps, so it heads the tool
         * column as a panel's title heads the panel, and so that under
         * the browser's menu bar it is not read as one more menu title.
         */}
        <span className="tool-options-name">
          {/*
           * Every name, stacked in one cell with all but the live one hidden,
           * so the box is as wide as the longest and what follows it stays
           * put when the tool changes. Measured rather than set, so it holds
           * in whatever font the system draws the chrome in; the stylesheet
           * gives the cell a floor and sets the names against its right
           * edge, which is where the rule is.
           */}
          <span className="tool-options-name-text">
            {TOOLS.map((def) => (
              <span
                key={def.id}
                className={def.id === tool ? "is-current" : undefined}
                aria-hidden={def.id === tool ? undefined : true}
              >
                {def.name}
              </span>
            ))}
          </span>
        </span>

        {/*
         * The rule the name ends against, there under every tool: Pan has
         * no options, and without it the bar's left end would be the one
         * thing that changed shape as tools went by.
         */}
        <Separator />
        {zones.map(([name, zone], i) => (
          <Fragment key={name}>
            {i > 0 && <Separator />}
            <span className="tool-options-zone">{zone}</span>
          </Fragment>
        ))}
      </section>
    </div>
  );
}
