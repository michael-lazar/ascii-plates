import { BORDER_STYLES } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { MAX_DIMENSION, MIN_DIMENSION, type TextBlock } from "@/core/plate";
import type { Align } from "@/core/text";
import { PALETTE_SLOT_NAMES } from "@/core/themes";
import { useEditor, useStore } from "@/ui/hooks";
import { Panel } from "@/ui/panels/Panel";

const SIDES = ["top", "right", "bottom", "left"] as const;
const ALIGNMENTS: Align[] = ["left", "center", "right"];

function ColorSelect({
  value,
  onChange,
  allowTransparent,
  label,
}: {
  value: number;
  onChange: (color: number) => void;
  allowTransparent?: boolean;
  label: string;
}): React.ReactElement {
  return (
    <select
      className="grow"
      aria-label={label}
      value={value}
      onChange={(event) => {
        onChange(Number(event.target.value));
      }}
    >
      <option value={COLOR_DEFAULT}>Default</option>
      {allowTransparent ? <option value={COLOR_INHERIT}>Transparent</option> : null}
      {PALETTE_SLOT_NAMES.map((name, index) => (
        <option key={name} value={index}>
          {name}
        </option>
      ))}
    </select>
  );
}

function TextBlockFields({
  which,
  block,
}: {
  which: "title" | "caption";
  block: TextBlock;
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
        <span className="row-label">Wrap</span>
        <input
          type="number"
          className="field-narrow"
          min={0}
          max={MAX_DIMENSION}
          value={block.wrapWidth}
          aria-label={`${label} wrap width`}
          title="Columns to wrap at; 0 follows the border width"
          onChange={(event) => {
            store.setTextBlock(which, { wrapWidth: Math.max(0, Number(event.target.value)) });
          }}
        />
        <span className="row-label">Gap</span>
        <input
          type="number"
          className="field-narrow"
          min={0}
          value={block.gap}
          aria-label={`${label} gap`}
          title="Blank rows between the text and the border"
          onChange={(event) => {
            store.setTextBlock(which, { gap: Math.max(0, Number(event.target.value)) });
          }}
        />
      </div>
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
        <ColorSelect
          label={`${label} color`}
          value={block.color}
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

  return (
    <Panel title="Plate">
      <div className="row">
        <span className="row-label">Size</span>
        <input
          type="number"
          className="field-narrow"
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          value={plate.width}
          aria-label="Canvas width"
          onChange={(event) => {
            store.resize(Number(event.target.value), plate.height);
          }}
        />
        <span>×</span>
        <input
          type="number"
          className="field-narrow"
          min={MIN_DIMENSION}
          max={MAX_DIMENSION}
          value={plate.height}
          aria-label="Canvas height"
          onChange={(event) => {
            store.resize(plate.width, Number(event.target.value));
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

        <div className="row">
          <span className="row-label">Inset</span>
          {SIDES.map((side) => (
            <input
              key={side}
              type="number"
              className="field-narrow"
              min={0}
              value={plate.border.inset[side]}
              aria-label={`Border inset ${side}`}
              title={side}
              onChange={(event) => {
                store.setBorderInset(side, Number(event.target.value));
              }}
            />
          ))}
        </div>
        <div className="row">
          <span className="row-label muted">t r b l</span>
        </div>

        <div className="row">
          <span className="row-label">Color</span>
          <ColorSelect
            label="Border color"
            value={plate.border.color}
            onChange={(color) => {
              store.setBorder({ color });
            }}
          />
          <ColorSelect
            label="Border background"
            allowTransparent
            value={plate.border.background}
            onChange={(background) => {
              store.setBorder({ background });
            }}
          />
        </div>
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Trim the canvas to the border rectangle"
            onClick={() => {
              store.cropToBorder();
            }}
          >
            Crop to border
          </button>
        </div>
      </fieldset>

      <TextBlockFields which="title" block={plate.title} />
      <TextBlockFields which="caption" block={plate.caption} />
    </Panel>
  );
}
