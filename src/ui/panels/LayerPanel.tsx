import { useState } from "react";
import { layerIndex } from "@/core/plate";
import { useEditor, useStore } from "@/ui/hooks";
import {
  DOWN_ICON,
  DUPLICATE_ICON,
  EYE_OPEN_ICON,
  EYE_SHUT_ICON,
  LOCK_OPEN_ICON,
  LOCK_SHUT_ICON,
  MASK_OFF_ICON,
  MASK_ON_ICON,
  MINUS_ICON,
  PLUS_ICON,
  UP_ICON,
} from "@/ui/icons";
import { Panel } from "@/ui/panels/Panel";

export function LayerPanel(): React.ReactElement {
  const { plate, selection } = useEditor();
  const store = useStore();
  const [renaming, setRenaming] = useState<string | null>(null);
  const activeIndex = layerIndex(plate, plate.activeLayerId);
  const active = plate.layers[activeIndex];

  return (
    <Panel id="layers" title="Layers">
      {/* Reversed in CSS so the top of the list is the top of the stack. */}
      <div className="layer-list">
        {plate.layers.map((layer) => (
          <div
            key={layer.id}
            className="layer-row"
            data-active={layer.id === plate.activeLayerId}
            onPointerDown={() => {
              store.selectLayer(layer.id);
            }}
          >
            <button
              type="button"
              className="layer-toggle"
              title={layer.visible ? "Hide layer" : "Show layer"}
              aria-label={layer.visible ? "Hide layer" : "Show layer"}
              onPointerDown={(event) => {
                // The row selects on pointerdown, which runs before click.
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.stopPropagation();
                store.setLayerVisible(layer.id, !layer.visible);
              }}
            >
              {layer.visible ? EYE_OPEN_ICON : EYE_SHUT_ICON}
            </button>
            <button
              type="button"
              className="layer-toggle"
              title={layer.locked ? "Unlock layer" : "Lock layer"}
              aria-label={layer.locked ? "Unlock layer" : "Lock layer"}
              onPointerDown={(event) => {
                // The row selects on pointerdown, which runs before click.
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.stopPropagation();
                store.setLayerLocked(layer.id, !layer.locked);
              }}
            >
              {layer.locked ? LOCK_SHUT_ICON : LOCK_OPEN_ICON}
            </button>

            {renaming === layer.id ? (
              <input
                type="text"
                className="grow"
                // biome-ignore lint/a11y/noAutofocus: the field opens on demand, for one edit
                autoFocus
                defaultValue={layer.name}
                onBlur={(event) => {
                  store.renameLayer(layer.id, event.target.value.trim() || layer.name);
                  setRenaming(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                  if (event.key === "Escape") setRenaming(null);
                }}
              />
            ) : (
              <button
                type="button"
                className="layer-name"
                style={{
                  background: "none",
                  border: "none",
                  boxShadow: "none",
                  color: "inherit",
                  textAlign: "left",
                }}
                title="Double-click to rename"
                onDoubleClick={() => {
                  setRenaming(layer.id);
                }}
              >
                {layer.name}
              </button>
            )}
            {layer.mask ? (
              <button
                type="button"
                className="layer-toggle"
                title={layer.maskEnabled ? "Mask is on" : "Mask is off"}
                aria-label={layer.maskEnabled ? "Disable mask" : "Enable mask"}
                onPointerDown={(event) => {
                  // The row selects on pointerdown, which runs before click.
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  store.setLayerMaskEnabled(layer.id, !layer.maskEnabled);
                }}
              >
                {layer.maskEnabled ? MASK_ON_ICON : MASK_OFF_ICON}
              </button>
            ) : null}
          </div>
        ))}
      </div>

      <div className="row" style={{ marginTop: 3 }}>
        <button
          type="button"
          className="icon-button"
          title="Add layer"
          aria-label="Add layer"
          onClick={() => {
            store.addLayer();
          }}
        >
          {PLUS_ICON}
        </button>
        <button
          type="button"
          className="icon-button"
          title="Duplicate layer"
          aria-label="Duplicate layer"
          onClick={() => {
            store.duplicateLayer(plate.activeLayerId);
          }}
        >
          {DUPLICATE_ICON}
        </button>
        <button
          type="button"
          className="icon-button"
          title="Delete layer"
          aria-label="Delete layer"
          disabled={plate.layers.length <= 1}
          onClick={() => {
            store.removeLayer(plate.activeLayerId);
          }}
        >
          {MINUS_ICON}
        </button>
        <button
          type="button"
          className="icon-button"
          title="Move layer up"
          aria-label="Move layer up"
          disabled={activeIndex >= plate.layers.length - 1}
          onClick={() => {
            store.moveLayer(plate.activeLayerId, activeIndex + 1);
          }}
        >
          {UP_ICON}
        </button>
        <button
          type="button"
          className="icon-button"
          title="Move layer down"
          aria-label="Move layer down"
          disabled={activeIndex <= 0}
          onClick={() => {
            store.moveLayer(plate.activeLayerId, activeIndex - 1);
          }}
        >
          {DOWN_ICON}
        </button>
        <button
          type="button"
          className="grow"
          title="Merge this layer into the one below"
          disabled={activeIndex <= 0}
          onClick={() => {
            store.mergeLayerDown(plate.activeLayerId);
          }}
        >
          Merge down
        </button>
      </div>

      <fieldset style={{ marginTop: 4 }}>
        <legend>Mask</legend>
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Stencil this layer to the selection"
            disabled={!selection}
            onClick={() => {
              store.maskFromSelection(plate.activeLayerId);
            }}
          >
            From selection
          </button>
          <button
            type="button"
            className="grow"
            title="Select the cells the mask lets through"
            disabled={!active?.mask}
            onClick={() => {
              store.selectLayerMask(plate.activeLayerId);
            }}
          >
            To selection
          </button>
        </div>
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Swap which cells the mask lets through"
            disabled={!active?.mask}
            onClick={() => {
              store.invertLayerMask(plate.activeLayerId);
            }}
          >
            Invert
          </button>
          <button
            type="button"
            className="grow"
            title="Remove the mask"
            disabled={!active?.mask}
            onClick={() => {
              store.clearLayerMask(plate.activeLayerId);
            }}
          >
            Clear
          </button>
        </div>
      </fieldset>
    </Panel>
  );
}
