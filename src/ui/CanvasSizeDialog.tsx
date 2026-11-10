/**
 * Canvas Size, from the Plate menu.
 *
 * The same two numbers the Document panel shows, in a sheet of their own,
 * so the size can be changed without the panel being open or in view. The
 * fields hold a draft until Resize is pressed, which is the one way a
 * dialog should behave: nothing happens to the plate until you say so.
 */

import { useEffect, useId, useState } from "react";
import { MAX_DIMENSION, MIN_DIMENSION } from "@/core/plate";
import { useEditor, useStore } from "@/ui/hooks";
import { CLOSE_ICON } from "@/ui/icons";

function clampDraft(value: string, fallback: number): number {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIN_DIMENSION, Math.min(MAX_DIMENSION, n));
}

export function CanvasSizeDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  const { plate } = useEditor();
  const store = useStore();
  const [width, setWidth] = useState(String(plate.width));
  const [height, setHeight] = useState(String(plate.height));
  const widthId = useId();
  const heightId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    // Capture, so the canvas does not also act on the key.
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    store.resize(clampDraft(width, plate.width), clampDraft(height, plate.height));
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="modal modal-narrow panel"
        role="dialog"
        aria-modal="true"
        aria-label="Canvas size"
        // The fields say their range, but a number past it is clamped on
        // the way in rather than refused with a tooltip.
        noValidate
        onSubmit={submit}
      >
        <div className="panel-title">
          <span>Canvas Size</span>
          <button type="button" className="layer-toggle" aria-label="Close" onClick={onClose}>
            {CLOSE_ICON}
          </button>
        </div>
        <div className="panel-body">
          <div className="row">
            <label className="row-label" htmlFor={widthId}>
              Width
            </label>
            <input
              id={widthId}
              type="number"
              className="grow"
              min={MIN_DIMENSION}
              max={MAX_DIMENSION}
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
              className="grow"
              min={MIN_DIMENSION}
              max={MAX_DIMENSION}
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
          {/*
           * Said here because it is the one thing about resizing that is
           * not obvious from two numbers: which edge moves.
           */}
          <p className="muted modal-note">
            The art stays anchored at the top-left. To add room on the left or the top, use the Crop
            tool and drag the frame outwards.
          </p>
          <div className="row modal-actions">
            <button type="submit" className="grow">
              Resize
            </button>
            <button type="button" className="grow" onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
