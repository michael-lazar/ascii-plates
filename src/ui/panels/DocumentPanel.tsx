/**
 * The document: the sheet's size, the font it is drawn in, and the ground
 * under the art.
 *
 * Everything here belongs to the file rather than to a layer or a tool.
 * Size and font are the whole document's: the font because the plate's
 * proportions are the font's, so it is saved with the plate and the
 * default is only what a new plate starts with. The rest is the
 * Ground, named for the row it has in the Layers panel, which is where it
 * is shown and hidden. The two panels share the name so that the row that
 * hides a thing and the group that edits it are called the same thing.
 */

import { useState } from "react";
import { BORDER_NONE_ID, BORDER_STYLES } from "@/core/border";
import { MAX_DIMENSION, MIN_DIMENSION, plateTheme } from "@/core/plate";
import {
  type FontSpec,
  MAX_FONT_SIZE,
  MAX_LETTER_SPACING,
  MAX_LINE_HEIGHT,
  MIN_FONT_SIZE,
  MIN_LETTER_SPACING,
  MIN_LINE_HEIGHT,
} from "@/render/metrics";
import { ColorChooser } from "@/ui/ColorChooser";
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

/** The ground's colours are palette slots: no Default, no Transparent. */
const NO_EXTRAS: readonly number[] = [];

export function DocumentPanel(): React.ReactElement {
  const { plate, defaultFont } = useEditor();
  const store = useStore();
  const theme = plateTheme(plate);
  const { families, status, refresh } = useSystemFonts();
  const { font } = plate;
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
              title="Read the system's fixed-pitch families again"
              onClick={refresh}
            >
              {REFRESH_ICON}
            </button>
          ) : null}
        </div>

        <div className="row">
          <span className="row-label row-label-wide">Size</span>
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
          <span className="row-label row-label-wide">Spacing</span>
          <NumberField
            label="Letter spacing"
            step={0.5}
            min={MIN_LETTER_SPACING}
            max={MAX_LETTER_SPACING}
            value={font.letterSpacing}
            title="Extra width added to every cell"
            onCommit={(letterSpacing) => {
              store.setFont({ letterSpacing });
            }}
          />
        </div>

        <div className="row">
          <span className="row-label row-label-wide">Line</span>
          <NumberField
            label="Line height"
            step={0.05}
            min={MIN_LINE_HEIGHT}
            max={MAX_LINE_HEIGHT}
            value={font.lineHeight}
            title="Cell height as a multiple of the font size"
            onCommit={(lineHeight) => {
              store.setFont({ lineHeight });
            }}
          />
        </div>

        <div className="row">
          <label className="row-label row-label-wide" htmlFor="font-ambiguous-width">
            Ambiguous
          </label>
          <select
            id="font-ambiguous-width"
            className="grow"
            title="How many cells a character Unicode marks as ambiguous width takes, such as ─ ░ ○ → °. Wide matches a terminal set to treat them as wide."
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
            title="Back to the font a new plate starts with"
            disabled={sameFont(font, defaultFont)}
            onClick={() => {
              store.resetFont();
            }}
          >
            Reset
          </button>
        </div>
      </fieldset>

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

        {/*
         * Art may be drawn over the border and out into the margin, which
         * means it can land there by accident too. This is the broom, last in the group: the
         * one control here that acts on the art rather than setting the plate.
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
