import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { rectSelection } from "@/core/selection";
import { drawAnywhere, renderUI } from "@/test/utils";
import { type MenuActions, MenuBar } from "@/ui/MenuBar";

function stubActions(): MenuActions {
  return {
    newDocument: vi.fn(),
    open: vi.fn(),
    save: vi.fn(),
    saveAs: vi.fn(),
    exportText: vi.fn(),
    exportPng: vi.fn(),
    copy: vi.fn(),
    cut: vi.fn(),
    paste: vi.fn(),
    applyCrop: vi.fn(),
    showCanvasSize: vi.fn(),
    showShortcuts: vi.fn(),
  };
}

function setup() {
  const actions = stubActions();
  const result = renderUI(<MenuBar actions={actions} />);
  drawAnywhere();
  return { actions, ...result };
}

const MENUS = ["File", "Edit", "Plate", "Layer", "View", "Help"];

/**
 * A menu item by its label alone.
 * The accessible name also carries the shortcut, so "Save" would otherwise
 * be ambiguous with "Save As…" and would not match on its own.
 */
function item(label: string): HTMLElement {
  const found = screen
    .getAllByRole("menuitem")
    .find((element) => element.querySelector("span")?.textContent === label);
  if (!found) throw new Error(`no menu item labelled ${label}`);
  return found;
}

describe("MenuBar", () => {
  it("shows every top-level menu", () => {
    setup();
    for (const name of MENUS) {
      expect(screen.getByRole("button", { name, expanded: false })).toBeInTheDocument();
    }
  });

  it("opens a menu and closes it again on a second click", async () => {
    const { user } = setup();
    const file = screen.getByRole("button", { name: "File" });

    await user.click(file);
    expect(file).toHaveAttribute("aria-expanded", "true");
    expect(item("New")).toBeInTheDocument();

    await user.click(file);
    expect(file).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("only ever has one menu open", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(screen.getAllByRole("menu")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "File" })).toHaveAttribute("aria-expanded", "false");
  });

  it("moves between menus on hover once one is open", async () => {
    const { user } = setup();

    // Hovering with nothing open must not open anything.
    await user.hover(screen.getByRole("button", { name: "Edit" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.hover(screen.getByRole("button", { name: "View" }));
    expect(screen.getByRole("button", { name: "View" })).toHaveAttribute("aria-expanded", "true");
  });

  it("closes on Escape", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "File" }));

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes when a click lands outside the bar", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "File" }));

    await user.click(document.body);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("runs the file actions and closes the menu", async () => {
    const { user, actions } = setup();

    for (const [label, action] of [
      ["New", actions.newDocument],
      ["Open…", actions.open],
      ["Save", actions.save],
      ["Save As…", actions.saveAs],
    ] as const) {
      await user.click(screen.getByRole("button", { name: "File" }));
      await user.click(item(label));
      expect(action).toHaveBeenCalled();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    }
  });

  it("passes the format through to the text exports", async () => {
    const { user, actions } = setup();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(item("Export Text…"));
    expect(actions.exportText).toHaveBeenCalledWith("txt");

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(item("Export ANSI…"));
    expect(actions.exportText).toHaveBeenCalledWith("ans");
  });

  it("passes the scale through to the PNG exports", async () => {
    const { user, actions } = setup();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(item("Export PNG 2×…"));

    expect(actions.exportPng).toHaveBeenCalledWith(2);
  });

  it("disables undo and redo until there is history", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(item("Undo")).toBeDisabled();
    expect(item("Redo")).toBeDisabled();

    await user.keyboard("{Escape}");
    store.setCursor(0, 0);
    store.typeText("A");

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(item("Undo")).toBeEnabled();
  });

  it("undoes and redoes an edit", async () => {
    const { user, store } = setup();
    store.setCursor(0, 0);
    store.typeText("A");

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(item("Undo"));
    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("");

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(item("Redo"));
    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("A");
  });

  it("marks the active paste mode and switches it", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    // The bullet stands in for a radio control.
    expect(item("  Paste transparent (skip blanks)")).toHaveTextContent("•");

    await user.click(item("  Paste over (blanks included)"));
    expect(store.getState().prefs.pasteMode).toBe("over");

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(item("  Paste over (blanks included)")).toHaveTextContent("•");
  });

  it("enables Deselect only while there is a selection", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(item("Deselect")).toBeDisabled();
    await user.keyboard("{Escape}");

    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 3, height: 3 }, width, height));

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(item("Deselect"));
    expect(store.getState().selection).toBeNull();
  });

  it("selects the whole plate", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(item("Select All"));

    expect(store.getState().selection).not.toBeNull();
  });

  it("enables Apply Crop only while the crop frame says something", async () => {
    const { user, actions, store } = setup();

    await user.click(screen.getByRole("button", { name: "Plate" }));
    expect(item("Apply Crop")).toBeDisabled();
    await user.keyboard("{Escape}");

    store.setTool("crop");
    // A fresh frame is the whole canvas, which is nothing to cut to.
    await user.click(screen.getByRole("button", { name: "Plate" }));
    expect(item("Apply Crop")).toBeDisabled();
    await user.keyboard("{Escape}");

    store.set({ crop: { x: 0, y: 0, width: 4, height: 4 } });

    await user.click(screen.getByRole("button", { name: "Plate" }));
    await user.click(item("Apply Crop"));
    expect(actions.applyCrop).toHaveBeenCalled();
  });

  it("opens the canvas size dialog from the Plate menu", async () => {
    const { user, actions } = setup();

    await user.click(screen.getByRole("button", { name: "Plate" }));
    await user.click(item("Canvas Size…"));

    expect(actions.showCanvasSize).toHaveBeenCalledOnce();
  });

  it("no longer toggles the border or inverts the canvas from the Plate menu", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Plate" }));

    // Hiding is the ground's eye in the Layers panel, and the ground's
    // colours are two swatches in the Document panel.
    expect(screen.queryByRole("menuitem", { name: "Toggle Border" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Invert Canvas Colors" }),
    ).not.toBeInTheDocument();
  });

  it("manages layers from the Layer menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(item("New Layer"));
    expect(store.getState().plate.layers).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(item("Duplicate Layer"));
    expect(store.getState().plate.layers).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(item("Delete Layer"));
    expect(store.getState().plate.layers).toHaveLength(2);
  });

  it("will not delete the only layer", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Layer" }));

    expect(item("Delete Layer")).toBeDisabled();
  });

  it("zooms from the View menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(item("Zoom In"));
    expect(store.getState().viewport.zoom).toBeCloseTo(1.25);

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(item("Actual Size"));
    expect(store.getState().viewport.zoom).toBe(1);
  });

  it("asks the canvas to fit the plate", async () => {
    const { user, store } = setup();
    const before = store.getState().viewRequest.id;

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(item("Fit to Window"));

    expect(store.getState().viewRequest.id).toBe(before + 1);
  });

  it("names the grid and guide items for what the click will do", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(item("Show Grid"));
    expect(store.getState().prefs.showGrid).toBe(true);

    await user.click(screen.getByRole("button", { name: "View" }));
    expect(item("Hide Grid")).toBeInTheDocument();
    // The border outline starts on, so this one reads the other way round.
    expect(item("Hide Border Outline")).toBeInTheDocument();
  });

  it("opens the shortcuts sheet from Help", async () => {
    const { user, actions } = setup();

    await user.click(screen.getByRole("button", { name: "Help" }));
    await user.click(item("Keyboard Shortcuts"));

    expect(actions.showShortcuts).toHaveBeenCalled();
  });

  it("switches menus when one is clicked while another is open", async () => {
    // Hovering onto the new title opens it, and the click that carried the
    // pointer there used to toggle it straight back shut.
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(screen.getByRole("button", { name: "Edit" })).toHaveAttribute("aria-expanded", "true");
    expect(item("Select All")).toBeInTheDocument();
  });

  it("still closes an open menu when its own title is clicked again", async () => {
    const { user } = setup();
    const edit = screen.getByRole("button", { name: "Edit" });

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(edit);
    await user.click(edit);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
