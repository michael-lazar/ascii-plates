/**
 * The document: the sheet's size, the font it is drawn in, and the frame
 * round the art.
 *
 * Everything here belongs to the file rather than to a layer or a tool.
 * Size and font are the whole document's: the font because the plate's
 * proportions are the font's, so it is saved with the plate and the
 * default is only what a new plate starts with. The rest is the Frame:
 * its border, the margin round it, and the lettering centred on it. All
 * of it is measured from the border line or drawn on it. The colours it
 * is drawn in are Default's, chosen in the Colors panel.
 */

import { useState } from "react";
import { BORDER_NONE_ID, BORDER_STYLES } from "@/core/border";
import { MAX_DIMENSION, MIN_DIMENSION } from "@/core/plate";
import {
  type FontSpec,
  MAX_FONT_SIZE,
  MAX_LETTER_SPACING,
  MAX_LINE_HEIGHT,
  MIN_FONT_SIZE,
  MIN_LETTER_SPACING,
  MIN_LINE_HEIGHT,
} from "@/render/metrics";
import { useEditor, useStore } from "@/ui/hooks";
import { REFRESH_ICON } from "@/ui/icons";
import { Modal } from "@/ui/Modal";
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";
import { useSystemFonts } from "@/ui/useSystemFonts";

/** Whether two fonts draw a plate the same way. */
function sameFont(a: FontSpec, b: FontSpec): boolean {
  return (
    a.family === b.family &&
    a.size === b.size &&
    a.letterSpacing === b.letterSpacing &&
    a.lineHeight === b.lineHeight &&
    a.ambiguousWidth === b.ambiguousWidth
  );
}

export function DocumentPanel(): React.ReactElement {
  const { plate, defaultFont } = useEditor();
  const store = useStore();
  const { families, status, refresh } = useSystemFonts();
  const { font, frame } = plate;
  // The plate's font heads the list whenever the list does not hold it:
  // before the list has arrived, and when this machine does not have it --
  // which is worth saying, since the plate is drawn in the default. The
  // default comes next, then the installed families.
  const defaultFamily = defaultFont.family;
  const installed = families.filter((family) => family !== defaultFamily);
  const missing = status === "ready" && !families.includes(font.family);
  const showOwn = font.family !== defaultFamily && (status !== "ready" || missing);
  const [pendingWidth, setPendingWidth] = useState<1 | 2 | null>(null);

  return (
    <Panel id="document" title="Document">
      {/*
       * A row each, labelled and with its unit, as the Canvas Size dialog
       * has them: two bare boxes with a × between them left which was the
       * width, and in what, to the tooltip.
       */}
      <div className="row">
        <span className="row-label">Width</span>
        <NumberField
          label="Canvas width"
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          value={plate.width}
          onCommit={(width) => {
            store.resize(width, plate.height);
          }}
        />
        <span className="muted">columns</span>
      </div>
      <div className="row">
        <span className="row-label">Height</span>
        <NumberField
          label="Canvas height"
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          value={plate.height}
          onCommit={(height) => {
            store.resize(plate.width, height);
          }}
        />
        <span className="muted">rows</span>
      </div>

      <fieldset>
        <legend>Font</legend>
        <div className="row">
          <select
            className="grow"
            aria-label="Font family"
            value={font.family}
            onChange={(event) => {
              store.setFont({ family: event.target.value });
            }}
          >
            {showOwn ? (
              <option value={font.family}>
                {missing ? `${font.family} (not installed)` : font.family}
              </option>
            ) : null}
            <option value={defaultFamily}>{defaultFamily} (default)</option>
            {installed.map((family) => (
              <option key={family} value={family}>
                {family}
              </option>
            ))}
            {status === "loading" ? <option disabled>Loading…</option> : null}
            {status === "unavailable" ? <option disabled>Not available</option> : null}
          </select>
          {/*
           * Beside the list it refills, rather than a full-width button
           * below it saying what it does over again.
           */}
          {refresh ? (
            <button
              type="button"
              className="icon-button"
              aria-label="Refresh installed fonts"
              title="Reload the list of installed monospaced fonts"
              onClick={refresh}
            >
              {REFRESH_ICON}
            </button>
          ) : null}
        </div>

        <div className="row">
          <span className="row-label row-label-wide">Font size</span>
          <NumberField
            label="Font size"
            min={MIN_FONT_SIZE}
            max={MAX_FONT_SIZE}
            value={font.size}
            onCommit={(size) => {
              store.setFont({ size });
            }}
          />
        </div>

        <div className="row">
          <span className="row-label row-label-wide">Letter spacing</span>
          <NumberField
            label="Letter spacing"
            step={0.5}
            min={MIN_LETTER_SPACING}
            max={MAX_LETTER_SPACING}
            value={font.letterSpacing}
            title="Add width to every cell"
            onCommit={(letterSpacing) => {
              store.setFont({ letterSpacing });
            }}
          />
        </div>

        <div className="row">
          <span className="row-label row-label-wide">Line height</span>
          <NumberField
            label="Line height"
            step={0.05}
            min={MIN_LINE_HEIGHT}
            max={MAX_LINE_HEIGHT}
            value={font.lineHeight}
            title="Set the cell height as a multiple of the font size"
            onCommit={(lineHeight) => {
              store.setFont({ lineHeight });
            }}
          />
        </div>

        <div className="row">
          <label className="row-label row-label-wide" htmlFor="font-ambiguous-width">
            Ambiguous width
          </label>
          <select
            id="font-ambiguous-width"
            className="grow"
            title="How many cells to give characters of ambiguous width, such as ─ ░ ○ → °"
            value={font.ambiguousWidth}
            onChange={(event) => {
              const width = event.target.value === "2" ? 2 : 1;
              // Asked first only when the change would cost something.
              if (store.ambiguousWidthLosses(width) > 0) setPendingWidth(width);
              else store.setAmbiguousWidth(width);
            }}
          >
            <option value={1}>Narrow (1 cell)</option>
            <option value={2}>Wide (2 cells)</option>
          </select>
        </div>

        {/*
         * Disabled when there is nothing to go back to, so that whether
         * the plate is in the default font can be read off the button.
         */}
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Reset to the default font"
            disabled={sameFont(font, defaultFont)}
            onClick={() => {
              store.resetFont();
            }}
          >
            Reset
          </button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Frame</legend>

        {/*
         * The switch for the whole frame, first in its own group rather
         * than in the legend: every other group's legend is a caption, and
         * this reads the same as its menu item. Off, the settings under it
         * grey out and keep their values for when it comes back.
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
              max={MAX_DIMENSION}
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
              max={MAX_DIMENSION}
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
      </fieldset>
      {pendingWidth === null ? null : (
        <AmbiguousWidthDialog
          width={pendingWidth}
          losses={store.ambiguousWidthLosses(pendingWidth)}
          onClose={() => {
            setPendingWidth(null);
          }}
        />
      )}
    </Panel>
  );
}

interface AmbiguousWidthDialogProps {
  width: 1 | 2;
  /** How many characters the change would overwrite or push off the edge. */
  losses: number;
  onClose: () => void;
}

/** The question before a change of ambiguous width that would lose characters. */
function AmbiguousWidthDialog({
  width,
  losses,
  onClose,
}: AmbiguousWidthDialogProps): React.ReactElement {
  const store = useStore();
  return (
    <Modal
      title="Ambiguous Width"
      onClose={onClose}
      onSubmit={() => {
        store.setAmbiguousWidth(width);
        onClose();
      }}
    >
      <p className="modal-note">
        Making ambiguous characters {width === 2 ? "two cells wide" : "one cell wide"} overwrites{" "}
        {losses === 1 ? "1 character" : `${losses} characters`} next to them. You can undo it.
      </p>
      <div className="row modal-actions">
        <button type="submit" className="grow">
          Change
        </button>
        {/* biome-ignore lint/a11y/noAutofocus: the safe answer is the one under the hand */}
        <button type="button" className="grow" autoFocus onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
