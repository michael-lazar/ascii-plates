/**
 * The options bar: what the live tool is about to do, in one line.
 *
 * The toolbar says which tool; this says how it behaves. It is the only
 * home for a tool's options -- they used to be spread across the toolbar
 * column, a fieldset in the Colors panel and three radio items in the Edit
 * menu, which is not a decision anybody made, just the places each one
 * happened to be invented in. The one rule about what lives here rather
 * than in the toolbar column: the column holds what acts on the selection
 * or the view whatever the tool (the styles, the view switches), and the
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
 * Commands sit apart at the right, after a spacer. An option says what the
 * tool is; a command is a thing you do with it, and the two should not be
 * read as one row. Being at the right also means a segment that comes and
 * goes on the left -- Nib, when a shape is filled -- has nothing after it
 * to drag along, and a command is in the same place every time its tool is.
 *
 * Each kind of control has one widget, so its job shows before it is
 * read: separate toggles where any can be on, segmented buttons where one
 * of a few is, a checkbox for a yes or no, a dropdown for one of many, a
 * field for a number, and a plain button for a command. The bar is one
 * height, always: a tool with no options still names itself, so the strip
 * never collapses and the canvas below it never shifts.
 */

import { cropChangesCanvas } from "@/core/crop";
import { NIBS, type Nib, type NibShape, sameNib } from "@/core/nib";
import type { FillMatch, PasteMode } from "@/core/paint";
import { MAX_DIMENSION, MIN_DIMENSION } from "@/core/plate";
import { MIN_REFERENCE_OPACITY } from "@/core/reference";
import type { ShapeStyle } from "@/core/shapes";
import { MIN_SPLINE_POINTS, TENSIONS } from "@/core/spline";
import { commitCrop } from "@/state/interactions";
import type { EditorStore } from "@/state/store";
import {
  type ApplyFlags,
  type Channel,
  type EditorState,
  shapeFor,
  TOOLS,
  type ToolId,
  usesNib,
  writableChannels,
} from "@/state/types";
import { ACCEL } from "@/ui/dom";
import { useEditor, useStore } from "@/ui/hooks";
import {
  CHANNEL_ICON,
  nibMark,
  PASTE_MODE_ICON,
  SHAPE_STYLE_ICON,
  TENSION_ICON,
  TOOL_ICON,
} from "@/ui/icons";
import { NumberField } from "@/ui/NumberField";
import { cellAspect, chooseReferenceImage } from "@/ui/reference";

/**
 * The two shape styles.
 *
 * Named "Shape ..." rather than plainly: the Fill tool is a tool, and two
 * controls called Fill is one too many to tell apart by ear. The button
 * shows only the word, since the caption before it already says Shape.
 */
const SHAPE_STYLES: ReadonlyArray<{
  id: ShapeStyle;
  name: string;
  word: string;
  hint: string;
}> = [
  { id: "outline", name: "Shape outline", word: "Outline", hint: "Draw the shape's edge only" },
  { id: "fill", name: "Shape fill", word: "Fill", hint: "Draw every cell the shape covers" },
];

/**
 * How a block of cells lands on what is already there.
 *
 * The same three the Edit menu offers, named for the bar: the menu has
 * room to explain itself in a sentence, a twenty-five pixel strip does
 * not, so the explanation is the tooltip.
 */
const PASTE_MODES: ReadonlyArray<{ id: PasteMode; name: string; hint: string }> = [
  {
    id: "transparent",
    name: "Transparent",
    hint: "Skip blank cells, so what is underneath shows through",
  },
  { id: "over", name: "Over", hint: "Paste every cell, blanks included, over what is there" },
  { id: "under", name: "Under", hint: "Fill only empty cells, leaving existing art alone" },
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

/** What Fill can count as the same cell, in the order the menu lists them. */
const FILL_MATCHES: ReadonlyArray<{ id: FillMatch; name: string }> = [
  { id: "cell", name: "Whole cell" },
  { id: "char", name: "Character" },
  { id: "colors", name: "Colors" },
  { id: "fg", name: "Foreground" },
  { id: "bg", name: "Background" },
];

/**
 * The zoom levels the Pan tool's dropdown offers, in percent.
 *
 * Inside the range the view clamps to, and spaced so each is a visible
 * step from the last. The keyboard still steps by a quarter either way,
 * and Fit lands wherever the window says; the dropdown shows that level
 * too, as an entry of its own, rather than claiming a preset it is not.
 */
export const ZOOM_PRESETS: readonly number[] = [25, 50, 100, 150, 200, 300, 400];

/**
 * The commands a tool carries, as against the options it has.
 *
 * A command earns its place here by being part of the tool's own gesture
 * -- the thing you reach for while that tool is in your hand, mid-task.
 * Applying a crop is how a crop ends; Fit and Center are what panning is
 * for; selecting everything and selecting nothing are where a selection
 * starts and stops. Undo, Copy, Export and the rest are things done to a
 * document rather than with a tool, and they stay in the menus. Without
 * that line this strip becomes a second menu bar.
 */
interface ToolCommand {
  name: string;
  hint: string;
  run: (store: EditorStore) => void;
  /** Left out for a command that is always available. */
  enabled?: (state: CommandState) => boolean;
  /** The one Enter does, which wears the default-button outline. */
  primary?: boolean;
}

/** What a command is allowed to ask about in deciding whether it applies. */
type CommandState = Pick<
  EditorState,
  "selection" | "drag" | "crop" | "plate" | "draft" | "activeSpline"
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
 * alone would not -- "Delete spline" rather than a bare "Delete".
 */
interface CommandGroup {
  label: string;
  commands: readonly ToolCommand[];
}

const SELECTION_COMMANDS: CommandGroup = {
  label: "Selection",
  commands: [
    {
      name: "Select all",
      hint: `Select the whole canvas (${ACCEL}+A)`,
      run: (store) => {
        store.selectAll();
      },
    },
    {
      name: "Deselect",
      hint: `Deselect (${ACCEL}+D)`,
      enabled: (state) => state.selection !== null,
      run: (store) => {
        store.clearSelection();
      },
    },
  ],
};

const COMMANDS: Record<ToolId, CommandGroup | null> = {
  type: null,
  brush: null,
  line: null,
  box: null,
  ellipse: null,
  fill: null,
  erase: null,
  stamp: null,
  select: SELECTION_COMMANDS,
  lasso: SELECTION_COMMANDS,
  dropper: null,
  spline: {
    label: "Splines",
    commands: [
      {
        name: "Delete spline",
        hint: "Delete the selected spline",
        enabled: (state) => state.draft !== null || state.activeSpline !== null,
        run: (store) => {
          const target = store.targetSpline();
          if (target) store.deleteSpline(target.id);
        },
      },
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
  reference: {
    label: "Reference image",
    commands: [
      {
        name: "Load image…",
        hint: "Choose a reference image. You can also drag one onto the window or paste it.",
        run: (store) => {
          chooseReferenceImage(store);
        },
      },
      {
        name: "Fit",
        hint: "Fit the reference image to the canvas, keeping its proportions",
        enabled: hasReference,
        run: (store) => {
          store.resetReference(cellAspect(store.getState().plate.font));
        },
      },
      {
        name: "Remove",
        hint: "Remove the reference image",
        enabled: hasReference,
        run: (store) => {
          store.removeReference();
        },
      },
    ],
  },
  crop: {
    label: "Crop area",
    commands: [
      {
        name: "Reset",
        hint: "Reset the crop area to the whole canvas (Esc)",
        enabled: cropIsLive,
        run: (store) => {
          store.resetCrop();
        },
      },
      {
        name: "Apply",
        hint: "Crop the canvas to this area (Enter)",
        // Only while the frame says something. One sitting exactly on the
        // canvas edges has nothing to cut to, and applying it would push an
        // undo step that changed nothing.
        enabled: cropIsLive,
        primary: true,
        run: (store) => {
          commitCrop(store);
        },
      },
    ],
  },
  pan: {
    label: "View",
    commands: [
      {
        name: "Fit to window",
        hint: `Zoom to fit the canvas in the window (${ACCEL}+9)`,
        run: (store) => {
          store.requestFit();
        },
      },
      {
        name: "Center",
        hint: "Center the canvas in the window",
        run: (store) => {
          store.requestCenter();
        },
      },
    ],
  },
};

const CHANNEL_NAMES: Record<Channel, string> = { char: "Char", fg: "Fg", bg: "Bg" };

/** What each part of a cell is called in a sentence, for the tooltips. */
const CHANNEL_NOUNS: Record<Channel, string> = {
  char: "the character",
  fg: "the foreground color",
  bg: "the background color",
};

const ALL_CHANNELS: readonly Channel[] = ["char", "fg", "bg"];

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
  return {
    caption: "Affects",
    verb: "Change",
    channels,
    flags: state.apply,
    set: (store, patch) => store.setApply(patch),
  };
}

const NIB_SHAPE_NAMES: Record<NibShape, string> = {
  square: "square",
  round: "round",
  cross: "cross",
};

/**
 * What a nib button is called.
 *
 * The count across first, because that is what distinguishes one rung from
 * the next, and the shape after it, which the mark has already drawn. A
 * nib that is not as deep as it is wide says both counts, since "8 cells"
 * would otherwise claim a block twice the height it paints. One cell is
 * one cell and has no shape worth naming: all three come to the same
 * single square.
 */
function nibLabel(nib: Nib): string {
  const across =
    nib.width === nib.height
      ? `${nib.width} ${nib.width === 1 ? "cell" : "cells"}`
      : `${nib.width} by ${nib.height} cells`;
  return nib.width === 1 && nib.height === 1 ? across : `${across}, ${NIB_SHAPE_NAMES[nib.shape]}`;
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
function Caption({ id, children }: { id: string; children: string }): React.ReactElement {
  return (
    <span className="tool-options-label" id={id}>
      {children}
    </span>
  );
}

/**
 * One of a few, as segmented buttons: raised buttons edge to edge, the
 * chosen one sunk. The joined shape says "pick one" before the buttons
 * are read, where a row of separate buttons says "any of these".
 */
function Segments({
  labelledBy,
  children,
}: {
  labelledBy: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <fieldset className="tool-options-segments" aria-labelledby={labelledBy}>
      {children}
    </fieldset>
  );
}

/** The zoom as a whole percentage, which is what the dropdown can show. */
function zoomPercent(zoom: number): number {
  return Math.round(zoom * 100);
}

export function ToolOptions(): React.ReactElement {
  const state = useEditor();
  const {
    tool,
    shapeStyle,
    nib: liveNib,
    prefs,
    selection,
    drag,
    crop,
    plate,
    draft,
    activeSpline,
    splineTension,
    fillContiguous,
    fillMatch,
    viewport,
  } = state;
  const store = useStore();

  /*
   * The guide the controls are about: the one being drawn, else the one
   * selected. Curve is live whether or not there is one, because it also
   * says what the next guide drawn will be; Closed path needs a guide
   * with enough points for closing it to mean anything.
   */
  const target = tool === "spline" ? store.targetSpline() : null;
  const closable = target !== null && target.points.length > MIN_SPLINE_POINTS;

  const parts = channelSet(tool, state);
  const shape = shapeFor(tool);
  const nibbed = usesNib(tool, shapeStyle);
  /*
   * The three tools whose business is a block of cells rather than a
   * stroke: the stamp puts one down, and the two selection tools are how
   * one is lifted and where Ctrl+V lands it. How a block covers what is
   * under it belongs to all three.
   */
  const pastes = tool === "stamp" || tool === "select" || tool === "lasso";
  const commands = COMMANDS[tool];
  const zoom = zoomPercent(viewport.zoom);

  // ---- zone 1: the cell

  const cellZone: React.ReactNode[] = [];
  if (parts) {
    cellZone.push(
      <Caption key="affects-caption" id="affects-label">
        {parts.caption}
      </Caption>,
      /*
       * Toggles rather than segments: any of the three can be on at
       * once, and keeping them separate buttons is what says so, beside
       * the joined ones that say one of a few.
       */
      <fieldset key="affects" className="tool-options-group" aria-labelledby="affects-label">
        {parts.channels.map((channel) => (
          <button
            key={channel}
            type="button"
            className="tool-options-toggle"
            aria-pressed={parts.flags[channel]}
            aria-label={CHANNEL_NAMES[channel]}
            title={`${parts.verb} ${CHANNEL_NOUNS[channel]}`}
            onClick={() => {
              parts.set(store, { [channel]: !parts.flags[channel] });
            }}
          >
            {CHANNEL_ICON[channel]}
          </button>
        ))}
      </fieldset>,
    );
  }

  // ---- zone 2: how the tool lays cells down

  const behaviourZone: React.ReactNode[] = [];
  if (shape !== null) {
    behaviourZone.push(
      <Caption key="shape-caption" id="shape-label">
        Shape
      </Caption>,
      <Segments key="shape" labelledBy="shape-label">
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
            {SHAPE_STYLE_ICON[style.id]}
            {style.word}
          </button>
        ))}
      </Segments>,
    );
  }

  /*
   * The nib, as five whole nibs rather than a shape crossed with a size.
   * The product of the two was fifteen buttons for ten distinct
   * footprints, most of which nobody would reach for; this is the five
   * worth having, and each button draws the one it is. Last in its zone,
   * because it is the one segment that comes and goes while its tool is
   * still selected.
   */
  if (nibbed) {
    behaviourZone.push(
      <Caption key="nib-caption" id="nib-label">
        Nib
      </Caption>,
      <Segments key="nib" labelledBy="nib-label">
        {NIBS.map((nib) => (
          <button
            key={`${nib.width}x${nib.height}-${nib.shape}`}
            type="button"
            className="tool-options-segment tool-options-segment-icon nib-button"
            aria-pressed={sameNib(liveNib, nib)}
            aria-label={nibLabel(nib)}
            title={`${nibLabel(nib)}. Press [ or ] to step through nibs.`}
            onClick={() => {
              store.setNib(nib);
            }}
          >
            {nibMark(nib)}
          </button>
        ))}
      </Segments>,
    );
  }

  if (tool === "spline") {
    behaviourZone.push(
      <Caption key="curve-caption" id="curve-label">
        Curve
      </Caption>,
      <Segments key="curve" labelledBy="curve-label">
        {TENSIONS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            className="tool-options-segment"
            aria-pressed={(target?.tension ?? splineTension) === preset.value}
            title={preset.hint}
            onClick={() => {
              store.setSplineTension(preset.value);
            }}
          >
            {TENSION_ICON[preset.name]}
            {preset.name}
          </button>
        ))}
      </Segments>,
      <label
        key="closed"
        className="tool-options-check"
        title="Join the last point back to the first"
      >
        <input
          type="checkbox"
          checked={target?.closed ?? false}
          disabled={!closable}
          onChange={(event) => {
            if (target) store.setSplineClosed(target.id, event.target.checked);
          }}
        />
        Closed path
      </label>,
    );
  }

  /*
   * How a block lands. The same preference Edit > Paste uses, and it
   * keeps its place in that menu: Ctrl+V works under any tool, so its
   * mode has to be reachable from wherever you are. Here it is not a copy
   * of a command but the tool's own behaviour -- putting a block down is
   * the whole of what the stamp does, and the thing the selection tools
   * are a prelude to.
   */
  if (pastes) {
    behaviourZone.push(
      <Caption key="paste-caption" id="paste-label">
        Paste
      </Caption>,
      <Segments key="paste" labelledBy="paste-label">
        {PASTE_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className="tool-options-segment"
            aria-pressed={prefs.pasteMode === mode.id}
            aria-label={pasteLabel(mode.name)}
            title={mode.hint}
            onClick={() => {
              store.setPasteMode(mode.id);
            }}
          >
            {PASTE_MODE_ICON[mode.id]}
            {mode.name}
          </button>
        ))}
      </Segments>,
    );
  }

  /*
   * How far a fill reaches: through touching cells or across the layer,
   * and what counts as the same cell on the way. Match is a dropdown
   * rather than a second row of the cell icons, which would sit right
   * beside Affects and look like it.
   */
  if (tool === "fill") {
    behaviourZone.push(
      <label
        key="contiguous"
        className="tool-options-check"
        title="Fill only the cells touching the one clicked. Off, fill every matching cell on the layer."
      >
        <input
          type="checkbox"
          checked={fillContiguous}
          onChange={(event) => {
            store.setFillContiguous(event.target.checked);
          }}
        />
        Contiguous
      </label>,
      <Caption key="match-caption" id="match-label">
        Match
      </Caption>,
      <select
        key="match"
        className="tool-options-select"
        aria-labelledby="match-label"
        title="What counts as the same cell as the one clicked"
        value={fillMatch}
        onChange={(event) => {
          store.setFillMatch(event.target.value as FillMatch);
        }}
      >
        {FILL_MATCHES.map((match) => (
          <option key={match.id} value={match.id}>
            {match.name}
          </option>
        ))}
      </select>,
    );
  }

  /*
   * The crop area's size, to set it to an exact one or to read what Apply
   * will leave. Typing grows or shrinks it from its top-left corner, the
   * way the Document panel's size fields do; the handles are for anything
   * else, and the fields follow them while they are dragged.
   */
  if (tool === "crop" && crop) {
    behaviourZone.push(
      <Caption key="size-caption" id="size-label">
        Size
      </Caption>,
      <NumberField
        key="width"
        label="Crop width, in columns"
        className="field-narrow tool-options-number"
        min={MIN_DIMENSION}
        max={MAX_DIMENSION}
        value={crop.width}
        onCommit={(width) => {
          store.setCropSize(width, crop.height);
        }}
      />,
      <span key="cols" className="tool-options-unit" aria-hidden="true">
        cols
      </span>,
      <NumberField
        key="height"
        label="Crop height, in rows"
        className="field-narrow tool-options-number"
        min={MIN_DIMENSION}
        max={MAX_DIMENSION}
        value={crop.height}
        onCommit={(height) => {
          store.setCropSize(crop.width, height);
        }}
      />,
      <span key="rows" className="tool-options-unit" aria-hidden="true">
        rows
      </span>,
    );
  }

  // ---- zone 3: what you see

  const displayZone: React.ReactNode[] = [];

  /*
   * The one switch here that is about seeing rather than drawing, kept for
   * the Spline tool because the toolbar column has no switch for splines.
   * The same setting as the one in the View menu; there is only one of it.
   * Picking the tool up shows them again, so turning it off is for a look
   * without them before moving on.
   */
  if (tool === "spline") {
    displayZone.push(
      <label key="visible" className="tool-options-check" title="Show splines">
        <input
          type="checkbox"
          checked={prefs.showSplines}
          onChange={() => {
            store.toggleSplines();
          }}
        />
        Visible
      </label>,
    );
  }

  /*
   * How much of the picture shows. A slider for judging it by eye and a
   * field for setting it to the number; both are the one setting.
   */
  if (tool === "reference") {
    displayZone.push(
      <Caption key="opacity-caption" id="opacity-label">
        Opacity
      </Caption>,
      <input
        key="opacity-slider"
        type="range"
        id="reference-opacity"
        className="tool-options-slider"
        min={Math.round(MIN_REFERENCE_OPACITY * 100)}
        max={100}
        step={1}
        value={Math.round((plate.reference?.opacity ?? 0) * 100)}
        disabled={plate.reference === null}
        aria-labelledby="opacity-label"
        title="Reference image opacity"
        onChange={(event) => {
          store.setReferenceOpacity(Number(event.target.value) / 100);
        }}
      />,
      <NumberField
        key="opacity-field"
        label="Reference opacity, in percent"
        className="field-narrow tool-options-number"
        min={Math.round(MIN_REFERENCE_OPACITY * 100)}
        max={100}
        value={Math.round((plate.reference?.opacity ?? 0) * 100)}
        onCommit={(percent) => {
          store.setReferenceOpacity(percent / 100);
        }}
      />,
      <span key="percent" className="tool-options-unit" aria-hidden="true">
        %
      </span>,
    );
  }

  /*
   * The zoom, as a level you can see and choose. The status bar shows it
   * too, but a region away from the tool that changes it.
   */
  if (tool === "pan") {
    const levels = ZOOM_PRESETS.includes(zoom) ? ZOOM_PRESETS : [zoom, ...ZOOM_PRESETS];
    displayZone.push(
      <Caption key="zoom-caption" id="zoom-label">
        Zoom
      </Caption>,
      <select
        key="zoom"
        className="tool-options-select tool-options-zoom"
        aria-labelledby="zoom-label"
        title={`Zoom level (${ACCEL}+= and ${ACCEL}+- step it)`}
        value={String(zoom)}
        onChange={(event) => {
          store.setZoom(Number(event.target.value) / 100);
        }}
      >
        {levels.map((level) => (
          <option key={level} value={String(level)}>
            {level}%
          </option>
        ))}
      </select>,
    );
  }

  const zones = (
    [
      ["cell", cellZone],
      ["behaviour", behaviourZone],
      ["display", displayZone],
    ] as const
  ).filter(([, zone]) => zone.length > 0);

  return (
    <div className="tool-options">
      {/*
       * The bar takes the window's own columns, and the line runs across
       * the tools and the canvas, so the commands end over the canvas's
       * right edge -- wherever that is -- rather than out over the panels.
       */}
      <div className="tool-options-line">
        {/*
         * The tool, named. The status bar says what to do with it, which is
         * a longer thing and a different one; this is the label on the
         * controls to its right, and without it they belong to nothing.
         */}
        <span className="tool-options-name">
          <span className="tool-options-icon" aria-hidden="true">
            {TOOL_ICON[tool]}
          </span>
          {/*
           * Every name, stacked in one cell with all but the live one hidden,
           * so the box is as wide as the longest and what follows it stays
           * put when the tool changes. Measured rather than set, so it holds
           * in whatever font the system draws the chrome in.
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

        {zones.map(([name, zone]) => (
          <span key={name} className="tool-options-zone">
            <Separator />
            {zone}
          </span>
        ))}

        {commands ? (
          <>
            <span className="tool-options-spacer" />
            <fieldset className="tool-options-group" aria-label={commands.label}>
              {commands.commands.map((command) => (
                <button
                  key={command.name}
                  type="button"
                  className={
                    command.primary
                      ? "tool-options-button tool-options-default"
                      : "tool-options-button"
                  }
                  title={command.hint}
                  disabled={
                    command.enabled?.({
                      selection,
                      drag,
                      crop,
                      plate,
                      draft,
                      activeSpline,
                    }) === false
                  }
                  onClick={() => {
                    command.run(store);
                  }}
                >
                  {command.name}
                </button>
              ))}
            </fieldset>
          </>
        ) : null}
      </div>
    </div>
  );
}
