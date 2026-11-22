/**
 * The frame round the art: its border, the margin round it, and the
 * lettering centred on it.
 *
 * It belongs to the file, as the Document panel's size and font do, but
 * is a separate thing to reach for: set once a drawing is under way,
 * where the size and the font are settled before it starts. All of it is
 * measured from the border line or drawn on it. The colours it is drawn
 * in are Default's, chosen in the Colors panel.
 */

import { BORDER_NONE_ID, BORDER_STYLES } from "@/core/border";
import { MAX_HEIGHT, MAX_WIDTH } from "@/core/plate";
import { useEditor, useStore } from "@/ui/hooks";
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";

export function FramePanel(): React.ReactElement {
  const { plate } = useEditor();
  const store = useStore();
  const { frame } = plate;

  return (
    <Panel id="frame" title="Frame">
      {/*
       * The switch for the whole frame, first, worded as its menu item.
       * Off, the settings under it grey out and keep their values for
       * when it comes back.
       */}
      <div className="row">
        <label title="Give the canvas a border and a margin">
          <input
            type="checkbox"
            checked={frame.enabled}
            onChange={(event) => {
              store.setFrameEnabled(event.target.checked);
            }}
          />
          Use frame
        </label>
      </div>

      <fieldset className="frame-settings" disabled={!frame.enabled}>
        {/*
         * None is in the list rather than a checkbox beside it: a frame
         * that wants a margin and a caption and no rule says so here.
         */}
        <div className="row">
          <span className="row-label">Border</span>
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
         * The border is centered, so one margin per axis says everything.
         * A row each, with the unit spelled out, as the size has them at
         * the top of the panel; one label over the two holds them together.
         * On one line, the unit after the first box read as the second
         * box's label.
         */}
        <div className="row">
          <span className="row-label">Margin</span>
          <NumberField
            min={0}
            max={MAX_WIDTH}
            value={frame.inset.x}
            label="Margin columns"
            title="Set the left and right margin, in columns"
            onCommit={(x) => {
              store.setMargin("x", x);
            }}
          />
          <span className="muted">columns</span>
        </div>
        <div className="row">
          <span className="row-label" />
          <NumberField
            min={0}
            max={MAX_HEIGHT}
            value={frame.inset.y}
            label="Margin rows"
            title="Set the top and bottom margin, in rows"
            onCommit={(y) => {
              store.setMargin("y", y);
            }}
          />
          <span className="muted">rows</span>
        </div>

        {/*
         * Text only. The lettering is centred on the border, in the
         * default ink; the alignment buttons and the colour pickers that
         * used to sit under each block were choices the reference
         * material never makes.
         */}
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

        {/*
         * Last, beside the margin it acts on, and where it cannot be
         * taken for the switch that turns the whole group on. It hides
         * rather than erases, so it can be turned off again to see what
         * was drawn out there.
         */}
        <div className="row">
          <span className="row-label" />
          <label title="Hide art on the border and in the margin">
            <input
              type="checkbox"
              checked={frame.masked}
              onChange={(event) => {
                store.setFrameMasked(event.target.checked);
              }}
            />
            Mask the frame
          </label>
        </div>
      </fieldset>
    </Panel>
  );
}
