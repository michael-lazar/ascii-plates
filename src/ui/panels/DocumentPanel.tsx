/**
 * The document: the sheet's size and the font it is drawn in.
 *
 * Everything here belongs to the file rather than to a layer or a tool,
 * in the groups Settings' New Documents tab gives a plate not made yet.
 * The font is the whole document's because the plate's proportions are
 * the font's, so it is saved with the plate and the default is only what
 * a new plate starts with. The frame round the art is the Frame panel's.
 */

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
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";
import { asksForFontAccess, fontListNote, useSystemFonts } from "@/ui/useSystemFonts";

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
  const { families, status, canList, blocked, refresh } = useSystemFonts();
  // The refresh beside the list is an icon, so the note names it by its glyph.
  const note = fontListNote(status, canList, blocked, "↻");
  const asks = asksForFontAccess(status, canList, blocked);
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

  return (
    <Panel id="document" title="Document">
      {/*
       * A row each, labelled and with its unit, as the Canvas Size dialog
       * and Settings have them. Typing grows or shrinks the sheet from its
       * top-left corner, as Canvas Size does.
       */}
      <fieldset>
        <legend>Canvas</legend>
        <div className="row">
          <span className="row-label">Width</span>
          <NumberField
            integer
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
            integer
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
      </fieldset>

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
            {note ? <option disabled>{note}</option> : null}
          </select>
          {/*
           * Beside the list it refills. Left out where the browser cannot
           * list fonts, since no press would change the list.
           */}
          {refresh ? (
            <button
              type="button"
              className="icon-button"
              aria-label={asks ? "Allow font access" : "Refresh installed fonts"}
              title={asks ? "Allow font access" : "Reload the list of installed monospaced fonts"}
              onClick={refresh}
            >
              {REFRESH_ICON}
            </button>
          ) : null}
        </div>
        {/*
         * The Font Browser, on a row of its own under the list as Reset is
         * under the box, so the list keeps the row for a long name.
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
            Browse fonts…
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
            title="Treat ambiguous Unicode characters as 1 or 2 cells wide"
            value={font.ambiguousWidth}
            onChange={(event) => {
              // No question first, even when it overwrites: Undo puts it back.
              store.setAmbiguousWidth(event.target.value === "2" ? 2 : 1);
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
            title="Draw box-drawing, block, braille and mosaic characters so they connect cleanly across cells"
            value={font.blocks}
            onChange={(event) => {
              store.setFont({ blocks: event.target.value === "font" ? "font" : "app" });
            }}
          >
            <option value="app">Override Font</option>
            <option value="font">Use Font Glyphs</option>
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
    </Panel>
  );
}
