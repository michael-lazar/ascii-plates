import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT, directColor, extendedHex } from "@/core/colors";
import { MAX_SWATCHES } from "@/core/plate";
import { getTheme, PALETTE_SLOT_NAMES, THEMES, userThemeId } from "@/core/themes";
import { renderUI } from "@/test/utils";
import { ColorPanel } from "@/ui/panels/ColorPanel";

const RED = PALETTE_SLOT_NAMES.indexOf("Red");
const BLUE = PALETTE_SLOT_NAMES.indexOf("Blue");

const button = (name: string | RegExp) => screen.getByRole("button", { name });

/** A swatch in the Swatches grid, by the start of its name. */
function swatch(name: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${name}(,|$)`) });
}

/** The colour window, open. */
const colorWindow = () => screen.getByRole("dialog", { name: "Color" });

/** An entry of the palette grid, by its name: a slot, Default or Transparent. */
const entry = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}(,|$)`) });

describe("ColorPanel", () => {
  it("sets the foreground with the left button and the background with the right", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(entry("Red"));
    await user.pointer({ keys: "[MouseRight]", target: entry("Blue") });

    expect(store.getState().brush).toMatchObject({ fg: RED, bg: BLUE });
    expect(entry("Red")).toHaveAccessibleName("Red, foreground");
    expect(entry("Blue")).toHaveAccessibleName("Blue, background");
    expect(entry("Red")).toHaveClass("is-fg");
    expect(entry("Blue")).toHaveClass("is-bg");
  });

  it("takes a shift-click, and Shift+Enter, as the right button", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.keyboard("{Shift>}");
    await user.click(entry("Green"));
    await user.keyboard("{/Shift}");
    expect(store.getState().brush.bg).toBe(PALETTE_SLOT_NAMES.indexOf("Green"));

    entry("Red").focus();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(store.getState().brush.bg).toBe(RED);
    await user.keyboard("{Enter}");
    expect(store.getState().brush.fg).toBe(RED);
  });

  it("offers every palette slot once, then Default and Transparent", () => {
    renderUI(<ColorPanel />);
    for (const name of PALETTE_SLOT_NAMES) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${name}(,|$)`) })).toHaveLength(1);
    }
    expect(entry("Default")).toHaveAttribute("title", "Default foreground and background");
    expect(entry("Transparent")).toHaveAttribute("title", "Transparent background (right-click)");
  });

  it("sets either channel to Default", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 2);
    store.setBrushColor("bg", 3);

    await user.click(entry("Default"));
    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: 3 });

    await user.pointer({ keys: "[MouseRight]", target: entry("Default") });
    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(entry("Default")).toHaveAccessibleName("Default, foreground and background");
  });

  it("draws Default as an A in the default foreground on the default background", () => {
    const { store } = renderUI(<ColorPanel />);
    const { defaultColors } = store.getState().plate;

    expect(entry("Default")).toHaveTextContent("A");
    expect(entry("Default")).toHaveStyle({
      color: extendedHex(defaultColors.fg)!,
      background: extendedHex(defaultColors.bg)!,
    });
  });

  it("takes Transparent for the background only, and says so for the foreground", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", 3);

    await user.click(entry("Transparent"));
    expect(store.getState().brush).toMatchObject({ fg: 1, bg: 3 });
    expect(store.getState().message).toBe("Only the background can be transparent");

    await user.pointer({ keys: "[MouseRight]", target: entry("Transparent") });
    expect(store.getState().brush.bg).toBe(COLOR_INHERIT);
  });

  it("changes nothing about the theme on a double-click", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    const before = store.getState().plate;

    await user.dblClick(entry("Blue"));
    await user.dblClick(entry("Default"));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().plate.palette).toBe(before.palette);
    expect(store.getState().plate.defaultColors).toBe(before.defaultColors);
  });

  it("names a palette colour by name, a 256 colour by its ANSI number, and a true colour by hex", () => {
    const { store } = renderUI(<ColorPanel />);
    const readout = () => document.querySelector(".color-readout")!;

    store.setBrushColor("fg", RED);
    store.setBrushColor("bg", COLOR_INHERIT);
    expect(readout()).toHaveTextContent("Fg:Red");
    expect(readout()).toHaveTextContent("Bg:Transparent");

    store.setBrushColor("fg", directColor(240, 120, 60));
    store.setBrushColor("bg", 208);
    expect(within(readout() as HTMLElement).getByText("#f0783c")).toBeInTheDocument();
    expect(within(readout() as HTMLElement).getByText("ANSI 208")).toBeInTheDocument();
  });

  it("swaps foreground and background", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", 4);

    await user.click(button("Swap"));

    expect(store.getState().brush).toMatchObject({ fg: 4, bg: 1 });
  });

  it("cannot swap while the background is Transparent", () => {
    const { store } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", COLOR_INHERIT);

    expect(button("Swap")).toBeDisabled();
  });

  it("resets to Default on Transparent, and has nothing to reset after", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", 4);

    await user.click(button("Reset"));

    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    expect(button("Reset")).toBeDisabled();
  });

  it("leaves the channels a paint writes to the tool", () => {
    renderUI(<ColorPanel />);
    expect(screen.queryByRole("group", { name: "Apply" })).toBeNull();
    expect(screen.queryByLabelText("Character")).toBeNull();
  });

  it("collapses and reopens from the panel title", async () => {
    const { user } = renderUI(<ColorPanel />);
    const title = button("Colors");

    expect(title).toHaveAttribute("aria-expanded", "true");
    await user.click(title);
    expect(title).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Swap" })).not.toBeInTheDocument();

    await user.click(title);
    expect(button("Swap")).toBeInTheDocument();
  });
});

describe("ColorPanel swatches", () => {
  it("shows a row of wells with the plus in the first, on a plate with none", () => {
    const { container } = renderUI(<ColorPanel />);
    expect(container.querySelectorAll(".swatch-empty")).toHaveLength(7);
    expect(button("Add a color")).toBeInTheDocument();
    expect(screen.getByText(`0 of ${MAX_SWATCHES}`)).toBeInTheDocument();
  });

  it("fills in the order colours were kept, with the plus after them", () => {
    const { store, container } = renderUI(<ColorPanel />);
    store.addSwatch(208);
    store.addSwatch(directColor(240, 120, 60));

    const wells = [...container.querySelectorAll(".swatch-heading + .swatch-well > *")];
    expect(wells.map((el) => el.getAttribute("aria-label"))).toEqual([
      "ANSI 208",
      "#f0783c",
      "Add a color",
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(swatch("#f0783c")).toHaveStyle({ background: "#f0783c" });
  });

  it("opens another row when one fills, and drops the plus when all are used", () => {
    const { store, container } = renderUI(<ColorPanel />);
    const wells = () => container.querySelectorAll(".swatch-heading + .swatch-well > *");

    for (let i = 0; i < 8; i++) store.addSwatch(100 + i);
    expect(wells()).toHaveLength(16);

    for (let i = 8; i < MAX_SWATCHES; i++) store.addSwatch(100 + i);
    expect(wells()).toHaveLength(MAX_SWATCHES);
    expect(screen.queryByRole("button", { name: "Add a color" })).toBeNull();
  });

  it("sets the foreground with the left button and the background with the right", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.addSwatch(208);
    store.addSwatch(209);

    await user.click(swatch("ANSI 208"));
    fireEvent.contextMenu(swatch("ANSI 209"));

    expect(store.getState().brush).toMatchObject({ fg: 208, bg: 209 });
    expect(swatch("ANSI 208")).toHaveClass("is-fg");
    expect(swatch("ANSI 209")).toHaveAccessibleName("ANSI 209, background");
    // Using a swatch does not reorder them.
    expect(store.getState().plate.swatches).toEqual([208, 209]);
  });

  it("takes a shift-click as the right button", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.addSwatch(208);

    await user.keyboard("{Shift>}");
    await user.click(swatch("ANSI 208"));
    await user.keyboard("{/Shift}");

    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: 208 });
  });

  it("deletes the focused swatch with the Delete key", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.addSwatch(208);
    store.addSwatch(209);

    swatch("ANSI 208").focus();
    await user.keyboard("{Delete}");

    expect(store.getState().plate.swatches).toEqual([209]);
  });
});

describe("ColorPanel from the keyboard", () => {
  /** The controls Tab stops on, in order. */
  const stops = () =>
    [...document.querySelectorAll<HTMLElement>("button, select, input")].filter(
      (element) => element.tabIndex >= 0 && !(element as HTMLButtonElement).disabled,
    );

  it("makes the palette and the Swatches one tab stop each, on the foreground's colour", () => {
    const { store } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", RED);
    store.setBrushColor("bg", COLOR_INHERIT);
    store.addSwatch(208);
    store.addSwatch(209);

    const names = stops().map(
      (element) => element.getAttribute("aria-label") ?? element.textContent,
    );
    const inGrid = names.filter(
      (name) =>
        name !== null &&
        [...PALETTE_SLOT_NAMES, "Default", "Transparent"].some(
          (entry) => name === entry || name.startsWith(`${entry},`),
        ),
    );
    expect(inGrid).toEqual(["Red, foreground"]);
    expect(names.filter((name) => name?.startsWith("ANSI "))).toHaveLength(1);
  });

  it("moves through the grid with the arrows, home and end, and keeps them from the window", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", RED);
    store.setCursor(5, 5);
    entry("Red").focus();

    await user.keyboard("{ArrowRight}");
    expect(entry("Green")).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(entry("Black")).toHaveFocus();
    // At the edge the key is still taken, not passed on to the canvas.
    await user.keyboard("{ArrowLeft}");
    expect(entry("Black")).toHaveFocus();
    await user.keyboard("{End}");
    expect(entry("Transparent")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(entry("Black")).toHaveFocus();

    expect(store.getState().cursor).toMatchObject({ x: 5, y: 5 });
    // Moving is not choosing.
    expect(store.getState().brush.fg).toBe(RED);
  });

  it("comes back in on the colour in use, wherever the focus last was", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", RED);
    entry("Red").focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");

    await user.tab();
    expect(entry("Red")).toHaveAttribute("tabindex", "0");
    expect(entry("Yellow")).toHaveAttribute("tabindex", "-1");
  });
});

describe("ColorPanel colour window", () => {
  it("is called Color whatever it is opened for", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.addSwatch(208);

    for (const open of [
      () => user.click(button("Foreground color")),
      () => user.click(button("Add a color")),
      () => user.dblClick(swatch("ANSI 208")),
    ]) {
      await open();
      expect(colorWindow()).toBeInTheDocument();
      await user.click(within(colorWindow()).getByRole("button", { name: "Cancel" }));
    }
  });

  it("sets a typed hex for the foreground from the plus, and keeps it as a swatch", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    const hex = within(colorWindow()).getByLabelText("Hex");
    await user.clear(hex);
    await user.type(hex, "f0783c");
    await user.click(within(colorWindow()).getByRole("button", { name: "OK" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().brush.fg).toBe(directColor(240, 120, 60));
    expect(store.getState().plate.swatches).toEqual([directColor(240, 120, 60)]);
  });

  it("keeps the RGB fields and the hex in step", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    const dialog = colorWindow();
    const red = within(dialog).getByLabelText("R");
    await user.clear(red);
    await user.type(red, "255");

    // It opened on the Ink theme's black.
    expect(within(dialog).getByLabelText("Hex")).toHaveValue("ff0000");
  });

  it("picks from the 256 table by index", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "256 Color" }));
    await user.type(within(dialog).getByLabelText("Index"), "208");
    await user.click(within(dialog).getByRole("button", { name: "OK" }));

    expect(store.getState().brush).toMatchObject({ fg: 208, bg: COLOR_INHERIT });
  });

  it("adds for the foreground even from a right-click on the plus", () => {
    renderUI(<ColorPanel />);
    fireEvent.contextMenu(button("Add a color"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("follows a drag along the lightness strip", async () => {
    const { user } = renderUI(<ColorPanel />);
    await user.click(button("Add a color"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "256 Color" }));

    const step = (n: number) =>
      within(dialog).getByRole("button", { name: `Lightness ${n} of 16` });
    const strip = step(1).parentElement as HTMLElement;
    // Sixteen steps of ten pixels, lightest at the top.
    strip.getBoundingClientRect = () => new DOMRect(0, 0, 20, 160);

    fireEvent.pointerDown(strip, { clientX: 10, clientY: 5, pointerId: 1 });
    expect(step(16)).toHaveAttribute("aria-pressed", "true");

    fireEvent.pointerMove(strip, { clientX: 10, clientY: 85, pointerId: 1 });
    expect(step(8)).toHaveAttribute("aria-pressed", "true");

    // Past the end it holds at the last step rather than losing the drag.
    fireEvent.pointerMove(strip, { clientX: 10, clientY: 400, pointerId: 1 });
    expect(step(1)).toHaveAttribute("aria-pressed", "true");

    fireEvent.pointerUp(strip, { pointerId: 1 });
    fireEvent.pointerMove(strip, { clientX: 10, clientY: 5, pointerId: 1 });
    expect(step(1)).toHaveAttribute("aria-pressed", "true");
  });

  it("picks a cell of the cube from its lightness layer", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "256 Color" }));
    // 208 is red 5, green 2, blue 0: the eighth layer up.
    await user.click(within(dialog).getByRole("button", { name: "Lightness 8 of 16" }));
    await user.click(within(dialog).getByRole("button", { name: "208" }));

    expect(within(dialog).getByLabelText("Index")).toHaveValue("208");
    await user.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(store.getState().brush.fg).toBe(208);
  });

  it("does not apply an index out of range, and puts the last one back", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "256 Color" }));
    const index = within(dialog).getByLabelText("Index");
    await user.type(index, "208");
    await user.clear(index);
    await user.type(index, "9");
    expect(within(dialog).getByTestId("color-new")).toHaveStyle({ background: "#ff8700" });

    await user.tab();
    expect(index).toHaveValue("208");
  });

  it("says what the Index field takes, beside it", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    await user.click(within(colorWindow()).getByRole("tab", { name: "256 Color" }));

    expect(within(colorWindow()).getByLabelText("Index")).toHaveAccessibleDescription(
      "ANSI 256 color index (16-255)",
    );
  });

  it("steps through the indices with the arrow keys", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "256 Color" }));
    const index = within(dialog).getByLabelText("Index");
    await user.type(index, "208");
    await user.keyboard("{ArrowUp}{ArrowUp}{ArrowDown}");

    expect(index).toHaveValue("209");
  });

  it("opens on the 256 tab for a colour from the table", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 208);

    await user.click(button("Foreground color"));

    expect(within(colorWindow()).getByRole("tab", { name: "256 Color" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(within(colorWindow()).getByLabelText("Index")).toHaveValue("208");
  });

  it("shows the colour being changed beside the new one", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 208);

    await user.click(button("Foreground color"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "True Color" }));
    const hex = within(dialog).getByLabelText("Hex");
    await user.clear(hex);
    await user.type(hex, "010203");

    expect(within(dialog).getByTestId("color-current")).toHaveStyle({ background: "#ff8700" });
    expect(within(dialog).getByTestId("color-new")).toHaveStyle({ background: "#010203" });
  });

  it("changes nothing when cancelled", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(button("Add a color"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "256 Color" }));
    await user.type(within(dialog).getByLabelText("Index"), "208");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(store.getState().brush.fg).toBe(COLOR_DEFAULT);
    expect(store.getState().plate.swatches).toEqual([]);
  });

  it("has no In use tab", async () => {
    const { user } = renderUI(<ColorPanel />);
    await user.click(button("Add a color"));
    expect(
      within(colorWindow())
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["True Color", "256 Color"]);
  });

  it("edits a swatch on a double-click, in its place", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.addSwatch(208);
    store.addSwatch(209);

    await user.dblClick(swatch("ANSI 208"));
    const dialog = colorWindow();
    await user.click(within(dialog).getByRole("tab", { name: "True Color" }));
    const hex = within(dialog).getByLabelText("Hex");
    await user.clear(hex);
    await user.type(hex, "010203");
    await user.click(within(dialog).getByRole("button", { name: "OK" }));

    expect(store.getState().plate.swatches).toEqual([directColor(1, 2, 3), 209]);
  });

  it("deletes a swatch from the window opened on it, and only then offers to", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.addSwatch(208);

    await user.click(button("Foreground color"));
    expect(within(colorWindow()).queryByRole("button", { name: "Delete" })).toBeNull();
    await user.click(within(colorWindow()).getByRole("button", { name: "Cancel" }));

    await user.dblClick(swatch("ANSI 208"));
    await user.click(within(colorWindow()).getByRole("button", { name: "Delete" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().plate.swatches).toEqual([]);
  });
});

describe("ColorPanel theme", () => {
  const theme = () => screen.getByRole("combobox", { name: "Theme" });

  it("changes the plate theme, and the default colours to the theme's pair", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setDefaultColor("fg", 5);

    await user.selectOptions(theme(), "vga");

    const { plate } = store.getState();
    expect(plate.themeId).toBe("vga");
    expect(plate.palette).toEqual(getTheme("vga").palette);
    expect(plate.defaultColors).toMatchObject(getTheme("vga").defaultColors);
  });

  it("marks an edited theme in its own entry", () => {
    const { store } = renderUI(<ColorPanel />);
    const name = THEMES[0]!.name;
    store.setPaletteColor(RED, "#c2452d");

    expect(theme()).toHaveDisplayValue(`${name} · edited`);
    // The menu says it already, so no tooltip repeats it.
    expect(theme()).not.toHaveAttribute("title");
    // Not listed a second time.
    expect(within(theme()).getAllByRole("option")).toHaveLength(THEMES.length);
  });

  it("says a theme is edited once a default colour moves", () => {
    const { store } = renderUI(<ColorPanel />);
    store.setDefaultColor("bg", 4);

    expect(theme()).toHaveDisplayValue(`${THEMES[0]!.name} · edited`);
  });

  it("groups the built-in themes apart from the saved ones", () => {
    const { store } = renderUI(<ColorPanel />);
    const group = (label: string) => within(theme()).queryByRole("group", { name: label });
    expect(within(group("Built-in")!).getAllByRole("option")).toHaveLength(THEMES.length);
    expect(group("Saved")).toBeNull();

    store.saveThemeAs("Dusk", store.getState().plate, true);

    const saved = within(group("Saved")!).getAllByRole("option");
    expect(saved.map((option) => option.textContent)).toEqual(["Dusk"]);
  });

  it("opens the Theme Editor from Edit…", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(button("Edit…"));

    // The app draws the window, so the menu bar can open it too.
    expect(store.getState().themesOpen).toBe(true);
    expect(screen.queryByRole("button", { name: "Manage themes" })).toBeNull();
  });

  it("offers a saved theme to another plate", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");
    store.saveThemeAs("Dusk", store.getState().plate, true);
    store.setTheme("vga");

    await user.selectOptions(theme(), userThemeId("Dusk"));

    expect(store.getState().plate.palette[RED]).toBe("#c2452d");
  });
});
