import { BORDER_STYLES } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, type Theme } from "@/core/colors";
import { MAX_DIMENSION, MIN_DIMENSION, type TextBlock } from "@/core/plate";
import type { Align } from "@/core/text";
import { getTheme } from "@/core/themes";
import { ColorChooser } from "@/ui/ColorChooser";
import { useEditor, useStore } from "@/ui/hooks";
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";

const ALIGNMENTS: Align[] = ["left", "center", "right"];

/** What a background slot may be, on top of the palette itself. */
const BACKGROUND_EXTRAS = [COLOR_DEFAULT, COLOR_INHERIT];

function TextBlockFields({
  which,
  block,
  theme,
}: {
  which: "title" | "caption";
  block: TextBlock;
  theme: Theme;
}): React.ReactElement {
  const store = useStore();
  const label = which === "title" ? "Title" : "Caption";

  return (
    <fieldset style={{ marginTop: 4 }}>
      <legend>{label}</legend>
      <textarea
        className="grow"
        style={{ width: "100%" }}
        rows={2}
        value={block.text}
        aria-label={`${label} text`}
        onChange={(event) => {
          store.setTextBlock(which, { text: event.target.value });
        }}
      />
      <div className="row">
        <span className="row-label">Align</span>
        {ALIGNMENTS.map((align) => (
          <button
            key={align}
            type="button"
            className="grow"
            aria-pressed={block.align === align}
            onClick={() => {
              store.setTextBlock(which, { align });
            }}
          >
            {align}
          </button>
        ))}
      </div>
      <div className="row">
        <span className="row-label">Color</span>
        <ColorChooser
          label={`${label} color`}
          value={block.color}
          theme={theme}
          channel="fg"
          onChange={(color) => {
            store.setTextBlock(which, { color });
          }}
        />
      </div>
    </fieldset>
  );
}

export function PlatePanel(): React.ReactElement {
  const { plate } = useEditor();
  const store = useStore();
  const theme = getTheme(plate.themeId);

  return (
    <Panel id="plate" title="Plate">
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
        <legend>Border</legend>
        <div className="row">
          <label>
            <input
              type="checkbox"
              checked={plate.border.enabled}
              onChange={(event) => {
                store.setBorder({ enabled: event.target.checked });
              }}
            />
            Show
          </label>
        </div>

        {/*
         * Captioned and on a row of its own, so the dropdown starts where
         * the inset fields and the colour swatches below it start. Sharing
         * the row with the Show checkbox pushed it in by the width of that
         * checkbox and its label, which is the one control in the fieldset
         * that did not line up with the rest.
         */}
        <div className="row">
          <span className="row-label">Style</span>
          <select
            className="grow"
            aria-label="Border style"
            value={plate.border.styleId}
            onChange={(event) => {
              store.setBorder({ styleId: event.target.value });
            }}
          >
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
          <span className="row-label">Inset</span>
          <NumberField
            min={0}
            max={MAX_DIMENSION}
            value={plate.border.inset.x}
            label="Border inset x"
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
            label="Border inset y"
            title="Rows between the canvas edge and the border, top and bottom"
            onCommit={(y) => {
              store.setBorderInset("y", y);
            }}
          />
        </div>

        {/*
         * Art may be drawn over the frame and out into the margin, which
         * means it can land there by accident too. This is the broom.
         */}
        <div className="row">
          <span className="row-label" />
          <button
            type="button"
            className="grow"
            title="Erase every layer's cells on the border line and outside it"
            onClick={() => {
              store.clearMargin();
            }}
          >
            Clear margin
          </button>
        </div>

        <div className="row">
          <span className="row-label">Color</span>
          <ColorChooser
            label="Border color"
            value={plate.border.color}
            theme={theme}
            channel="fg"
            onChange={(color) => {
              store.setBorder({ color });
            }}
          />
          <ColorChooser
            label="Border background"
            value={plate.border.background}
            theme={theme}
            channel="bg"
            extras={BACKGROUND_EXTRAS}
            // Second of the pair, so its menu hangs from the right edge.
            align="right"
            onChange={(background) => {
              store.setBorder({ background });
            }}
          />
        </div>
      </fieldset>

      <TextBlockFields which="title" block={plate.title} theme={theme} />
      <TextBlockFields which="caption" block={plate.caption} theme={theme} />
    </Panel>
  );
}
