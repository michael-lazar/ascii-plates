import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { rectSelection } from "@/core/selection";
import { renderUI } from "@/test/utils";
import { LayerPanel } from "@/ui/panels/LayerPanel";

/** The layer rows, top of the stack first, as they are drawn. */
function rowNames(): string[] {
  return screen
    .getAllByTitle("Double-click to rename (F2)")
    .map((button) => button.textContent ?? "");
}

describe("LayerPanel", () => {
  it("lists the one layer a new plate starts with", () => {
    renderUI(<LayerPanel />);
    expect(rowNames()).toHaveLength(1);
  });

  it("adds, duplicates and deletes layers", async () => {
    const { store, user } = renderUI(<LayerPanel />);

    await user.click(screen.getByTitle("Add layer"));
    expect(store.getState().plate.layers).toHaveLength(2);
    expect(rowNames()).toHaveLength(2);

    await user.click(screen.getByTitle("Duplicate layer"));
    expect(store.getState().plate.layers).toHaveLength(3);

    await user.click(screen.getByTitle("Delete layer"));
    expect(store.getState().plate.layers).toHaveLength(2);
  });

  it("deletes the layer whose row was pressed, with Delete or Backspace", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    store.addLayer();
    store.addLayer();
    const [first, second] = store.getState().plate.layers;
    // The window's own Delete clears cells, so it must not hear this one.
    const windowHeard = vi.fn();
    window.addEventListener("keydown", windowHeard);

    const rowOf = (name: string) => screen.getByText(name).closest(".layer-row") as HTMLElement;
    await user.pointer({ keys: "[MouseLeft]", target: rowOf(second!.name) });
    await user.keyboard("{Delete}");
    expect(store.getState().plate.layers.map((layer) => layer.id)).not.toContain(second!.id);

    // Backspace too: on a Mac keyboard it is the key labelled Delete.
    await user.pointer({ keys: "[MouseLeft]", target: rowOf(first!.name) });
    await user.keyboard("{Backspace}");
    expect(store.getState().plate.layers).toHaveLength(1);

    window.removeEventListener("keydown", windowHeard);
    expect(windowHeard).not.toHaveBeenCalled();
  });

  it("keeps the last layer, and leaves Backspace to the rename field", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const only = store.getState().plate.layers[0]!;
    const row = screen.getByText(only.name).closest(".layer-row") as HTMLElement;

    await user.pointer({ keys: "[MouseLeft]", target: row });
    await user.keyboard("{Delete}");
    expect(store.getState().plate.layers).toHaveLength(1);

    store.addLayer();
    await user.dblClick(screen.getAllByTitle("Double-click to rename (F2)")[0]!);
    await user.keyboard("{Backspace}");
    expect(store.getState().plate.layers).toHaveLength(2);
  });

  it("will not delete the last layer", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const remove = screen.getByTitle("Delete layer");

    expect(remove).toBeDisabled();
    await user.click(remove);
    expect(store.getState().plate.layers).toHaveLength(1);
  });

  it("selects a layer by clicking its row", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    await user.click(screen.getByTitle("Add layer"));

    const [first, second] = store.getState().plate.layers;
    expect(store.getState().plate.activeLayerId).toBe(second!.id);

    await user.click(screen.getByText(first!.name));
    expect(store.getState().plate.activeLayerId).toBe(first!.id);
  });

  it("toggles visibility without changing the selection", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    await user.click(screen.getByTitle("Add layer"));
    const activeBefore = store.getState().plate.activeLayerId;

    // The bottom layer's eye, last in the list, while the top layer is active.
    const hide = screen.getAllByLabelText("Hide layer")[1]!;
    await user.click(hide);

    expect(store.getState().plate.layers[0]!.visible).toBe(false);
    // stopPropagation on the toggle must keep the row from selecting.
    expect(store.getState().plate.activeLayerId).toBe(activeBefore);
    expect(screen.getAllByLabelText("Show layer")).toHaveLength(1);
  });

  describe("the Background row", () => {
    it("sits under the art with an eye and a pin, and no lock", () => {
      renderUI(<LayerPanel />);

      const row = screen.getByText("Background").closest(".layer-row") as HTMLElement;
      expect(within(row).getByLabelText("Hide Background")).toBeInTheDocument();
      expect(within(row).getByTitle(/always the bottom layer/)).toBeInTheDocument();
      expect(within(row).queryByLabelText(/lock layer/i)).not.toBeInTheDocument();
      // Not one of the art rows: no rename, no count in the list of layers.
      expect(rowNames()).toHaveLength(1);
      // Last in the list, at the foot under the divider.
      expect(row.parentElement!.lastElementChild).toBe(row);
    });

    it("hides and shows the Background from its eye", async () => {
      const { store, user } = renderUI(<LayerPanel />);

      await user.click(screen.getByLabelText("Hide Background"));
      expect(store.getState().plate.backgroundVisible).toBe(false);

      await user.click(screen.getByLabelText("Show Background"));
      expect(store.getState().plate.backgroundVisible).toBe(true);
    });

    it("does nothing when its row is clicked", async () => {
      const { store, user } = renderUI(<LayerPanel />);
      await user.click(screen.getByTitle("Add layer"));
      const before = store.getState();

      await user.click(screen.getByText("Background"));

      expect(store.getState().plate.activeLayerId).toBe(before.plate.activeLayerId);
      expect(store.getState().plate.backgroundVisible).toBe(true);
    });
  });

  it("shows one layer alone on alt-click, and brings the rest back on another", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    await user.click(screen.getByTitle("Add layer"));
    const [lower, upper] = store.getState().plate.layers;

    // The eyes read top-first, as the list is drawn.
    const upperEye = screen.getAllByLabelText("Hide layer")[0]!;
    await user.keyboard("{Alt>}");
    await user.click(upperEye);
    await user.keyboard("{/Alt}");

    expect(store.getState().plate.layers.map((l) => l.visible)).toEqual([false, true]);
    expect(store.getState().plate.backgroundVisible).toBe(false);
    expect(lower!.id).not.toBe(upper!.id);

    await user.keyboard("{Alt>}");
    await user.click(screen.getAllByLabelText("Hide layer")[0]!);
    await user.keyboard("{/Alt}");

    expect(store.getState().plate.layers.map((l) => l.visible)).toEqual([true, true]);
    expect(store.getState().plate.backgroundVisible).toBe(true);
  });

  it("toggles the lock without changing the selection", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    await user.click(screen.getByTitle("Add layer"));
    const activeBefore = store.getState().plate.activeLayerId;

    // The bottom layer's lock, last in the list.
    await user.click(screen.getAllByLabelText("Lock layer")[1]!);

    expect(store.getState().plate.layers[0]!.locked).toBe(true);
    expect(store.getState().plate.activeLayerId).toBe(activeBefore);
  });

  it("renames a layer on double-click and commits on Enter", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const original = store.getState().plate.layers[0]!.name;

    await user.dblClick(screen.getByText(original));
    const field = screen.getByDisplayValue(original);
    await user.clear(field);
    await user.type(field, "Sky{Enter}");

    expect(store.getState().plate.layers[0]!.name).toBe("Sky");
    expect(screen.getByText("Sky")).toBeInTheDocument();
  });

  describe("from the keyboard", () => {
    it("chooses a layer by pressing its name", async () => {
      const { store, user } = renderUI(<LayerPanel />);
      store.addLayer();
      const [first] = store.getState().plate.layers;

      screen.getByText(first!.name).focus();
      await user.keyboard("{Enter}");

      expect(store.getState().plate.activeLayerId).toBe(first!.id);
    });

    it("renames on F2, and on Enter when the layer is already chosen", async () => {
      const { store, user } = renderUI(<LayerPanel />);
      const only = store.getState().plate.layers[0]!;

      screen.getByText(only.name).focus();
      await user.keyboard("{F2}");
      // The old name is selected, so typing replaces it.
      await user.keyboard("Sky{Enter}");
      expect(store.getState().plate.layers[0]!.name).toBe("Sky");

      screen.getByText("Sky").focus();
      await user.keyboard("{Enter}");
      expect(screen.getByDisplayValue("Sky")).toHaveFocus();
    });

    it("puts the focus back on the name when a rename ends", async () => {
      const { store, user } = renderUI(<LayerPanel />);
      const only = store.getState().plate.layers[0]!;

      screen.getByText(only.name).focus();
      await user.keyboard("{F2}{Escape}");

      await waitFor(() => expect(screen.getByText(only.name)).toHaveFocus());
    });

    it("deletes the layer whose name has the focus", async () => {
      const { store, user } = renderUI(<LayerPanel />);
      store.addLayer();
      const [, second] = store.getState().plate.layers;

      screen.getByText(second!.name).focus();
      await user.keyboard("{Delete}");

      expect(store.getState().plate.layers.map((layer) => layer.id)).not.toContain(second!.id);
    });
  });

  it("keeps the old name when a rename is left blank", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const original = store.getState().plate.layers[0]!.name;

    await user.dblClick(screen.getByText(original));
    const field = screen.getByDisplayValue(original);
    await user.clear(field);
    await user.type(field, "   {Enter}");

    expect(store.getState().plate.layers[0]!.name).toBe(original);
  });

  it("leaves Enter and Escape to an input method that is composing", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const original = store.getState().plate.layers[0]!.name;

    await user.dblClick(screen.getByText(original));
    const field = screen.getByDisplayValue(original);
    await user.type(field, "か");
    fireEvent.keyDown(field, { key: "Enter", isComposing: true, keyCode: 229 });
    fireEvent.keyDown(field, { key: "Escape", isComposing: true, keyCode: 229 });

    expect(field).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(store.getState().plate.layers[0]!.name).toBe(original);
  });

  it("abandons a rename on Escape", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const original = store.getState().plate.layers[0]!.name;

    await user.dblClick(screen.getByText(original));
    await user.type(screen.getByDisplayValue(original), "Scratch{Escape}");

    expect(store.getState().plate.layers[0]!.name).toBe(original);
    expect(screen.getByText(original)).toBeInTheDocument();
  });

  it("moves a layer up and down the stack, disabling the ends", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    await user.click(screen.getByTitle("Add layer"));
    const [bottom, top] = store.getState().plate.layers;

    // The new layer is on top and active, so up is unavailable.
    expect(screen.getByTitle("Move layer up")).toBeDisabled();
    await user.click(screen.getByTitle("Move layer down"));

    expect(store.getState().plate.layers.map((l) => l.id)).toEqual([top!.id, bottom!.id]);
    expect(screen.getByTitle("Move layer down")).toBeDisabled();
    expect(screen.getByTitle("Move layer up")).toBeEnabled();
  });

  it("merges a layer into the one below", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    await user.click(screen.getByTitle("Add layer"));

    await user.click(screen.getByRole("button", { name: "Merge down" }));

    expect(store.getState().plate.layers).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Merge down" })).toBeDisabled();
  });

  it("keeps the mask controls unavailable until there is something to act on", () => {
    renderUI(<LayerPanel />);
    const mask = within(screen.getByRole("group", { name: "Mask" }));

    expect(mask.getByRole("button", { name: "From selection" })).toBeDisabled();
    expect(mask.getByRole("button", { name: "To selection" })).toBeDisabled();
    expect(mask.getByRole("button", { name: "Invert" })).toBeDisabled();
    expect(mask.getByRole("button", { name: "Clear" })).toBeDisabled();
  });

  it("builds a mask from the selection, then inverts and clears it", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 3, height: 2 }, width, height));

    const mask = within(screen.getByRole("group", { name: "Mask" }));
    await user.click(mask.getByRole("button", { name: "From selection" }));
    expect(store.getState().plate.layers[0]!.mask).not.toBeNull();

    // A masked row grows a toggle for turning the stencil off.
    const toggle = screen.getByLabelText("Disable mask");
    await user.click(toggle);
    expect(store.getState().plate.layers[0]!.maskEnabled).toBe(false);
    expect(screen.getByLabelText("Enable mask")).toBeInTheDocument();

    await user.click(mask.getByRole("button", { name: "Invert" }));
    expect(store.getState().plate.layers[0]!.mask).not.toBeNull();

    await user.click(mask.getByRole("button", { name: "Clear" }));
    expect(store.getState().plate.layers[0]!.mask).toBeNull();
    expect(screen.queryByLabelText(/able mask/)).not.toBeInTheDocument();
  });

  it("turns a mask back into a selection", async () => {
    const { store, user } = renderUI(<LayerPanel />);
    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 1, y: 1, width: 4, height: 3 }, width, height));

    const mask = within(screen.getByRole("group", { name: "Mask" }));
    await user.click(mask.getByRole("button", { name: "From selection" }));
    // The mask takes the selection's place.
    expect(store.getState().selection).toBeNull();

    await user.click(mask.getByRole("button", { name: "To selection" }));
    expect(store.getState().selection).not.toBeNull();
  });
});
