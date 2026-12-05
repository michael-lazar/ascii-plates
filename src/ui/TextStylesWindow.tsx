/**
 * Text Styles: a window that restyles typed text in other Unicode
 * letterforms (see core/textStyles) and puts it on the canvas.
 *
 * A field over one list: each row is a style's name, and beside it the
 * typed text in that style, small and in the document's font, so every
 * style can be compared at once and how each sits in a cell judged
 * before it is placed. With nothing typed the names stand alone. There are
 * no headings and no word on how well a style fits: the list is in a
 * familiar-first order, and the rows show the fit for themselves.
 *
 * The list is driven from the field, as a combo box's is, so the focus
 * never leaves it: Up and Down pick a style, Enter places it. Place holds
 * the text over the canvas as a paste in the brush's colors, and gives the
 * canvas the keys, so a second Enter sets it down. Copy puts it on the
 * clipboard instead, for use elsewhere.
 *
 * It floats over the canvas as Character Lookup does (see FloatingWindow).
 */

import { useId, useState } from "react";
import { styleText, TEXT_STYLES } from "@/core/textStyles";
import { graphemeWidth, toGraphemes } from "@/core/unicode";
import { drawingFamily } from "@/render/metrics";
import { focusCanvas, isComposing } from "@/ui/dom";
import { FloatingWindow } from "@/ui/FloatingWindow";
import { useEditor, useStore } from "@/ui/hooks";

/** Where the window opens the first time: left of the sidebar, under the bars. */
const FIRST_TOP = 64;
const FIRST_RIGHT = 304 + 24;
const WIDTH = 300;

export function TextStylesWindow(): React.ReactElement | null {
  const { prefs } = useEditor();
  return prefs.showTextStyles ? <StylesWindow /> : null;
}

function StylesWindow(): React.ReactElement {
  const store = useStore();
  const { prefs, textStylesBehind, plate } = useEditor();
  const [text, setText] = useState("");
  const [spaced, setSpaced] = useState(false);
  const [chosen, setChosen] = useState(0);
  const ids = useId();
  const optionId = (index: number) => `${ids}-style-${index}`;

  const family = drawingFamily(plate.font.family);
  const style = TEXT_STYLES[chosen]!;
  const result = text === "" ? "" : styleText(style, text, spaced);

  const position = prefs.textStylesPosition ?? {
    x: Math.max(0, window.innerWidth - WIDTH - FIRST_RIGHT),
    y: FIRST_TOP,
  };

  const choose = (index: number) => {
    const to = Math.max(0, Math.min(TEXT_STYLES.length - 1, index));
    setChosen(to);
    document.getElementById(optionId(to))?.scrollIntoView?.({ block: "nearest" });
  };

  const place = () => {
    if (result === "") return;
    store.placeText(result);
    focusCanvas();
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
    <FloatingWindow
      title="Text Styles"
      className="text-styles"
      position={position}
      behind={textStylesBehind}
      onMove={(x, y) => {
        store.moveTextStyles(x, y);
      }}
      onRaise={() => {
        store.raiseTextStyles();
      }}
      onClose={() => {
        store.toggleTextStyles();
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
            // biome-ignore lint/a11y/noAutofocus: the field is what the window is opened for
            autoFocus
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            onKeyDown={(event) => {
              if (isComposing(event.nativeEvent)) return;
              const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
              if (step !== undefined) {
                event.preventDefault();
                choose(chosen + step);
              } else if (event.key === "Enter") {
                event.preventDefault();
                place();
              } else return;
              // The canvas's keys are not to be had from here.
              event.stopPropagation();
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
                if (text !== "") {
                  store.placeText(styleText(entry, text, spaced));
                  focusCanvas();
                }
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
                setSpaced(event.target.checked);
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
            type="button"
            className="default-button"
            title="Paste the styled text onto the canvas (Enter)"
            disabled={result === ""}
            onClick={place}
          >
            Place
          </button>
        </div>
      </div>
    </FloatingWindow>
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
