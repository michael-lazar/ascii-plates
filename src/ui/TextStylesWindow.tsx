/**
 * Text Styles: a dialog that restyles typed text in other Unicode
 * letterforms (see core/textStyles) and puts it on the canvas.
 *
 * A field over one list: each row is a style's name, and beside it the
 * typed text in that style, small and laid out cell by cell in the
 * document's font, so every style can be compared at once and how each
 * sits in a cell judged before it is placed. With nothing typed the names
 * stand alone. There are no headings and no word on how well a style
 * fits: the list is in a familiar-first order, and the rows show the fit
 * for themselves.
 *
 * The list is driven from the field, as a combo box's is, so the focus
 * never leaves it: Up and Down pick a style, Enter places it. Place holds
 * the text over the canvas as a paste in the brush's colors and closes
 * the dialog, so a second Enter sets it down. Copy puts it on the
 * clipboard instead, for use elsewhere, and leaves the dialog open.
 *
 * A dialog rather than a window kept open beside the canvas: Place is
 * the end of the job, and what is left to do is on the canvas. What was
 * typed, the style and Spaced are kept in the store, so the next line is
 * a click away.
 */

import { useId } from "react";
import { styleText, TEXT_STYLES } from "@/core/textStyles";
import { graphemeWidth, toGraphemes } from "@/core/unicode";
import { drawingFamily } from "@/render/metrics";
import { isComposing } from "@/ui/dom";
import { useEditor, useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";

interface TextStylesWindowProps {
  onClose: () => void;
}

export function TextStylesWindow({ onClose }: TextStylesWindowProps): React.ReactElement {
  const store = useStore();
  const { plate, textStylesDraft } = useEditor();
  const { text, spaced } = textStylesDraft;
  const found = TEXT_STYLES.findIndex((entry) => entry.id === textStylesDraft.styleId);
  const chosen = Math.max(0, found);
  const ids = useId();
  const optionId = (index: number) => `${ids}-style-${index}`;

  const family = drawingFamily(plate.font.family);
  const style = TEXT_STYLES[chosen]!;
  const result = text === "" ? "" : styleText(style, text, spaced);

  const setChosen = (index: number) => {
    store.setTextStylesDraft({ styleId: TEXT_STYLES[index]!.id });
  };

  const choose = (index: number) => {
    const to = Math.max(0, Math.min(TEXT_STYLES.length - 1, index));
    setChosen(to);
    document.getElementById(optionId(to))?.scrollIntoView?.({ block: "nearest" });
  };

  const place = (styled = result) => {
    if (styled === "") return;
    onClose();
    store.placeText(styled);
  };

  const copy = () => {
    if (result === "") return;
    navigator.clipboard.writeText(result).then(
      () => {
        store.setMessage("Copied");
      },
      () => {
        store.setMessage("Could not copy to the clipboard");
      },
    );
  };

  return (
    <Modal
      title="Text Styles"
      className="modal-text-styles"
      onClose={onClose}
      onSubmit={() => {
        place();
      }}
    >
      <div className="text-styles-body">
        <div className="row">
          <label htmlFor={`${ids}-text`}>Text</label>
          <input
            id={`${ids}-text`}
            type="text"
            className="grow"
            aria-label="Text to style"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${ids}-list`}
            aria-activedescendant={optionId(chosen)}
            spellCheck={false}
            autoComplete="off"
            // biome-ignore lint/a11y/noAutofocus: the field is what the dialog is opened for
            autoFocus
            value={text}
            onFocus={(event) => {
              event.currentTarget.select();
            }}
            onChange={(event) => {
              store.setTextStylesDraft({ text: event.target.value });
            }}
            onKeyDown={(event) => {
              if (isComposing(event.nativeEvent)) return;
              const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
              if (step === undefined) return;
              event.preventDefault();
              choose(chosen + step);
            }}
          />
        </div>

        <div
          id={`${ids}-list`}
          className="well text-styles-list"
          role="listbox"
          aria-label="Styles"
        >
          {TEXT_STYLES.map((entry, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the field takes the keys for the list
            <div
              key={entry.id}
              id={optionId(index)}
              role="option"
              tabIndex={-1}
              aria-selected={index === chosen}
              className="text-styles-option"
              // The field keeps the focus, and with it the keys.
              onPointerDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                setChosen(index);
              }}
              onDoubleClick={() => {
                setChosen(index);
                if (text !== "") place(styleText(entry, text, spaced));
              }}
            >
              <span className="text-styles-name">{entry.name}</span>
              <span className="text-styles-sample" style={{ fontFamily: family }}>
                {text === "" ? null : <Cells text={styleText(entry, text, spaced)} />}
              </span>
            </div>
          ))}
        </div>

        <div className="row text-styles-row">
          <label className="text-styles-spaced" title="Add a blank space between each character">
            <input
              type="checkbox"
              checked={spaced}
              onChange={(event) => {
                store.setTextStylesDraft({ spaced: event.target.checked });
              }}
            />
            Spaced
          </label>
          <button
            type="button"
            title="Copy the styled text"
            disabled={result === ""}
            onClick={copy}
          >
            Copy
          </button>
          <button
            type="submit"
            title="Paste the styled text onto the canvas (Enter)"
            disabled={result === ""}
          >
            Place
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Text laid out as the canvas lays it out: each character in a cell of
 * its own, one or two wide, with its glyph centred there. A character
 * the document's font lacks is drawn by another, often wider than the
 * cell or narrower, and set as a run of text those would close up or
 * spread out; in cells, what overlaps here overlaps on the canvas.
 */
function Cells({ text }: { text: string }): React.ReactElement {
  return (
    <>
      {toGraphemes(text).map((g, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: the cells are only ever redrawn whole
          key={i}
          className={
            graphemeWidth(g) === 2 ? "text-styles-cell text-styles-cell-wide" : "text-styles-cell"
          }
        >
          {g}
        </span>
      ))}
    </>
  );
}
