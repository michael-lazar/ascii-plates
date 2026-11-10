/**
 * The document: the sheet's size, and the ground under the art.
 *
 * Everything here belongs to the file rather than to a layer or a tool.
 * Size is the one thing that is the whole document's; the rest is the
 * Ground, named for the row it has in the Layers panel, which is where it
 * is shown and hidden. The two panels share the name so that the row that
 * hides a thing and the group that edits it are called the same thing.
 */

import { BORDER_NONE_ID, BORDER_STYLES } from "@/core/border";
import { MAX_DIMENSION, MIN_DIMENSION } from "@/core/plate";
import { getTheme } from "@/core/themes";
import { ColorChooser } from "@/ui/ColorChooser";
import { useEditor, useStore } from "@/ui/hooks";
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";

/** The ground's colours are palette slots: no Default, no Transparent. */
const NO_EXTRAS: readonly number[] = [];

export function DocumentPanel(): React.ReactElement {
  const { plate } = useEditor();
  const store = useStore();
  const theme = getTheme(plate.themeId);

  return (
    // Still "plate" to the layout, so a saved column order keeps its place.
    <Panel id="plate" title="Document">
      <div className="row">
        <span className="row-label">Size</span>
        <NumberField
          label="Canvas width"
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          value={plate.width}
          onCommit={(width) => {
            store.resize(width, plate.height);
          }}
        />
        <span>×</span>
        <NumberField
          label="Canvas height"
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          value={plate.height}
          onCommit={(height) => {
            store.resize(plate.width, height);
          }}
        />
      </div>

      <fieldset style={{ marginTop: 4 }}>
        <legend>Ground</legend>

        {/*
         * One pair for the whole ground. The paper is the background; the
         * border, the lettering and every cell painted Default take the
         * foreground. The rule and the two text blocks used to carry
         * colours of their own -- six choices, two of which had no control
         * anywhere -- and a plate with a red rule on white paper is not a
         * plate this editor needs to make.
         */}
        <div className="row">
          <span className="row-label">Color</span>
          <ColorChooser
            label="Ground foreground"
            value={plate.ground.fg}
            theme={theme}
            ground={plate.ground}
            channel="fg"
            extras={NO_EXTRAS}
            onChange={(color) => {
              store.setGroundColor("fg", color);
            }}
          />
          <ColorChooser
            label="Ground background"
            value={plate.ground.bg}
            theme={theme}
            ground={plate.ground}
            channel="bg"
            extras={NO_EXTRAS}
            // Second of the pair, so its menu hangs from the right edge.
            align="right"
            onChange={(color) => {
              store.setGroundColor("bg", color);
            }}
          />
        </div>

        {/*
         * None is in the list rather than a checkbox beside it. Hiding is
         * the Layers panel's job, and the Ground's eye hides the lettering
         * along with the rule; a plate that wants a caption and no rule
         * says so here.
         */}
        <div className="row">
          <span className="row-label">Border</span>
          <select
            className="grow"
            aria-label="Border style"
            value={plate.border.styleId}
            onChange={(event) => {
              store.setBorderStyle(event.target.value);
            }}
          >
            <option value={BORDER_NONE_ID}>None</option>
            {BORDER_STYLES.map((style) => (
              <option key={style.id} value={style.id}>
                {style.name} {style.topLeft}
                {style.top}
                {style.topRight}
              </option>
            ))}
          </select>
        </div>

        {/* The border is centred, so one margin per axis says everything. */}
        <div className="row">
          <span className="row-label">Margin</span>
          <NumberField
            min={0}
            max={MAX_DIMENSION}
            value={plate.border.inset.x}
            label="Margin columns"
            title="Columns between the canvas edge and the border, each side"
            onCommit={(x) => {
              store.setBorderInset("x", x);
            }}
          />
          <span className="muted">x</span>
          <NumberField
            min={0}
            max={MAX_DIMENSION}
            value={plate.border.inset.y}
            label="Margin rows"
            title="Rows between the canvas edge and the border, top and bottom"
            onCommit={(y) => {
              store.setBorderInset("y", y);
            }}
          />
        </div>

        {/*
         * Art may be drawn over the border and out into the margin, which
         * means it can land there by accident too. This is the broom.
         */}
        <div className="row">
          <span className="row-label" />
          <button
            type="button"
            className="grow"
            title="Erase every layer's cells on the border and outside it"
            onClick={() => {
              store.clearMargin();
            }}
          >
            Erase outside the border
          </button>
        </div>

        {/*
         * Text only. The lettering is centred on the border, in the
         * ground's ink; the alignment buttons and the colour pickers that
         * used to sit under each block were choices the reference
         * material never makes.
         */}
        <div className="row" style={{ alignItems: "flex-start" }}>
          <span className="row-label" style={{ paddingTop: 4 }}>
            Title
          </span>
          <textarea
            className="grow"
            rows={2}
            value={plate.title.text}
            aria-label="Title text"
            onChange={(event) => {
              store.setTextBlock("title", event.target.value);
            }}
          />
        </div>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <span className="row-label" style={{ paddingTop: 4 }}>
            Caption
          </span>
          <textarea
            className="grow"
            rows={2}
            value={plate.caption.text}
            aria-label="Caption text"
            onChange={(event) => {
              store.setTextBlock("caption", event.target.value);
            }}
          />
        </div>
      </fieldset>
    </Panel>
  );
}
