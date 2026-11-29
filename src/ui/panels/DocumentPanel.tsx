/**
 * The document: the sheet's size and the font it is drawn in.
 *
 * Everything here belongs to the file rather than to a layer or a tool.
 * The font is the whole document's because the plate's proportions are
 * the font's, so it is saved with the plate and the default is only what
 * a new plate starts with. The frame round the art is the file's too, and
 * has a panel of its own.
 */

import { useState } from "react";
import { MIN_DIMENSION, maxHeightFor, maxWidthFor } from "@/core/plate";
import {
  DEFAULT_FONT,
  type FontSpec,
  familyLabel,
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
    a.ambiguousWidth === b.ambiguousWidth &&
    a.blocks === b.blocks
  );
}

export function DocumentPanel(): React.ReactElement {
  const { plate, defaultFont, monospaceFamily } = useEditor();
  const store = useStore();
  const { families, status, refresh } = useSystemFonts();
  const { font } = plate;
  // The plate's font heads the list whenever the list does not hold it:
  // before the list has arrived, and when this machine does not have it --
  // which is worth saying, since the plate is drawn in the system's face.
  // That face comes next, as Settings lists it, then the installed
  // families. Where the browser cannot name it, it is the keyword.
  const systemFamily = monospaceFamily ?? DEFAULT_FONT.family;
  const installed = families.filter((family) => family !== systemFamily);
  const missing = status === "ready" && !families.includes(font.family);
  const showOwn = font.family !== systemFamily && (status !== "ready" || missing);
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
          max={maxWidthFor(plate.height)}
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
          max={maxHeightFor(plate.width)}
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
            <option value={systemFamily}>{familyLabel(systemFamily)} (system)</option>
            {installed.map((family) => (
              <option key={family} value={family}>
                {family}
              </option>
            ))}
            {status === "loading" ? <option disabled>Loading…</option> : null}
            {status === "unavailable" ? <option disabled>Not available</option> : null}
          </select>
          {/*
           * Beside the list it refills. Left out where the browser cannot
           * list fonts, since no press would change the list.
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
        {/*
         * The Font Browser, on a row of its own under the list as Reset is
         * under the box, so the list keeps the row for a long name.
         * A word, since the three dots open a menu on the hotkey bar and
         * a window here, and one mark should not do both.
         */}
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Browse and preview fonts"
            onClick={() => {
              store.showFonts();
            }}
          >
            Browse…
          </button>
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
            title="How many cells to give characters of ambiguous width"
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

        <div className="row">
          <label className="row-label row-label-wide" htmlFor="font-blocks">
            Block drawing
          </label>
          <select
            id="font-blocks"
            className="grow"
            title="Override the font's glyphs for block elements, so they fill the cell"
            value={font.blocks}
            onChange={(event) => {
              store.setFont({ blocks: event.target.value === "font" ? "font" : "app" });
            }}
          >
            <option value="app">Built-in</option>
            <option value="font">Use font</option>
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
