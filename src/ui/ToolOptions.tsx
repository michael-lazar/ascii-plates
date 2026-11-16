/**
 * The options bar: what the live tool is about to do, in one line.
 *
 * The toolbar says which tool; this says how it behaves. It is the only
 * home for a tool's options -- they used to be spread across the toolbar
 * column, a fieldset in the Colors panel and three radio items in the Edit
 * menu, which is not a decision anybody made, just the places each one
 * happened to be invented in.
 *
 * Two rules keep it still, both about movement rather than content:
 *
 * - The bar is one height, always. A tool with no options still names
 *   itself, so the strip never collapses and the canvas below it never
 *   shifts.
 * - The steady segments come first and the conditional ones trail. Affects
 *   is there for every tool that paints; Style can take Size away, so it
 *   sits before it; Size is last, because it is the only segment that can
 *   vanish while its tool is still selected, and a segment that vanishes
 *   must have nothing after it to drag along.
 */

import { cropChangesCanvas } from "@/core/crop";
import { NIBS, type Nib, type NibShape, sameNib } from "@/core/nib";
import type { PasteMode } from "@/core/paint";
import { MIN_REFERENCE_OPACITY } from "@/core/reference";
import type { ShapeStyle } from "@/core/shapes";
import { MIN_SPLINE_POINTS, TENSIONS } from "@/core/spline";
import type { CursorStyle } from "@/render/renderer";
import { commitCrop } from "@/state/interactions";
import type { EditorStore } from "@/state/store";
import {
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
import { nibMark, SHAPE_STYLE_ICON, TOOL_ICON } from "@/ui/icons";
import { NumberField } from "@/ui/NumberField";
import { cellAspect, chooseReferenceImage } from "@/ui/reference";

/**
 * The two shape styles.
 *
 * Named "Shape ..." rather than plainly: the Fill tool is a tool, and two
 * controls called Fill is one too many to tell apart by ear.
 */
const SHAPE_STYLES: ReadonlyArray<{ id: ShapeStyle; name: string; hint: string }> = [
  { id: "outline", name: "Shape outline", hint: "Draw the shape's edge only" },
  { id: "fill", name: "Shape fill", hint: "Draw every cell the shape covers" },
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
 * The Type tool's three cursors. Short names for the bar, with the whole
 * of each in its label and tooltip; Block blinks too, but a block that
 * held steady would hide the glyph it is on, so it has no steady twin to
 * be told apart from.
 */
const CURSOR_STYLE_OPTIONS: ReadonlyArray<{
  id: CursorStyle;
  name: string;
  label: string;
  hint: string;
}> = [
  {
    id: "underline",
    name: "Underline",
    label: "Steady underline",
    hint: "A steady line along the bottom of the cell",
  },
  {
    id: "blinking-underline",
    name: "Blinking",
    label: "Blinking underline",
    hint: "A line along the bottom of the cell that blinks",
  },
  {
    id: "block",
    name: "Block",
    label: "Blinking block",
    hint: "The whole cell blinks, with its character shown in reverse",
  },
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
 * The commands a tool carries, as against the options it has.
 *
 * A command earns its place here by being part of the tool's own gesture
 * -- the thing you reach for while that tool is in your hand, mid-task.
 * Applying a crop is how a crop ends; zooming, Fit and Center are the
 * whole of what panning is for; selecting everything and selecting nothing are
 * where a selection starts and stops. Undo, Copy, Export and the rest are
 * things done to a document rather than with a tool, and they stay in the
 * menus. Without that line this strip becomes a second menu bar.
 */
interface ToolCommand {
  name: string;
  hint: string;
  run: (store: EditorStore) => void;
  /** Left out for a command that is always available. */
  enabled?: (state: CommandState) => boolean;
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
 * A tool's commands, under the caption they are read with: "Selection
 * All None", "Crop area Apply Reset". Every other segment on the bar is
 * captioned, and a row of bare verbs at the end read as belonging to
 * whichever caption came last.
 */
interface CommandGroup {
  label: string;
  commands: readonly ToolCommand[];
}

const SELECTION_COMMANDS: CommandGroup = {
  label: "Selection",
  commands: [
    {
      name: "All",
      hint: `Select the whole canvas (${ACCEL}+A)`,
      run: (store) => {
        store.selectAll();
      },
    },
    {
      name: "None",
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
        name: "Delete",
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
    label: "Image",
    commands: [
      {
        name: "Load…",
        hint: "Choose a reference image. You can also drag one onto the window or paste it.",
        run: (store) => {
          chooseReferenceImage(store);
        },
      },
      {
        name: "Reset",
        hint: "Reset the reference image to fit the canvas, keeping its proportions",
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
        name: "Apply",
        hint: "Crop the canvas to this area (Enter)",
        // Only while the frame says something. One sitting exactly on the
        // canvas edges has nothing to cut to, and applying it would push an
        // undo step that changed nothing.
        enabled: cropIsLive,
        run: (store) => {
          commitCrop(store);
        },
      },
      {
        name: "Reset",
        hint: "Reset the crop area to the whole canvas (Esc)",
        enabled: cropIsLive,
        run: (store) => {
          store.resetCrop();
        },
      },
    ],
  },
  pan: {
    label: "Zoom",
    commands: [
      // The View menu's zoom steps, so the tool that moves the view can
      // also scale it without a trip to the menu or the keyboard.
      {
        name: "Zoom in",
        hint: `Zoom in a step (${ACCEL}+=)`,
        run: (store) => {
          store.zoomBy(1.25);
        },
      },
      {
        name: "Zoom out",
        hint: `Zoom out a step (${ACCEL}+-)`,
        run: (store) => {
          store.zoomBy(1 / 1.25);
        },
      },
      {
        name: "Actual size",
        hint: `Zoom back to 100% (${ACCEL}+0)`,
        run: (store) => {
          store.setZoom(1);
        },
      },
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

const CHANNELS: Record<Channel, { name: string; hint: string }> = {
  char: { name: "Char", hint: "Change the character" },
  fg: { name: "Fg", hint: "Change the foreground color" },
  bg: { name: "Bg", hint: "Change the background color" },
};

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

function toolName(tool: ToolId): string {
  return TOOLS.find((def) => def.id === tool)?.name ?? "";
}

/** A rule between two segments, in the chrome's own groove. */
function Separator(): React.ReactElement {
  return <span className="tool-options-rule" aria-hidden="true" />;
}

export function ToolOptions(): React.ReactElement {
  const {
    tool,
    shapeStyle,
    nib: liveNib,
    apply,
    prefs,
    selection,
    drag,
    crop,
    plate,
    draft,
    activeSpline,
    splineTension,
  } = useEditor();
  const store = useStore();

  /*
   * The guide the controls are about: the one being drawn, else the one
   * selected. Curve is live whether or not there is one, because it also
   * says what the next guide drawn will be; Path needs a guide with
   * enough points for closing it to mean anything.
   */
  const target = tool === "spline" ? store.targetSpline() : null;
  const closable = target !== null && target.points.length > MIN_SPLINE_POINTS;

  const channels = writableChannels(tool);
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
  /*
   * What the tool's View switch shows and hides: the thing the tool
   * edits. The reference image's is idle until there is a picture, as
   * its opacity is.
   */
  const view =
    tool === "spline"
      ? {
          shown: prefs.showSplines,
          disabled: false,
          showHint: "Show splines",
          hideHint: "Hide splines",
          toggle: () => store.toggleSplines(),
        }
      : tool === "reference"
        ? {
            shown: prefs.showReference,
            disabled: plate.reference === null,
            showHint: "Show the reference image",
            hideHint: "Hide the reference image",
            toggle: () => store.toggleReference(),
          }
        : null;

  return (
    <div className="tool-options">
      {/*
       * The tool, named. The status bar says what to do with it, which is
       * a longer thing and a different one; this is the label on the
       * controls to its right, and without it they belong to nothing.
       */}
      <span className="tool-options-name">
        <span className="tool-options-icon" aria-hidden="true">
          {TOOL_ICON[tool]}
        </span>
        {toolName(tool)}
      </span>

      {channels.length > 0 ? (
        <>
          <Separator />
          <span className="tool-options-label" id="affects-label">
            Affects
          </span>
          {/*
           * Toggle buttons rather than checkboxes: three of each say the
           * same thing, and the buttons say it in the voice every other
           * control on this bar is already speaking -- and in about
           * two-thirds of the width, which this line has none of to spare.
           */}
          <fieldset className="tool-options-group" aria-labelledby="affects-label">
            {channels.map((channel) => (
              <button
                key={channel}
                type="button"
                className="tool-options-button"
                aria-pressed={apply[channel]}
                title={CHANNELS[channel].hint}
                onClick={() => {
                  store.setApply({ [channel]: !apply[channel] });
                }}
              >
                {CHANNELS[channel].name}
              </button>
            ))}
          </fieldset>
        </>
      ) : null}

      {tool === "type" ? (
        <>
          <Separator />
          <span className="tool-options-label" id="cursor-label">
            Cursor
          </span>
          <fieldset className="tool-options-group" aria-labelledby="cursor-label">
            {CURSOR_STYLE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className="tool-options-button"
                aria-pressed={prefs.cursorStyle === option.id}
                aria-label={option.label}
                title={option.hint}
                onClick={() => {
                  store.setCursorStyle(option.id);
                }}
              >
                {option.name}
              </button>
            ))}
          </fieldset>
        </>
      ) : null}

      {shape !== null ? (
        <>
          <Separator />
          <span className="tool-options-label" id="style-label">
            Style
          </span>
          <fieldset className="tool-options-group" aria-labelledby="style-label">
            {SHAPE_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                className="tool-options-icon-button"
                aria-pressed={shapeStyle === style.id}
                aria-label={style.name}
                title={`${style.name} — ${style.hint}`}
                onClick={() => {
                  store.setShapeStyle(style.id);
                }}
              >
                {SHAPE_STYLE_ICON[style.id]}
              </button>
            ))}
          </fieldset>
        </>
      ) : null}

      {/*
       * The nib, as five whole nibs rather than a shape crossed with a
       * size. The product of the two was fifteen buttons for ten distinct
       * footprints, most of which nobody would reach for; this is the
       * five worth having, and each button draws the one it is.
       */}
      {nibbed ? (
        <>
          <Separator />
          <span className="tool-options-label" id="nib-label">
            Nib
          </span>
          <fieldset className="tool-options-group" aria-labelledby="nib-label">
            {NIBS.map((nib) => (
              <button
                key={`${nib.width}x${nib.height}-${nib.shape}`}
                type="button"
                className="nib-button"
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
          </fieldset>
        </>
      ) : null}

      {tool === "spline" ? (
        <>
          <Separator />
          <span className="tool-options-label" id="curve-label">
            Curve
          </span>
          <fieldset className="tool-options-group" aria-labelledby="curve-label">
            {TENSIONS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className="tool-options-button"
                aria-pressed={(target?.tension ?? splineTension) === preset.value}
                title={preset.hint}
                onClick={() => {
                  store.setSplineTension(preset.value);
                }}
              >
                {preset.name}
              </button>
            ))}
          </fieldset>
          <Separator />
          <span className="tool-options-label" id="path-label">
            Path
          </span>
          <fieldset className="tool-options-group" aria-labelledby="path-label">
            {[
              { closed: false, name: "Open", hint: "End the spline at its last point" },
              { closed: true, name: "Closed", hint: "Join the last point back to the first" },
            ].map((option) => (
              <button
                key={option.name}
                type="button"
                className="tool-options-button"
                aria-pressed={target !== null && target.closed === option.closed}
                disabled={!closable}
                title={option.hint}
                onClick={() => {
                  if (target) store.setSplineClosed(target.id, option.closed);
                }}
              >
                {option.name}
              </button>
            ))}
          </fieldset>
        </>
      ) : null}

      {view ? (
        <>
          <Separator />
          {/*
           * The one switch here that is about seeing rather than drawing.
           *
           * It belongs on this bar because this is the tool whose work it
           * is about -- and it is Show and Hide rather than a command,
           * because it says what the canvas is showing rather than doing
           * anything to the plate. The same switch as the one in the View
           * menu; there is only one of it. Picking the tool up shows the
           * thing again, so Hide is for a look without it before moving on.
           */}
          <span className="tool-options-label" id="view-label">
            Visible
          </span>
          <fieldset className="tool-options-group" aria-labelledby="view-label">
            {[
              { shown: true, name: "Show", hint: view.showHint },
              { shown: false, name: "Hide", hint: view.hideHint },
            ].map((option) => (
              <button
                key={option.name}
                type="button"
                className="tool-options-button"
                aria-pressed={view.shown === option.shown}
                disabled={view.disabled}
                title={option.hint}
                onClick={() => {
                  if (view.shown !== option.shown) view.toggle();
                }}
              >
                {option.name}
              </button>
            ))}
          </fieldset>
        </>
      ) : null}

      {/*
       * How much of the picture shows. A slider for judging it by eye and
       * a field for setting it to the number; both are the one setting.
       */}
      {tool === "reference" ? (
        <>
          <Separator />
          <span className="tool-options-label" id="opacity-label">
            Opacity
          </span>
          <input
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
          />
          <NumberField
            label="Reference opacity, in percent"
            className="field-narrow tool-options-number"
            min={Math.round(MIN_REFERENCE_OPACITY * 100)}
            max={100}
            value={Math.round((plate.reference?.opacity ?? 0) * 100)}
            onCommit={(percent) => {
              store.setReferenceOpacity(percent / 100);
            }}
          />
          <span aria-hidden="true">%</span>
        </>
      ) : null}

      {/*
       * How a block lands. The same preference Edit > Paste uses, and it
       * keeps its place in that menu: Ctrl+V works under any tool, so its
       * mode has to be reachable from wherever you are. Here it is not a
       * copy of a command but the tool's own behaviour -- putting a block
       * down is the whole of what the stamp does, and the thing the
       * selection tools are a prelude to.
       */}
      {pastes ? (
        <>
          <Separator />
          <span className="tool-options-label" id="paste-label">
            Paste
          </span>
          <fieldset className="tool-options-group" aria-labelledby="paste-label">
            {PASTE_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className="tool-options-button"
                aria-pressed={prefs.pasteMode === mode.id}
                aria-label={pasteLabel(mode.name)}
                title={mode.hint}
                onClick={() => {
                  store.setPasteMode(mode.id);
                }}
              >
                {mode.name}
              </button>
            ))}
          </fieldset>
        </>
      ) : null}

      {/*
       * The commands that are part of the tool's own gesture, and only
       * those: Apply is how a crop ends, zooming, Fit and Center are what
       * panning is for, All and None are where a selection starts and stops.
       * Everything else a tool can be the subject of stays in the menus.
       *
       * They come last, after the options. An option says what the tool
       * is; a command is a thing you do with it, and the two should not be
       * read as one row.
       */}
      {commands ? (
        <>
          <Separator />
          <span className="tool-options-label" id="commands-label">
            {commands.label}
          </span>
          <fieldset className="tool-options-group" aria-labelledby="commands-label">
            {commands.commands.map((command) => (
              <button
                key={command.name}
                type="button"
                className="tool-options-button"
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
  );
}
