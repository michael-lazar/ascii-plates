import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { getTheme, PALETTE_SLOT_NAMES, THEMES } from "@/core/themes";
import { renderUI } from "@/test/utils";
import { ColorPanel } from "@/ui/panels/ColorPanel";

describe("ColorPanel", () => {
  it("picks a foreground and a background from the palette", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(screen.getByLabelText("Foreground Red"));
    expect(store.getState().brush.fg).toBe(PALETTE_SLOT_NAMES.indexOf("Red"));

    await user.click(screen.getByLabelText("Background Blue"));
    expect(store.getState().brush.bg).toBe(PALETTE_SLOT_NAMES.indexOf("Blue"));
  });

  it("offers every palette slot for both roles", () => {
    renderUI(<ColorPanel />);
    for (const name of PALETTE_SLOT_NAMES) {
      expect(screen.getByLabelText(`Foreground ${name}`)).toBeInTheDocument();
      expect(screen.getByLabelText(`Background ${name}`)).toBeInTheDocument();
    }
  });

  it("marks the chosen swatch as pressed", async () => {
    const { user } = renderUI(<ColorPanel />);
    const green = screen.getByLabelText("Foreground Green");

    expect(green).toHaveAttribute("aria-pressed", "false");
    await user.click(green);
    expect(green).toHaveAttribute("aria-pressed", "true");
    // Picking another slot releases the first.
    await user.click(screen.getByLabelText("Foreground Red"));
    expect(green).toHaveAttribute("aria-pressed", "false");
  });

  it("swaps foreground and background", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", 4);

    await user.click(screen.getByRole("button", { name: "Swap" }));

    expect(store.getState().brush).toMatchObject({ fg: 4, bg: 1 });
  });

  it("resets to default over transparent", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setBrushColor("fg", 2);
    store.setBrushColor("bg", 3);

    await user.click(screen.getByRole("button", { name: "Reset" }));

    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
  });

  it("sets the background to transparent or to the theme default", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(screen.getByRole("button", { name: "Transparent" }));
    expect(store.getState().brush.bg).toBe(COLOR_INHERIT);

    // Two buttons read "Default" -- one per role -- so scope to the Bg row.
    const bgDefault = screen
      .getAllByRole("button", { name: "Default" })
      .find((button) => button.getAttribute("aria-pressed") === "false");
    await user.click(bgDefault as HTMLElement);
    expect(store.getState().brush.bg).toBe(COLOR_DEFAULT);
  });

  // Which channels a paint writes is on the options bar now, not here:
  // it belongs to the tool rather than to the palette. The tests for it
  // went with it, to ToolOptions.dom.test.tsx.
  it("leaves the channels a paint writes to the tool", () => {
    renderUI(<ColorPanel />);
    expect(screen.queryByRole("group", { name: "Apply" })).toBeNull();
    expect(screen.queryByLabelText("Character")).toBeNull();
  });

  it("changes the plate theme", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    const other = THEMES.find((theme) => theme.id !== store.getState().plate.themeId);
    expect(other).toBeDefined();

    await user.selectOptions(screen.getByDisplayValue(THEMES[0]!.name), other!.id);

    expect(store.getState().plate.themeId).toBe(other!.id);
  });

  it("no longer holds the canvas colours: they are the ground's, in the Document panel", () => {
    renderUI(<ColorPanel />);

    expect(screen.queryByLabelText("Canvas default foreground")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Canvas default background")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Invert canvas" })).not.toBeInTheDocument();
  });

  it("shows the ground's colour on each Default button", () => {
    const { store } = renderUI(<ColorPanel />);
    const theme = getTheme(store.getState().plate.themeId);
    store.setGroundColor("fg", PALETTE_SLOT_NAMES.indexOf("Red"));
    store.setGroundColor("bg", PALETTE_SLOT_NAMES.indexOf("Blue"));

    const [fgDefault, bgDefault] = screen.getAllByRole("button", { name: "Default" });
    expect(fgDefault!.querySelector(".color-chip")).toHaveStyle({
      background: theme.palette[PALETTE_SLOT_NAMES.indexOf("Red")],
    });
    expect(bgDefault!.querySelector(".color-chip")).toHaveStyle({
      background: theme.palette[PALETTE_SLOT_NAMES.indexOf("Blue")],
    });
  });

  it("sets the ground to the theme's pair when the theme changes", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    store.setGroundColor("fg", 5);

    await user.selectOptions(screen.getByDisplayValue(THEMES[0]!.name), "vga");

    expect(store.getState().plate.ground).toMatchObject(getTheme("vga").ground);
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
