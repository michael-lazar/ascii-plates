import { useState } from "react";
import type { LayerId } from "@/core/layer";
import { BACKGROUND_LAYER_ID, layerIndex } from "@/core/plate";
import { CLICK_FOCUS_ATTR, isTextEntry } from "@/ui/dom";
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
  PIN_ICON,
  PLUS_ICON,
  UP_ICON,
} from "@/ui/icons";
import { Panel } from "@/ui/panels/Panel";

/**
 * The eye on a row. One click flips the layer; alt-click shows it alone,
 * or brings the others back if it already is alone. The Background's eye
 * is the same control, and hiding the Background is how the art is seen
 * on nothing -- the checker where the paper was.
 */
function EyeButton({
  id,
  what,
  visible,
}: {
  id: LayerId;
  what: string;
  visible: boolean;
}): React.ReactElement {
  const store = useStore();
  const label = visible ? `Hide ${what}` : `Show ${what}`;
  return (
    <button
      type="button"
      className="layer-toggle"
      title={`${label} (Alt-click to show only this layer)`}
      aria-label={label}
      onPointerDown={(event) => {
        // The row selects on pointerdown, which runs before click.
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.altKey) store.soloLayer(id);
        else store.setLayerVisible(id, !visible);
      }}
      // Alt-click from the keyboard. A browser may not raise a click for
      // Enter with Alt held, so it is asked for here.
      onKeyDown={(event) => {
        if (!event.altKey || event.key !== "Enter") return;
        event.preventDefault();
        event.stopPropagation();
        store.soloLayer(id);
      }}
    >
      {visible ? EYE_OPEN_ICON : EYE_SHUT_ICON}
    </button>
  );
}

/** Marks a layer's name, so the focus can find its way back after a rename. */
const LAYER_NAME_ATTR = "data-layer-name";

/** Put the focus back on a layer's name, once the rename field has gone. */
function focusName(id: LayerId): void {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(`[${LAYER_NAME_ATTR}="${id}"]`)?.focus();
  });
}

export function LayerPanel(): React.ReactElement {
  const { plate, selection } = useEditor();
  const store = useStore();
  const [renaming, setRenaming] = useState<string | null>(null);
  const activeIndex = layerIndex(plate, plate.activeLayerId);
  const active = plate.layers[activeIndex];

  return (
    <Panel id="layers" title="Layers">
      {/* Reversed in CSS so the top of the list is the top of the stack. */}
      <div className="layer-list well">
        {/*
         * The Background: the paper under every layer. Its eye hides the
         * paper and nothing else; the frame drawn on it has its own switch
         * in the Document panel. It is first here because the list is
         * reversed, so it draws at the foot, under a divider. An eye and a
         * name and nothing else -- no lock, because there is nothing on it
         * to paint over; no position, because it cannot move; and clicking
         * the row does nothing, because its settings are elsewhere: its
         * colours are Default's, in the Colors panel. The pin stands where the
         * padlock would, and says why.
         */}
        <div className="layer-row layer-row-background">
          <EyeButton id={BACKGROUND_LAYER_ID} what="Background" visible={plate.backgroundVisible} />
          <span
            className="layer-mark"
            title="The background is always the bottom layer and cannot be painted on"
          >
            {PIN_ICON}
          </span>
          <span className="layer-name">Background</span>
        </div>
        <div className="layer-divider" />
        {plate.layers.map((layer) => (
          // biome-ignore lint/a11y/noStaticElementInteractions: the row holds its own buttons, so it cannot be an option; it is focused by a press only so that Delete reaches it
          <div
            key={layer.id}
            className="layer-row"
            data-active={layer.id === plate.activeLayerId}
            // Focusable so that a click on the row takes the keyboard with
            // it, and Delete then means this layer rather than the cells
            // under the canvas cursor.
            tabIndex={-1}
            onPointerDown={(event) => {
              store.selectLayer(layer.id);
              // Not from the rename field, which a press inside would blur.
              if (!isTextEntry(event.target)) event.currentTarget.focus({ preventScroll: true });
            }}
            onKeyDown={(event) => {
              if (event.key !== "Delete" && event.key !== "Backspace") return;
              // The rename field takes its own Backspace.
              if (isTextEntry(event.target)) return;
              event.preventDefault();
              // Not the window's handler too, which would clear cells.
              event.stopPropagation();
              if (plate.layers.length > 1) store.removeLayer(layer.id);
            }}
          >
            <EyeButton id={layer.id} what="layer" visible={layer.visible} />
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
                // Selected, so typing replaces the name, as in the Finder.
                onFocus={(event) => {
                  event.currentTarget.select();
                }}
                onBlur={(event) => {
                  store.renameLayer(layer.id, event.target.value.trim() || layer.name);
                  setRenaming(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                    focusName(layer.id);
                  }
                  if (event.key === "Escape") {
                    setRenaming(null);
                    focusName(layer.id);
                  }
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
                title="Double-click to rename (F2)"
                aria-current={layer.id === plate.activeLayerId}
                // Keeps the focus after a click, so Delete then means this
                // layer and F2 renames it.
                {...{ [CLICK_FOCUS_ATTR]: "", [LAYER_NAME_ATTR]: layer.id }}
                onClick={() => {
                  store.selectLayer(layer.id);
                }}
                onDoubleClick={() => {
                  setRenaming(layer.id);
                }}
                onKeyDown={(event) => {
                  // F2 renames, as in a file list; so does Enter on the
                  // layer already chosen, as in the Finder.
                  const active = layer.id === plate.activeLayerId;
                  if (event.key === "F2" || (event.key === "Enter" && active)) {
                    event.preventDefault();
                    // Not the window's handler, where F2 is a hotkey.
                    event.stopPropagation();
                    setRenaming(layer.id);
                  }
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

      <div className="row layer-actions">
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

      <fieldset>
        <legend>Mask</legend>
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Mask this layer to the selection"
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
            title="Turn the mask into a selection"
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
            title="Swap the masked and unmasked areas"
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
