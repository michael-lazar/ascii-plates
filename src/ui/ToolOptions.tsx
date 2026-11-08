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
 * - The steady segments come first and the conditional ones trail. Writes
 *   is there for every tool that paints; Style can take Size away, so it
 *   sits before it; Size is last, because it is the only segment that can
 *   vanish while its tool is still selected, and a segment that vanishes
 *   must have nothing after it to drag along.
 */

import { NIB_SHAPES, type NibShape, TOOL_SIZES } from "@/core/nib";
import type { PasteMode } from "@/core/paint";
import type { ShapeStyle } from "@/core/shapes";
import { commitCrop } from "@/state/interactions";
import type { EditorStore } from "@/state/store";
import {
  type Channel,
  type EditorState,
  shapeFor,
  TOOLS,
  type ToolId,
  usesToolSize,
  writableChannels,
} from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { NIB_SHAPE_ICON, nibMark, SHAPE_STYLE_ICON, TOOL_ICON } from "@/ui/icons";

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
  { id: "transparent", name: "Transparent", hint: "Skip the blanks: what is under them shows" },
  { id: "over", name: "Over", hint: "Blanks included: the block covers everything it lands on" },
  { id: "under", name: "Under", hint: "Fill the gaps only: nothing already drawn is disturbed" },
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
 * Applying a crop is how a crop ends; Fit and Center are the whole of
 * what panning is for; selecting everything and selecting nothing are
 * where a selection starts and stops. Undo, Copy, Export and the rest are
 * things done to a document rather than with a tool, and they stay in the
 * menus. Without that line this strip becomes a second menu bar.
 */
interface ToolCommand {
  name: string;
  hint: string;
  run: (store: EditorStore) => void;
  /** Left out for a command that is always available. */
  enabled?: (state: Pick<EditorState, "selection" | "drag">) => boolean;
}

const NO_COMMANDS: readonly ToolCommand[] = [];

const SELECTION_COMMANDS: readonly ToolCommand[] = [
  {
    name: "All",
    hint: "Select the whole plate (Ctrl+A)",
    run: (store) => {
      store.selectAll();
    },
  },
  {
    name: "None",
    hint: "Drop the selection (Ctrl+D)",
    enabled: (state) => state.selection !== null,
    run: (store) => {
      store.clearSelection();
    },
  },
];

const COMMANDS: Record<ToolId, readonly ToolCommand[]> = {
  type: NO_COMMANDS,
  brush: NO_COMMANDS,
  line: NO_COMMANDS,
  box: NO_COMMANDS,
  ellipse: NO_COMMANDS,
  fill: NO_COMMANDS,
  erase: NO_COMMANDS,
  stamp: NO_COMMANDS,
  select: SELECTION_COMMANDS,
  lasso: SELECTION_COMMANDS,
  dropper: NO_COMMANDS,
  crop: [
    {
      name: "Apply",
      hint: "Crop to the rectangle just dragged (Enter)",
      // Only while there is one. A crop with nothing dragged out has no
      // rectangle to cut to, and the tool's whole gesture is dragging one.
      enabled: (state) => state.drag?.kind === "crop",
      run: (store) => {
        commitCrop(store);
      },
    },
  ],
  pan: [
    {
      name: "Fit",
      hint: "Scale the plate to the window and centre it",
      run: (store) => {
        store.requestFit();
      },
    },
    {
      name: "Center",
      hint: "Put the plate back in the middle, at this zoom",
      run: (store) => {
        store.requestCenter();
      },
    },
  ],
};

const CHANNELS: Record<Channel, { name: string; hint: string }> = {
  char: { name: "Char", hint: "Write the character" },
  fg: { name: "Fg", hint: "Write the foreground colour" },
  bg: { name: "Bg", hint: "Write the background colour" },
};

/**
 * The three nib shapes.
 *
 * The hint says what the nib covers rather than what it is called, since
 * the icon has already said what it is called.
 */
const NIB_SHAPE_NAMES: Record<NibShape, { name: string; hint: string }> = {
  square: { name: "Square nib", hint: "Every cell of the block" },
  round: { name: "Round nib", hint: "A disc, the corners of the block left out" },
  cross: { name: "Cross nib", hint: "The pointer's own row and column" },
};

function toolName(tool: ToolId): string {
  return TOOLS.find((def) => def.id === tool)?.name ?? "";
}

/** A rule between two segments, in the chrome's own groove. */
function Separator(): React.ReactElement {
  return <span className="tool-options-rule" aria-hidden="true" />;
}

export function ToolOptions(): React.ReactElement {
  const { tool, shapeStyle, toolSize, nibShape, apply, prefs, selection, drag } = useEditor();
  const store = useStore();

  const channels = writableChannels(tool);
  const shape = shapeFor(tool);
  const sized = usesToolSize(tool, shapeStyle);
  /*
   * The three tools whose business is a block of cells rather than a
   * stroke: the stamp puts one down, and the two selection tools are how
   * one is lifted and where Ctrl+V lands it. How a block covers what is
   * under it belongs to all three.
   */
  const pastes = tool === "stamp" || tool === "select" || tool === "lasso";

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
          <span className="tool-options-label" id="writes-label">
            Writes
          </span>
          {/*
           * Toggle buttons rather than checkboxes: three of each say the
           * same thing, and the buttons say it in the voice every other
           * control on this bar is already speaking -- and in about
           * two-thirds of the width, which this line has none of to spare.
           */}
          <fieldset className="tool-options-group" aria-labelledby="writes-label">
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
       * The nib: which cells it covers, then how many of them.
       *
       * One segment under one label rather than two, because it is one
       * answer asked in two halves -- and because the bar would not take
       * a second label anyway. The shapes come first for the reason Style
       * comes before Size: every size button is drawn in whichever shape
       * is chosen, so the shape has to be settled before the sizes can be
       * read. A rule divides them, the same rule that divides the
       * segments, since within a group it is still a change of subject.
       */}
      {sized ? (
        <>
          <Separator />
          <span className="tool-options-label" id="nib-label">
            Nib
          </span>
          <fieldset className="tool-options-group" aria-labelledby="nib-label">
            {NIB_SHAPES.map((shape) => (
              <button
                key={shape}
                type="button"
                className="nib-shape-button"
                aria-pressed={nibShape === shape}
                aria-label={NIB_SHAPE_NAMES[shape].name}
                title={`${NIB_SHAPE_NAMES[shape].name} — ${NIB_SHAPE_NAMES[shape].hint}`}
                onClick={() => {
                  store.setNibShape(shape);
                }}
              >
                {NIB_SHAPE_ICON[shape]}
              </button>
            ))}
            <Separator />
            {TOOL_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                className="nib-button"
                aria-pressed={toolSize === size}
                aria-label={`Size ${size}`}
                title={`${size} ${size === 1 ? "cell" : "cells"} across ([ and ])`}
                onClick={() => {
                  store.setToolSize(size);
                }}
              >
                {nibMark(size, nibShape)}
              </button>
            ))}
          </fieldset>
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
       * those: Apply is how a crop ends, Fit and Center are what panning
       * is for, All and None are where a selection starts and stops.
       * Everything else a tool can be the subject of stays in the menus.
       *
       * They come last, after the options. An option says what the tool
       * is; a command is a thing you do with it, and the two should not be
       * read as one row.
       */}
      {COMMANDS[tool].length > 0 ? (
        <>
          <Separator />
          <span className="tool-options-group">
            {COMMANDS[tool].map((command) => (
              <button
                key={command.name}
                type="button"
                className="tool-options-button"
                title={command.hint}
                disabled={command.enabled?.({ selection, drag }) === false}
                onClick={() => {
                  command.run(store);
                }}
              >
                {command.name}
              </button>
            ))}
          </span>
        </>
      ) : null}
    </div>
  );
}
