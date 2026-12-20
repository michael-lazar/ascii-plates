/**
 * The frame round the art: a border, a margin, a title and a caption.
 *
 * It belongs to the file, like the Document panel above it, but is a panel
 * of its own so it can be folded or floated apart from the size and font.
 * The frame is measured from the border line or drawn on it, in Default's
 * colours, chosen in the Colors panel.
 */

import { BORDER_NONE_ID, BORDER_STYLES } from "@/core/border";
import { MAX_HEIGHT, MAX_WIDTH } from "@/core/plate";
import { useEditor, useStore } from "@/ui/hooks";
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";

export function FramePanel(): React.ReactElement {
  const { plate, prefs } = useEditor();
  const store = useStore();
  const { frame } = plate;
  const defaults = prefs.newDocument.frame;
  const atDefaults =
    frame.border === defaults.border &&
    frame.masked === defaults.masked &&
    frame.inset.x === defaults.inset.x &&
    frame.inset.y === defaults.inset.y;

  /*
   * The switch for the whole frame is on the title bar, since the panel
   * is the frame: it reads as the panel's own on and off, as an effect's
   * checkbox does in Photoshop's Layer Style, and a folded panel still
   * shows it. Off, the groups grey out and keep their values for when it
   * comes back.
   */
  const titleSwitch = (
    <input
      type="checkbox"
      aria-label="Use frame"
      title="Frame the canvas"
      checked={frame.enabled}
      onChange={(event) => {
        store.setFrameEnabled(event.target.checked);
      }}
    />
  );

  return (
    <Panel id="frame" title="Frame" titleSwitch={titleSwitch}>
      {/*
       * Two groups, as the Document panel has Canvas and Font: the frame's
       * shape, then its lettering.
       */}
      <fieldset disabled={!frame.enabled}>
        <legend>Border</legend>
        {/*
         * None is in the list rather than a checkbox beside it: a frame
         * that wants a margin and a caption and no rule says so here.
         * Style, since the group's legend already says Border.
         */}
        <div className="row">
          <span className="row-label">Style</span>
          <select
            className="grow"
            aria-label="Border style"
            value={frame.border}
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

        {/*
         * The border is centred, so one margin per axis says everything.
         * One row, each box followed by its unit: with a unit after each,
         * the first unit is not read as the second box's label, which is
         * what had them on a row each. The boxes are short, so the pairs
         * can stand apart as the options bar's do.
         */}
        <div className="row">
          <span className="row-label">Margin</span>
          <NumberField
            min={0}
            max={MAX_WIDTH}
            value={frame.inset.x}
            integer
            className="field-short"
            label="Margin columns"
            title="Set the left and right margin (columns)"
            onCommit={(x) => {
              store.setMargin("x", x);
            }}
          />
          <span className="muted">cols</span>
          <NumberField
            min={0}
            max={MAX_HEIGHT}
            value={frame.inset.y}
            integer
            className="field-short field-next-pair"
            label="Margin rows"
            title="Set the top and bottom margin (rows)"
            onCommit={(y) => {
              store.setMargin("y", y);
            }}
          />
          <span className="muted">rows</span>
        </div>

        {/*
         * Beside the margin it acts on. It hides rather than erases, so it
         * can be turned off again to see what was drawn out there. The
         * label says which cells, so it has no tooltip.
         */}
        <div className="row">
          <label>
            <input
              type="checkbox"
              checked={frame.masked}
              onChange={(event) => {
                store.setFrameMasked(event.target.checked);
              }}
            />
            Hide art on the border and margin
          </label>
        </div>

        {/*
         * At the foot of the group it puts back, as the font's Reset is.
         * Disabled when there is nothing to go back to, so whether the
         * frame is the default can be read off the button.
         */}
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Reset to the default frame"
            disabled={atDefaults}
            onClick={() => {
              store.resetFrame();
            }}
          >
            Reset
          </button>
        </div>
      </fieldset>

      {/*
       * Text only. The lettering is centred on the border, in the
       * default ink; the alignment buttons and the colour pickers that
       * used to sit under each block were choices the reference
       * material never makes.
       */}
      <fieldset disabled={!frame.enabled}>
        <legend>Title and caption</legend>
        <div className="row row-top">
          <span className="row-label">Title</span>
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
        <div className="row row-top">
          <span className="row-label">Caption</span>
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
