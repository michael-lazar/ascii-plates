/**
 * Canvas Size, from the Document menu and the size in the status bar.
 *
 * The same two numbers the Document panel shows, in a sheet of their own,
 * so the size can be changed without the panel being open or in view. The
 * fields hold a draft until Resize is pressed, which is the one way a
 * dialog should behave: nothing happens to the plate until you say so.
 */

import { useId, useState } from "react";
import { clampDimension, MAX_WIDTH, MIN_DIMENSION, maxHeightFor } from "@/core/plate";
import { useEditor, useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";

/*
 * Read as the number field reads it, so "1e3" is a thousand and not the
 * one parseInt stops at, then made whole. An empty or unreadable field
 * keeps the size it had.
 */
function clampDraft(value: string, fallback: number, max: number): number {
  const n = Number(value);
  if (value.trim() === "" || !Number.isFinite(n)) return fallback;
  return clampDimension(n, max);
}

export function CanvasSizeDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  const { plate } = useEditor();
  const store = useStore();
  const [width, setWidth] = useState(String(plate.width));
  const [height, setHeight] = useState(String(plate.height));
  const widthId = useId();
  const heightId = useId();

  // The rows give way to the columns when the two together are more
  // cells than a canvas can hold.
  const columns = clampDraft(width, plate.width, MAX_WIDTH);
  const submit = () => {
    store.resize(columns, clampDraft(height, plate.height, maxHeightFor(columns)));
    onClose();
  };

  return (
    // The fields say their range, but a number past it is clamped on the
    // way in rather than refused with a tooltip.
    <Modal
      title="Canvas Size"
      label="Canvas size"
      className="modal-compact canvas-size"
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="row">
        <label className="row-label" htmlFor={widthId}>
          Width
        </label>
        <input
          id={widthId}
          type="number"
          className="canvas-size-field"
          min={MIN_DIMENSION}
          max={MAX_WIDTH}
          value={width}
          // biome-ignore lint/a11y/noAutofocus: the dialog exists to take this number
          autoFocus
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setWidth(event.target.value);
          }}
        />
        <span className="muted">columns</span>
      </div>
      <div className="row">
        <label className="row-label" htmlFor={heightId}>
          Height
        </label>
        <input
          id={heightId}
          type="number"
          className="canvas-size-field"
          min={MIN_DIMENSION}
          max={maxHeightFor(columns)}
          value={height}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setHeight(event.target.value);
          }}
        />
        <span className="muted">rows</span>
      </div>
      <div className="row modal-actions modal-actions-end">
        <button type="submit">Resize</button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
