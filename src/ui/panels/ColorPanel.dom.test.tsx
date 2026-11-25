import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT, directColor, directFromHex } from "@/core/colors";
import { MAX_SWATCHES } from "@/core/plate";
import { getTheme, PALETTE_SLOT_NAMES, THEMES, userThemeId } from "@/core/themes";
import { installDesktopBridge, renderUI } from "@/test/utils";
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

describe("ColorPanel", () => {
  it("sets the foreground from the Fg section and the background from the Bg section", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(button("Foreground Red"));
    await user.click(button("Background Blue"));

    expect(store.getState().brush).toMatchObject({ fg: RED, bg: BLUE });
    expect(button("Foreground Red")).toHaveAttribute("aria-pressed", "true");
    expect(button("Background Blue")).toHaveAttribute("aria-pressed", "true");
    expect(button("Background Red")).toHaveAttribute("aria-pressed", "false");
  });

  it("offers every palette slot once in each section", () => {
    renderUI(<ColorPanel />);
    for (const name of PALETTE_SLOT_NAMES) {
      expect(screen.getAllByRole("button", { name: `Foreground ${name}` })).toHaveLength(1);
      expect(screen.getAllByRole("button", { name: `Background ${name}` })).toHaveLength(1);
    }
  });

  it("sets each channel to Default from the button under its section", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 2);
    store.setBrushColor("bg", 3);

    await user.click(button("Foreground Default"));
    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: 3 });

    await user.click(button("Background Default"));
    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
  });

  it("offers Transparent for the background only", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("bg", 3);

    await user.click(button("Transparent"));

    expect(store.getState().brush.bg).toBe(COLOR_INHERIT);
    expect(screen.getAllByRole("button", { name: "Transparent" })).toHaveLength(1);
  });

  it("marks Default and Transparent as pressed like the swatches above them", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.click(button("Background Default"));

    expect(button("Background Default")).toHaveAttribute("aria-pressed", "true");
    expect(button("Transparent")).toHaveAttribute("aria-pressed", "false");
  });

  it("shows Default as its colour and names it", () => {
    const { store } = renderUI(<ColorPanel />);
    store.setDefaultColor("fg", RED);

    const fg = button("Foreground Default");
    expect(fg.querySelector(".color-special-swatch")).toHaveStyle({
      background: store.getState().plate.palette[RED],
    });
    // A default is a colour of its own, named by its hex.
    expect(fg).toHaveAttribute(
      "title",
      `Default: ${store.getState().plate.palette[RED]} (double-click to change)`,
    );
  });

  it("changes what Default is from the palette menu its double-click opens", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.dblClick(button("Foreground Default"));
    await user.click(button("Default foreground Red"));
    await user.dblClick(button("Background Default"));
    await user.click(button("Default background Blue"));

    const { palette } = store.getState().plate;
    expect(store.getState().plate.defaultColors).toMatchObject({
      fg: directFromHex(palette[RED]!),
      bg: directFromHex(palette[BLUE]!),
    });
    expect(screen.queryByRole("group", { name: /^Default/ })).toBeNull();
    // The first click of the double-click put Default on the brush.
    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
  });

  it("moves through Default's palette menu with the arrows", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    button("Foreground Default").focus();

    // A default is never a slot, so the menu opens on More colors.
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(button("More colors…")).toHaveFocus();
    button("Default foreground Red").focus();
    await user.keyboard("{ArrowRight}");
    expect(button("Default foreground Green")).toHaveFocus();
    await user.keyboard("{Enter}");

    const { palette } = store.getState().plate;
    expect(store.getState().plate.defaultColors.fg).toBe(
      directFromHex(palette[PALETTE_SLOT_NAMES.indexOf("Green")]!),
    );
  });

  it("offers Default the palette slots and More colors: no Default, no Transparent", async () => {
    const { user } = renderUI(<ColorPanel />);

    await user.dblClick(button("Background Default"));

    const menu = within(screen.getByRole("group", { name: "Default background" }));
    expect(menu.getAllByRole("button")).toHaveLength(PALETTE_SLOT_NAMES.length + 1);
    for (const name of PALETTE_SLOT_NAMES) {
      expect(menu.getByRole("button", { name: `Default background ${name}` })).toBeInTheDocument();
    }
    expect(menu.getByRole("button", { name: "More colors…" })).toBeInTheDocument();
  });

  it("sets Default to a colour of its own from More colors", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.dblClick(button("Background Default"));
    await user.click(button("More colors…"));
    expect(screen.queryByRole("group", { name: "Default background" })).toBeNull();
    const hex = within(colorWindow()).getByLabelText("Hex");
    await user.clear(hex);
    await user.type(hex, "272822");
    await user.click(within(colorWindow()).getByRole("button", { name: "OK" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().plate.defaultColors.bg).toBe(directColor(0x27, 0x28, 0x22));
    expect(store.getState().plate.swatches).toEqual([]);
    expect(button("Background Default")).toHaveAttribute(
      "title",
      expect.stringContaining("#272822"),
    );
  });

  it("opens Default's menu from the keyboard, on More colors", async () => {
    const { user } = renderUI(<ColorPanel />);

    button("Background Default").focus();
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");

    expect(button("Background Default")).toHaveAttribute("aria-expanded", "true");
    expect(button("More colors…")).toHaveFocus();
  });

  it("closes Default's menu on Escape, with the focus back on Default", async () => {
    const { user } = renderUI(<ColorPanel />);
    const fg = button("Foreground Default");

    await user.dblClick(fg);
    await user.keyboard("{Escape}");

    expect(fg).toHaveAttribute("aria-expanded", "false");
    expect(fg).toHaveFocus();
  });

  it("closes Default's menu when the press lands elsewhere", async () => {
    const { user } = renderUI(<ColorPanel />);
    const fg = button("Foreground Default");

    await user.dblClick(fg);
    await user.click(button("Swap"));

    expect(fg).toHaveAttribute("aria-expanded", "false");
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

    const wells = [...container.querySelectorAll(".swatch-heading + .palette > *")];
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
    const wells = () => container.querySelectorAll(".swatch-heading + .palette > *");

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

  it("makes each channel and the Swatches one tab stop, on the colour in use", () => {
    const { store } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", RED);
    store.setBrushColor("bg", COLOR_INHERIT);
    store.addSwatch(208);
    store.addSwatch(209);

    const names = stops().map(
      (element) => element.getAttribute("aria-label") ?? element.getAttribute("title"),
    );
    expect(names).toContain("Foreground Red");
    expect(names).toContain("Make the background transparent");
    // The chips at the top are buttons of their own, and stay stops.
    const inChannel = (role: string) =>
      names.filter((name) => name?.startsWith(`${role} `) && name !== `${role} color`);
    expect(inChannel("Foreground")).toEqual(["Foreground Red"]);
    expect(inChannel("Background")).toEqual([]);
    expect(names.filter((name) => name?.startsWith("ANSI "))).toHaveLength(1);
  });

  it("moves between colours with the arrows, home and end, and keeps them from the window", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", RED);
    store.setCursor(5, 5);
    button("Foreground Red").focus();

    await user.keyboard("{ArrowRight}");
    expect(button("Foreground Green")).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(button("Foreground Black")).toHaveFocus();
    // At the edge the key is still taken, not passed on to the canvas.
    await user.keyboard("{ArrowLeft}");
    expect(button("Foreground Black")).toHaveFocus();
    await user.keyboard("{End}");
    expect(button("Foreground Default")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(button("Foreground Black")).toHaveFocus();

    expect(store.getState().cursor).toMatchObject({ x: 5, y: 5 });
    // Moving is not choosing.
    expect(store.getState().brush.fg).toBe(RED);
  });

  it("comes back in on the colour in use, wherever the focus last was", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", RED);
    button("Foreground Red").focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");

    await user.tab();
    expect(button("Foreground Red")).toHaveAttribute("tabindex", "0");
    expect(button("Foreground Yellow")).toHaveAttribute("tabindex", "-1");
  });
});

describe("ColorPanel colour window", () => {
  it("is called Color whatever it is opened for", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.addSwatch(208);

    for (const open of [
      () => user.click(button("Foreground color")),
      () => user.click(button("Add a color")),
      () => user.dblClick(button("Foreground Red")),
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
      /from 16\s+to\s+255/,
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

  it("edits a palette slot on a double-click", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.dblClick(button("Background Red"));
    const hex = within(colorWindow()).getByLabelText("Hex");
    await user.clear(hex);
    await user.type(hex, "#c2452d");
    await user.click(within(colorWindow()).getByRole("button", { name: "OK" }));

    expect(store.getState().plate.palette[RED]).toBe("#c2452d");
    expect(button("Foreground Red")).toHaveStyle({ background: "#c2452d" });
    // The slot was edited, not the brush sent somewhere new.
    expect(store.getState().plate.swatches).toEqual([]);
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
  type User = ReturnType<typeof renderUI>["user"];
  const openMenu = (user: User) =>
    user.click(screen.getByRole("button", { name: "Manage themes" }));
  const item = (name: string | RegExp) => screen.getByRole("menuitem", { name });
  const choose = async (user: User, name: string | RegExp) => {
    await openMenu(user);
    await user.click(item(name));
  };

  it("changes the plate theme, and the default colours to the theme's pair", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setDefaultColor("fg", 5);

    await user.selectOptions(theme(), "vga");

    const { plate } = store.getState();
    expect(plate.themeId).toBe("vga");
    expect(plate.palette).toEqual(getTheme("vga").palette);
    expect(plate.defaultColors).toMatchObject(getTheme("vga").defaultColors);
  });

  it("has only Save as New to offer on an untouched built-in theme", async () => {
    const { user } = renderUI(<ColorPanel />);
    const name = THEMES[0]!.name;
    expect(theme()).toHaveDisplayValue(name);

    await openMenu(user);
    expect(item("Save Theme Changes")).toBeDisabled();
    expect(item("Save as New Theme…")).toBeEnabled();
    expect(item("Rename Theme…")).toBeDisabled();
    expect(item("Reset Theme")).toBeDisabled();
    expect(item("Delete Theme…")).toBeDisabled();
  });

  it("marks a modified theme in its own entry, and resets it from the menu", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    const name = THEMES[0]!.name;
    store.setPaletteColor(RED, "#c2452d");

    expect(theme()).toHaveDisplayValue(`${name}*`);
    expect(theme()).toHaveAttribute("title", `${name} (modified)`);
    // Not listed a second time.
    expect(within(theme()).getAllByRole("option")).toHaveLength(THEMES.length);

    await openMenu(user);
    // A built-in theme never changes, so there is nothing to save it over.
    expect(item("Save Theme Changes")).toBeDisabled();
    await user.click(item("Reset Theme"));

    expect(store.getState().plate.palette).toEqual(THEMES[0]!.palette);
    expect(theme()).toHaveDisplayValue(name);
    expect(store.undoLabel).toBe("Reset theme");
  });

  it("says a theme is modified once a default colour moves", () => {
    const { store } = renderUI(<ColorPanel />);
    store.setDefaultColor("bg", 4);

    expect(theme()).toHaveDisplayValue(`${THEMES[0]!.name}*`);
  });

  it("saves changes over a saved theme", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.saveTheme("Dusk");
    store.setPaletteColor(RED, "#c2452d");
    expect(theme()).toHaveDisplayValue("Dusk*");

    await choose(user, "Save Theme Changes");

    expect(store.getState().prefs.themes[0]!.palette[RED]).toBe("#c2452d");
    expect(theme()).toHaveDisplayValue("Dusk");
  });

  it("renames a saved theme", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");
    store.saveTheme("Dusk");

    await choose(user, "Rename Theme…");
    const dialog = screen.getByRole("dialog", { name: "Rename Theme" });
    const field = within(dialog).getByLabelText("Name");
    expect(field).toHaveValue("Dusk");
    await user.clear(field);
    await user.type(field, "Ember");
    await user.click(within(dialog).getByRole("button", { name: "Rename" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(theme()).toHaveDisplayValue("Ember");
    expect(store.getState().prefs.themes.map((entry) => entry.name)).toEqual(["Ember"]);
  });

  it("saves the palette as a new named theme and lists it", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");

    await choose(user, "Save as New Theme…");
    const dialog = screen.getByRole("dialog", { name: "Save as New Theme" });
    const field = within(dialog).getByRole("textbox");
    expect(field).toHaveValue(`${THEMES[0]!.name} copy`);
    await user.clear(field);
    await user.type(field, "Dusk");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().prefs.themes.map((entry) => entry.name)).toEqual(["Dusk"]);
    expect(theme()).toHaveDisplayValue("Dusk");
    await openMenu(user);
    expect(item("Delete Theme…")).toBeEnabled();
  });

  it("keeps the dialog up when the name is a built-in theme's or already saved", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.saveTheme("Dusk");
    store.setPaletteColor(RED, "#c2452d");

    await choose(user, "Save as New Theme…");
    const dialog = screen.getByRole("dialog", { name: "Save as New Theme" });
    const field = within(dialog).getByRole("textbox");
    for (const name of ["VGA", "Dusk"]) {
      await user.clear(field);
      await user.type(field, name);
      await user.click(within(dialog).getByRole("button", { name: "Save" }));
      expect(screen.getByRole("dialog", { name: "Save as New Theme" })).toBeInTheDocument();
    }
    expect(store.getState().prefs.themes.map((entry) => entry.name)).toEqual(["Dusk"]);
    expect(store.getState().prefs.themes[0]!.palette[RED]).not.toBe("#c2452d");
  });

  it("deletes a saved theme after asking, and goes back to the default theme", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setPaletteColor(RED, "#c2452d");
    store.saveTheme("Dusk");

    await choose(user, "Delete Theme…");
    const dialog = screen.getByRole("dialog", { name: "Delete Theme" });
    expect(dialog).toHaveTextContent("Dusk");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(store.getState().prefs.themes).toEqual([]);
    expect(store.getState().plate.palette).toEqual(THEMES[0]!.palette);
    expect(theme()).toHaveDisplayValue(THEMES[0]!.name);
    expect(within(theme()).queryByRole("group", { name: "Saved" })).toBeNull();
  });

  it("groups the built-in themes apart from the saved ones", () => {
    const { store } = renderUI(<ColorPanel />);
    const group = (label: string) => within(theme()).queryByRole("group", { name: label });
    expect(within(group("Built-in")!).getAllByRole("option")).toHaveLength(THEMES.length);
    expect(group("Saved")).toBeNull();

    store.setPaletteColor(RED, "#c2452d");
    store.saveTheme("Dusk");

    const saved = within(group("Saved")!).getAllByRole("option");
    expect(saved.map((option) => option.textContent)).toEqual(["Dusk"]);
  });

  describe("Import Theme", () => {
    const vga = getTheme("vga");
    const KEYS = ["black", "red", "green", "yellow", "blue", "purple", "cyan", "white"];
    /** VGA as a Windows Terminal scheme with no name, paper off the sixteen; undefined leaves a key out. */
    const scheme = (overrides: Record<string, string | undefined> = {}) =>
      JSON.stringify({
        foreground: "#aaaaaa",
        background: "#282a36",
        ...Object.fromEntries(
          [...KEYS, ...KEYS.map((key) => `bright${key[0]!.toUpperCase()}${key.slice(1)}`)].map(
            (key, slot) => [key, vga.palette[slot]],
          ),
        ),
        ...overrides,
      });
    const dialog = () => screen.getByRole("dialog", { name: "Import Theme" });
    const field = (label: string) => within(dialog()).getByLabelText(label);
    const importButton = () => within(dialog()).getByRole("button", { name: "Import" });
    const paste = async (user: User, text: string) => {
      await user.clear(field("Theme text"));
      await user.paste(text);
    };

    it("opens on the document's own theme, selected, with nothing to import", async () => {
      const { user } = renderUI(<ColorPanel />);
      await user.selectOptions(theme(), "vga");
      await choose(user, "Import Theme…");

      const text = field("Theme text") as HTMLTextAreaElement;
      expect(JSON.parse(text.value)).toMatchObject({ name: "VGA", brightBlue: vga.palette[12] });
      expect(text).toHaveFocus();
      expect([text.selectionStart, text.selectionEnd]).toEqual([0, text.value.length]);
      expect(dialog()).toHaveTextContent("or paste a Windows Terminal color scheme below");
      expect(within(dialog()).getByRole("group", { name: "Preview" })).toBeInTheDocument();
      expect(importButton()).toBeDisabled();
    });

    it("chooses a file in the system's own dialog on the desktop", async () => {
      const chooseTheme = vi.fn(async () => ({ name: "Dusk.json", contents: scheme() }));
      installDesktopBridge({ chooseTheme });
      const { user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");

      await user.click(within(dialog()).getByRole("button", { name: "Choose File…" }));

      await waitFor(() => expect(field("Name")).toHaveValue("Dusk"));
      expect(chooseTheme).toHaveBeenCalledOnce();
      expect(importButton()).toBeEnabled();
    });

    it("refuses a file too large to be a theme", async () => {
      installDesktopBridge({ chooseTheme: async () => ({ name: "huge.json", contents: null }) });
      const { user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");

      await user.click(within(dialog()).getByRole("button", { name: "Choose File…" }));

      expect(
        await within(dialog()).findByText("Could not read huge.json. Choose a theme file."),
      ).toBeInTheDocument();
    });

    it("reads a pasted theme, shows it, and imports it under the name given", async () => {
      const { store, user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");
      await paste(user, scheme());

      const preview = within(dialog()).getByRole("group", { name: "Preview" });
      expect(within(preview).getByRole("img", { name: "Bright Blue" })).toHaveStyle({
        background: vga.palette[12],
      });
      expect(within(preview).getByRole("img", { name: "Default colors" })).toHaveStyle({
        background: "#282a36",
        color: "#aaaaaa",
      });
      expect(field("Name")).toHaveValue("Imported Theme");

      await user.clear(field("Name"));
      await user.type(field("Name"), "Retro");
      await user.click(importButton());

      expect(screen.queryByRole("dialog")).toBeNull();
      const { plate, prefs, message } = store.getState();
      expect(prefs.themes.map((entry) => entry.name)).toEqual(["Retro"]);
      expect(plate.themeId).toBe(userThemeId("Retro"));
      expect(plate.palette).toEqual(vga.palette);
      expect(theme()).toHaveDisplayValue("Retro");
      expect(message).toBe("Imported theme Retro");
      expect(store.undoLabel).toBe("Import theme");
    });

    it("names the theme after the file chosen", async () => {
      const { user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");
      await user.upload(
        screen.getByTestId("theme-file"),
        new File([scheme()], "Night Owl.json", { type: "application/json" }),
      );

      // The file is read after it is chosen, so the name follows a moment later.
      await waitFor(() => expect(field("Name")).toHaveValue("Night Owl"));
      expect(within(dialog()).getByText("Night Owl.json")).toBeInTheDocument();
    });

    it("takes a file dropped on the dialog", async () => {
      const { user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");
      const file = new File([scheme()], "dusk.json", { type: "application/json" });
      fireEvent.drop(field("Theme text"), { dataTransfer: { files: [file], types: ["Files"] } });

      await waitFor(() => expect(field("Name")).toHaveValue("dusk"));
      expect(within(dialog()).getByText("dusk.json")).toBeInTheDocument();
    });

    it("says which colour is missing, and imports nothing", async () => {
      const { user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");
      await paste(user, scheme({ brightBlue: undefined }));

      expect(dialog()).toHaveTextContent("There is no color for Bright Blue (brightBlue).");
      expect(importButton()).toBeDisabled();
    });

    it("says which colour will not read", async () => {
      const { user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");
      await paste(user, scheme({ foreground: "grey" }));

      expect(dialog()).toHaveTextContent("Could not read “grey” as the color for the foreground.");
    });

    it("refuses text that is not a theme, and a file that is not one", async () => {
      const { user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");
      await paste(user, "Hello there");

      expect(dialog()).toHaveTextContent("Could not read this as a theme.");

      await user.upload(
        screen.getByTestId("theme-file"),
        new File(["{}"], "settings.json", { type: "application/json" }),
      );
      expect(
        await within(dialog()).findByText("Could not read settings.json. Choose a theme file."),
      ).toBeInTheDocument();
    });

    it("keeps the dialog up when the name is taken", async () => {
      const { store, user } = renderUI(<ColorPanel />);
      await choose(user, "Import Theme…");
      await paste(user, scheme());
      await user.clear(field("Name"));
      await user.type(field("Name"), "VGA");
      await user.click(importButton());

      expect(dialog()).toBeInTheDocument();
      expect(store.getState().message).toBe("VGA is a built-in theme. Choose another name.");
      expect(store.getState().prefs.themes).toEqual([]);
    });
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
