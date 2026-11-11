import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT, directColor } from "@/core/colors";
import { getTheme, PALETTE_SLOT_NAMES, THEMES, userThemeId } from "@/core/themes";
import { renderUI } from "@/test/utils";
import { ColorPanel } from "@/ui/panels/ColorPanel";

const RED = PALETTE_SLOT_NAMES.indexOf("Red");
const BLUE = PALETTE_SLOT_NAMES.indexOf("Blue");

/** A swatch by the start of its name, whatever channels it says it holds. */
function swatch(name: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${name}(,|$)`) });
}

describe("ColorPanel", () => {
  it("sets the foreground with the left button and the background with the right", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(swatch("Red"));
    expect(store.getState().brush.fg).toBe(RED);

    fireEvent.contextMenu(swatch("Blue"));
    expect(store.getState().brush.bg).toBe(BLUE);
    // The right button chose a colour; the left one's choice is untouched.
    expect(store.getState().brush.fg).toBe(RED);
  });

  it("takes a shift-click as the right button", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.keyboard("{Shift>}");
    await user.click(swatch("Blue"));
    await user.keyboard("{/Shift}");

    expect(store.getState().brush.bg).toBe(BLUE);
    expect(store.getState().brush.fg).toBe(COLOR_DEFAULT);
  });

  it("offers every palette slot once", () => {
    renderUI(<ColorPanel />);
    for (const name of PALETTE_SLOT_NAMES) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${name}(,|$)`) })).toHaveLength(1);
    }
  });

  it("marks the swatch each channel is on, and says so in its name", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(swatch("Green"));
    expect(swatch("Green")).toHaveClass("is-fg");
    expect(swatch("Green")).toHaveAccessibleName("Green, foreground");

    fireEvent.contextMenu(swatch("Green"));
    expect(swatch("Green")).toHaveClass("is-fg", "is-bg");
    expect(swatch("Green")).toHaveAccessibleName("Green, foreground and background");

    // Picking another slot moves that channel's mark and leaves the other.
    await user.click(swatch("Red"));
    expect(swatch("Green")).not.toHaveClass("is-fg");
    expect(swatch("Green")).toHaveClass("is-bg");
  });

  it("swaps foreground and background", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", 4);

    await user.click(screen.getByRole("button", { name: "Swap" }));

    expect(store.getState().brush).toMatchObject({ fg: 4, bg: 1 });
  });

  it("has no Reset: Default and Transparent are two swatches away", () => {
    renderUI(<ColorPanel />);
    expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();
  });

  it("sets either channel to Default from the one Default swatch", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 2);
    store.setBrushColor("bg", 3);

    await user.click(swatch("Default"));
    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: 3 });

    fireEvent.contextMenu(swatch("Default"));
    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
  });

  it("sets Transparent with the right button, and does nothing with the left", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 2);
    store.setBrushColor("bg", 3);

    // The foreground cannot be transparent, so the left button has no
    // meaning here -- and is not borrowed to mean the background.
    await user.click(swatch("Transparent"));
    expect(store.getState().brush).toMatchObject({ fg: 2, bg: 3 });

    fireEvent.contextMenu(swatch("Transparent"));
    expect(store.getState().brush).toMatchObject({ fg: 2, bg: COLOR_INHERIT });
    expect(swatch("Transparent")).toHaveClass("is-bg");
  });

  it("draws Default as the ground's ink on the ground's paper", () => {
    const { store } = renderUI(<ColorPanel />);
    const theme = getTheme(store.getState().plate.themeId);
    store.setGroundColor("fg", RED);
    store.setGroundColor("bg", BLUE);

    expect(swatch("Default")).toHaveStyle({
      color: theme.palette[RED],
      background: theme.palette[BLUE],
    });
  });

  it("names what each channel holds", () => {
    const { store } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", directColor(240, 120, 60));
    store.setBrushColor("bg", 208);

    expect(screen.getByText("#f0783c")).toBeInTheDocument();
    expect(screen.getByText("256 · 208")).toBeInTheDocument();
  });

  // Which channels a paint writes is on the options bar now, not here:
  // it belongs to the tool rather than to the palette. The tests for it
  // went with it, to ToolOptions.dom.test.tsx.
  it("leaves the channels a paint writes to the tool", () => {
    renderUI(<ColorPanel />);
    expect(screen.queryByRole("group", { name: "Apply" })).toBeNull();
    expect(screen.queryByLabelText("Character")).toBeNull();
  });

  it("no longer holds the canvas colours: they are the ground's, in the Document panel", () => {
    renderUI(<ColorPanel />);

    expect(screen.queryByLabelText("Canvas default foreground")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Canvas default background")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Invert canvas" })).not.toBeInTheDocument();
  });

  it("collapses and reopens from the panel title", async () => {
    const { user } = renderUI(<ColorPanel />);
    const title = screen.getByRole("button", { name: "Colors" });

    expect(title).toHaveAttribute("aria-expanded", "true");
    await user.click(title);
    expect(title).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Swap" })).not.toBeInTheDocument();

    await user.click(title);
    expect(screen.getByRole("button", { name: "Swap" })).toBeInTheDocument();
  });
});

describe("ColorPanel recent colours", () => {
  it("keeps the row, empty, on a plate with no colours outside the palette", () => {
    const { container } = renderUI(<ColorPanel />);
    expect(container.querySelectorAll(".swatch-empty")).toHaveLength(8);
    expect(screen.getByRole("button", { name: "Other color" })).toBeInTheDocument();
  });

  it("fills from the left with the colours lately picked", () => {
    const { store, container } = renderUI(<ColorPanel />);
    store.noteColorUsed(208);
    store.noteColorUsed(directColor(240, 120, 60));

    expect(container.querySelectorAll(".swatch-empty")).toHaveLength(6);
    expect(swatch("#f0783c")).toHaveStyle({ background: "#f0783c" });
    expect(swatch("256 · 208")).toHaveStyle({ background: "#ff8700" });
  });

  it("sets either channel from a recent colour, without reordering the row", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.noteColorUsed(208);
    store.noteColorUsed(209);

    await user.click(swatch("256 · 208"));
    fireEvent.contextMenu(swatch("256 · 209"));

    expect(store.getState().brush).toMatchObject({ fg: 208, bg: 209 });
    expect(store.getState().plate.recentColors).toEqual([209, 208]);
  });
});

describe("ColorPanel colour window", () => {
  it("opens for the foreground from the plus, and sets a typed colour", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(screen.getByRole("button", { name: "Other color" }));
    const dialog = screen.getByRole("dialog", { name: "Foreground Color" });
    const hex = within(dialog).getByRole("textbox");
    await user.clear(hex);
    await user.type(hex, "f0783c");
    await user.click(within(dialog).getByRole("button", { name: "OK" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().brush.fg).toBe(directColor(240, 120, 60));
    // A colour chosen here is one to get back to.
    expect(store.getState().plate.recentColors).toEqual([directColor(240, 120, 60)]);
  });

  it("opens for the background from a right-click on the plus", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    fireEvent.contextMenu(screen.getByRole("button", { name: "Other color" }));
    const dialog = screen.getByRole("dialog", { name: "Background Color" });
    await user.click(within(dialog).getByRole("button", { name: "256" }));
    await user.click(within(dialog).getByRole("button", { name: "256 · 208" }));
    await user.click(within(dialog).getByRole("button", { name: "OK" }));

    expect(store.getState().brush.bg).toBe(208);
    expect(store.getState().brush.fg).toBe(COLOR_DEFAULT);
  });

  it("opens from each chip for that chip's channel", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(screen.getByRole("button", { name: "Background color" }));
    expect(screen.getByRole("dialog", { name: "Background Color" })).toBeInTheDocument();
  });

  it("changes nothing when cancelled", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(screen.getByRole("button", { name: "Other color" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "256" }));
    await user.click(within(dialog).getByRole("button", { name: "256 · 208" }));
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(store.getState().brush.fg).toBe(COLOR_DEFAULT);
    expect(store.getState().plate.recentColors).toEqual([]);
  });

  it("lists the colours the plate uses, most used first", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 208);
    store.setBrushColor("bg", directColor(1, 2, 3));
    store.setCursor(0, 0);
    store.typeText("ab");
    store.setBrushColor("bg", COLOR_INHERIT);
    store.typeText("c");

    await user.click(screen.getByRole("button", { name: "Other color" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "In use" }));

    const used = dialog.querySelectorAll(".color-used .swatch");
    expect([...used].map((el) => el.getAttribute("aria-label"))).toEqual([
      "256 · 208, 3 cells",
      "#010203, 2 cells",
    ]);
  });

  it("says so when the plate uses no colour outside the palette", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(screen.getByRole("button", { name: "Other color" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "In use" }));

    expect(screen.getByText(/no colors outside the palette/)).toBeInTheDocument();
  });

  it("edits a palette slot on a double-click", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.dblClick(swatch("Red"));
    const dialog = screen.getByRole("dialog", { name: "Slot 1: Red" });
    const hex = within(dialog).getByRole("textbox");
    await user.clear(hex);
    await user.type(hex, "#c2452d");
    await user.click(within(dialog).getByRole("button", { name: "OK" }));

    expect(store.getState().plate.palette[RED]).toBe("#c2452d");
    expect(swatch("Red")).toHaveStyle({ background: "#c2452d" });
    // The slot was edited, not the brush sent somewhere new.
    expect(store.getState().plate.recentColors).toEqual([]);
  });
});

describe("ColorPanel theme", () => {
  const theme = () => screen.getByRole("combobox", { name: "Theme" });
  const button = (name: string) => screen.getByRole("button", { name });

  it("changes the plate theme, and the ground to the theme's pair", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setGroundColor("fg", 5);

    await user.selectOptions(theme(), "vga");

    const { plate } = store.getState();
    expect(plate.themeId).toBe("vga");
    expect(plate.palette).toEqual(getTheme("vga").palette);
    expect(plate.ground).toMatchObject(getTheme("vga").ground);
  });

  it("has nothing to save, revert or delete on an untouched built-in theme", () => {
    renderUI(<ColorPanel />);
    expect(theme()).toHaveDisplayValue(THEMES[0]!.name);
    expect(button("Save…")).toBeDisabled();
    expect(button("Revert")).toBeDisabled();
    expect(button("Delete")).toBeDisabled();
  });

  it("says a theme is modified once a slot is edited, and reverts it", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");

    expect(theme()).toHaveDisplayValue(`${THEMES[0]!.name} (modified)`);
    expect(button("Save…")).toBeEnabled();
    expect(button("Delete")).toBeDisabled();

    await user.click(button("Revert"));

    expect(store.getState().plate.palette).toEqual(THEMES[0]!.palette);
    expect(theme()).toHaveDisplayValue(THEMES[0]!.name);
  });

  it("saves the palette as a named theme and lists it", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");

    await user.click(button("Save…"));
    const dialog = screen.getByRole("dialog", { name: "Save Theme" });
    await user.type(within(dialog).getByRole("textbox"), "Dusk");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().prefs.themes.map((entry) => entry.name)).toEqual(["Dusk"]);
    expect(theme()).toHaveDisplayValue("Dusk");
    expect(button("Save…")).toBeDisabled();
    expect(button("Delete")).toBeEnabled();
  });

  it("keeps the dialog up when the name is a built-in theme's", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");

    await user.click(button("Save…"));
    const dialog = screen.getByRole("dialog", { name: "Save Theme" });
    await user.type(within(dialog).getByRole("textbox"), "VGA");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(screen.getByRole("dialog", { name: "Save Theme" })).toBeInTheDocument();
    expect(store.getState().prefs.themes).toEqual([]);
  });

  it("deletes a saved theme after asking, and leaves the plate its colours", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");
    store.saveTheme("Dusk");

    await user.click(button("Delete"));
    const dialog = screen.getByRole("dialog", { name: "Delete Theme" });
    expect(dialog).toHaveTextContent("Dusk");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(store.getState().prefs.themes).toEqual([]);
    expect(store.getState().plate.palette[RED]).toBe("#c2452d");
    expect(theme()).toHaveDisplayValue("Dusk (not saved)");
    // It can be saved again from the plate that still has it.
    expect(button("Save…")).toBeEnabled();
    expect(button("Delete")).toBeDisabled();
  });

  it("offers a saved theme to another plate", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");
    store.saveTheme("Dusk");
    store.setTheme("vga");

    await user.selectOptions(theme(), userThemeId("Dusk"));

    expect(store.getState().plate.palette[RED]).toBe("#c2452d");
  });
});
