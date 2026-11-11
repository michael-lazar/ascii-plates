/**
 * The colour window: any colour at all, for one named target.
 *
 * It is opened for something -- the foreground, the background, one slot
 * of the palette -- and says which in its title, so there is no channel
 * to choose inside it. Three ways in: the RGB value itself, the fixed
 * colours of the 256-colour table, and the colours the plate already
 * uses. Nothing happens until OK.
 */

import { useId, useMemo, useState } from "react";
import {
  type ColorRef,
  directColor,
  directFromHex,
  extendedHex,
  hexToRgb,
  INDEXED_SIZE,
  isIndexedColor,
  PALETTE_SIZE,
} from "@/core/colors";
import { usedExtendedColors } from "@/core/plate";
import { colorName } from "@/core/themes";
import { useEditor } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";

type Tab = "rgb" | "indexed" | "used";

const TABS: ReadonlyArray<[Tab, string]> = [
  ["rgb", "RGB"],
  ["indexed", "256"],
  ["used", "In use"],
];

const CHANNELS = ["R", "G", "B"] as const;

/**
 * The cube as six rows of thirty-six, green down the rows and red then
 * blue along them, so each row runs through six ramps from dark to light.
 * Index order would put it in six blocks with the reds scattered.
 */
const CUBE: readonly ColorRef[] = (() => {
  const cells: ColorRef[] = [];
  for (let g = 0; g < 6; g++) {
    for (let r = 0; r < 6; r++) {
      for (let b = 0; b < 6; b++) cells.push(PALETTE_SIZE + 36 * r + 6 * g + b);
    }
  }
  return cells;
})();

const GREYS: readonly ColorRef[] = Array.from({ length: INDEXED_SIZE - 232 }, (_, i) => 232 + i);

/** How many in-use colours are drawn; a gradient can have thousands. */
const MAX_USED_SHOWN = 512;

/** The SGR parameters that select a colour, as they would be written. */
function sgrText(color: ColorRef): string {
  if (isIndexedColor(color)) return `38;5;${color}`;
  return `38;2;${hexToRgb(extendedHex(color) ?? "#000000").join(";")}`;
}

interface ColorDialogProps {
  /** What the colour is for, which is the window's title. */
  title: string;
  /** The colour it opens on: a fixed or a direct one. */
  initial: ColorRef;
  onChoose: (color: ColorRef) => void;
  onClose: () => void;
}

export function ColorDialog({
  title,
  initial,
  onChoose,
  onClose,
}: ColorDialogProps): React.ReactElement {
  const { plate, revision } = useEditor();
  const [color, setColorState] = useState(initial);
  const [tab, setTab] = useState<Tab>(isIndexedColor(initial) ? "indexed" : "rgb");
  /** What is typed in the hex field, which is not always a colour yet. */
  const [hexDraft, setHexDraft] = useState((extendedHex(initial) ?? "#000000").slice(1));
  const hexId = useId();

  const hex = extendedHex(color) ?? "#000000";
  const rgb = hexToRgb(hex);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the revision is what says the cells changed
  const used = useMemo(() => usedExtendedColors(plate), [plate, revision]);

  const setColor = (next: ColorRef) => {
    setColorState(next);
    setHexDraft((extendedHex(next) ?? "#000000").slice(1));
  };

  const setChannel = (index: number, value: number) => {
    const next = [...rgb];
    next[index] = Number.isFinite(value) ? value : 0;
    setColor(directColor(next[0]!, next[1]!, next[2]!));
  };

  const swatch = (entry: ColorRef, label: string) => (
    <button
      key={entry}
      type="button"
      className="swatch"
      aria-pressed={entry === color}
      aria-label={label}
      title={label}
      style={{ background: extendedHex(entry) ?? undefined }}
      onClick={() => {
        setColor(entry);
      }}
      onDoubleClick={() => {
        onChoose(entry);
      }}
    />
  );

  return (
    <Modal
      title={title}
      onClose={onClose}
      onSubmit={() => {
        onChoose(color);
      }}
    >
      <div className="color-tabs">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="color-tab-body">
        {tab === "rgb" ? (
          <>
            <div className="row">
              <label className="color-channel" htmlFor={hexId}>
                #
              </label>
              <input
                id={hexId}
                type="text"
                className="grow mono"
                value={hexDraft}
                maxLength={7}
                spellCheck={false}
                // biome-ignore lint/a11y/noAutofocus: the dialog exists to take this value
                autoFocus
                onFocus={(event) => {
                  event.currentTarget.select();
                }}
                onChange={(event) => {
                  setHexDraft(event.target.value);
                  const typed = directFromHex(event.target.value);
                  if (typed !== null) setColorState(typed);
                }}
              />
            </div>
            {CHANNELS.map((name, index) => (
              <div className="row" key={name}>
                <span className="color-channel">{name}</span>
                <input
                  type="range"
                  className="grow"
                  min={0}
                  max={255}
                  aria-label={`${name} slider`}
                  value={rgb[index]}
                  onChange={(event) => {
                    setChannel(index, event.target.valueAsNumber);
                  }}
                />
                <input
                  type="number"
                  className="field-narrow"
                  min={0}
                  max={255}
                  aria-label={name}
                  value={rgb[index]}
                  onChange={(event) => {
                    setChannel(index, event.target.valueAsNumber);
                  }}
                />
              </div>
            ))}
          </>
        ) : null}

        {tab === "indexed" ? (
          <>
            <div className="color-cube">{CUBE.map((entry) => swatch(entry, colorName(entry)))}</div>
            <div className="color-ramp">
              {GREYS.map((entry) => swatch(entry, colorName(entry)))}
            </div>
          </>
        ) : null}

        {tab === "used" ? (
          used.length === 0 ? (
            <p className="muted modal-note">This plate uses no colors outside the palette.</p>
          ) : (
            <div className="color-used">
              {used
                .slice(0, MAX_USED_SHOWN)
                .map(({ color: entry, count }) =>
                  swatch(entry, `${colorName(entry)}, ${count} ${count === 1 ? "cell" : "cells"}`),
                )}
            </div>
          )
        ) : null}
      </div>

      <div className="row color-chosen">
        <span className="color-preview" style={{ background: hex }} />
        <span className="grow">{colorName(color)}</span>
        <span className="mono muted">{sgrText(color)}</span>
      </div>
      <div className="row modal-actions">
        <button type="submit" className="grow">
          OK
        </button>
        <button type="button" className="grow" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
