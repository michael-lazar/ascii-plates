import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { PALETTE_SLOT_NAMES, THEMES } from "@/core/themes";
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

  it("toggles which parts of a cell a paint writes", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    const apply = within(screen.getByRole("group", { name: "Apply" }));

    expect(store.getState().apply).toEqual({ char: true, fg: true, bg: true });

    await user.click(apply.getByLabelText("Character"));
    expect(store.getState().apply.char).toBe(false);

    await user.click(apply.getByLabelText("Fg"));
    expect(store.getState().apply.fg).toBe(false);

    await user.click(apply.getByLabelText("Character"));
    expect(store.getState().apply.char).toBe(true);
  });

  it("refuses to turn off the last channel, so a paint always writes something", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    const apply = within(screen.getByRole("group", { name: "Apply" }));

    await user.click(apply.getByLabelText("Character"));
    await user.click(apply.getByLabelText("Fg"));
    expect(store.getState().apply).toEqual({ char: false, fg: false, bg: true });

    // The guard in the store holds, and the checkbox stays in step with it.
    await user.click(apply.getByLabelText("Bg"));
    expect(store.getState().apply.bg).toBe(true);
    expect(apply.getByLabelText("Bg")).toBeChecked();
  });

  it("changes the plate theme", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    const other = THEMES.find((theme) => theme.id !== store.getState().plate.themeId);
    expect(other).toBeDefined();

    await user.selectOptions(screen.getByDisplayValue(THEMES[0]!.name), other!.id);

    expect(store.getState().plate.themeId).toBe(other!.id);
  });

  it("sets the canvas default colours and inverts them", async () => {
    const { store, user } = renderUI(<ColorPanel />);

    await user.click(screen.getByLabelText("Canvas default foreground"));
    await user.click(screen.getByLabelText("Canvas default foreground Black"));
    await user.click(screen.getByLabelText("Canvas default background"));
    await user.click(screen.getByLabelText("Canvas default background White"));
    expect(store.getState().plate).toMatchObject({ defaultFg: 0, defaultBg: 7 });

    await user.click(screen.getByRole("button", { name: "Invert canvas" }));
    expect(store.getState().plate).toMatchObject({ defaultFg: 7, defaultBg: 0 });
  });

  it("shows the canvas defaults as colours rather than as names", async () => {
    const { store, user } = renderUI(<ColorPanel />);
    const theme = THEMES[0]!;
    store.setDefaultColor("fg", PALETTE_SLOT_NAMES.indexOf("Red"));

    const trigger = screen.getByLabelText("Canvas default foreground");
    expect(trigger.querySelector(".color-trigger-swatch")).toHaveStyle({
      background: theme.palette[PALETTE_SLOT_NAMES.indexOf("Red")],
    });
    // The name is still there for anyone who wants it, as the tooltip.
    expect(trigger).toHaveAttribute("title", "Canvas default foreground: Red");

    // The menu opens and closes from the trigger, and every slot is in it.
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    for (const name of PALETTE_SLOT_NAMES) {
      expect(screen.getByLabelText(`Canvas default foreground ${name}`)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Canvas default foreground Default")).toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the colour menu on Escape", async () => {
    const { user } = renderUI(<ColorPanel />);
    const trigger = screen.getByLabelText("Canvas default background");

    await user.click(trigger);
    await user.keyboard("{Escape}");

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the colour menu when the press lands elsewhere", async () => {
    const { user } = renderUI(<ColorPanel />);
    const trigger = screen.getByLabelText("Canvas default foreground");

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Invert canvas" }));

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("collapses and reopens from the panel title", async () => {
    const { user } = renderUI(<ColorPanel />);
    const title = screen.getByRole("button", { name: /Colors/ });

    expect(title).toHaveAttribute("aria-expanded", "true");
    await user.click(title);
    expect(title).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Swap" })).not.toBeInTheDocument();

    await user.click(title);
    expect(screen.getByRole("button", { name: "Swap" })).toBeInTheDocument();
  });
});
