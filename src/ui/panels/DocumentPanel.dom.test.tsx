import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { EMPTY } from "@/core/grid";
import { getTheme, PALETTE_SLOT_NAMES } from "@/core/themes";
import { layerCharAt, renderUI } from "@/test/utils";
import { DocumentPanel } from "@/ui/panels/DocumentPanel";

/**
 * Replace a number field's contents and commit, which is what a person does.
 * The fields hold a draft until blur or Enter, so typing alone changes nothing.
 */
async function setNumber(
  user: ReturnType<typeof renderUI>["user"],
  field: HTMLElement,
  value: string,
): Promise<void> {
  await user.clear(field);
  await user.type(field, `${value}{Enter}`);
}

describe("DocumentPanel", () => {
  it("is titled Document and holds the size and the ground", () => {
    renderUI(<DocumentPanel />);

    expect(screen.getByRole("button", { name: /^Document/ })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Ground" })).toBeInTheDocument();
  });

  it("shows the plate's current size", () => {
    const { store } = renderUI(<DocumentPanel />);
    const { width, height } = store.getState().plate;

    expect(screen.getByLabelText("Canvas width")).toHaveValue(width);
    expect(screen.getByLabelText("Canvas height")).toHaveValue(height);
  });

  it("resizes the plate from the size fields", async () => {
    const { store, user } = renderUI(<DocumentPanel />);

    await setNumber(user, screen.getByLabelText("Canvas width"), "40");
    expect(store.getState().plate.width).toBe(40);

    await setNumber(user, screen.getByLabelText("Canvas height"), "12");
    expect(store.getState().plate).toMatchObject({ width: 40, height: 12 });
  });

  it("erases outside the border", async () => {
    const { store, user } = renderUI(<DocumentPanel />);
    store.setBorderStyle("single");
    store.setBorderInset("x", 4);
    store.setBorderInset("y", 2);
    // One mark out in the margin, one safely inside the frame.
    store.setCursor(0, 0);
    store.typeText("o");
    store.setCursor(10, 6);
    store.typeText("i");

    await user.click(screen.getByRole("button", { name: "Erase outside the border" }));

    expect(layerCharAt(0, 0)).toBe(EMPTY);
    expect(layerCharAt(10, 6)).toBe("i");
  });

  it("keeps the size fields within the plate's limits", () => {
    renderUI(<DocumentPanel />);
    const width = screen.getByLabelText("Canvas width");

    expect(width).toHaveAttribute("min", "1");
    expect(width).toHaveAttribute("max", "1000");
  });

  it("changes the border style, with none as one of the choices", async () => {
    const { store, user } = renderUI(<DocumentPanel />);
    const border = screen.getByLabelText("Border style");

    await user.selectOptions(border, "double");
    expect(store.getState().plate.border.styleId).toBe("double");

    await user.selectOptions(border, BORDER_NONE_ID);
    expect(store.getState().plate.border.styleId).toBe(BORDER_NONE_ID);
    // There is no Show checkbox any more: none is how a rule is turned off.
    expect(screen.queryByLabelText("Show")).not.toBeInTheDocument();
  });

  it("sets the margin on each axis", async () => {
    const { store, user } = renderUI(<DocumentPanel />);

    await setNumber(user, screen.getByLabelText("Margin columns"), "4");
    await setNumber(user, screen.getByLabelText("Margin rows"), "3");

    expect(store.getState().plate.border.inset).toEqual({ x: 4, y: 3 });
  });

  it("offers one margin field per axis, because the border is centred", () => {
    renderUI(<DocumentPanel />);

    expect(screen.getByLabelText("Margin columns")).toBeInTheDocument();
    expect(screen.getByLabelText("Margin rows")).toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset top")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset left")).not.toBeInTheDocument();
  });

  it("defaults to a wider margin than it is tall, so it looks even", () => {
    renderUI(<DocumentPanel />);

    // Cells are about half as wide as they are high.
    expect(screen.getByLabelText("Margin columns")).toHaveValue(4);
    expect(screen.getByLabelText("Margin rows")).toHaveValue(2);
  });

  it("sets the ground's two colours from the palette", async () => {
    const { store, user } = renderUI(<DocumentPanel />);

    await user.click(screen.getByLabelText("Ground foreground"));
    await user.click(screen.getByLabelText("Ground foreground Red"));
    await user.click(screen.getByLabelText("Ground background"));
    await user.click(screen.getByLabelText("Ground background Blue"));

    expect(store.getState().plate.ground).toMatchObject({ fg: 1, bg: 4 });
  });

  it("offers the ground only palette slots: no Default, no Transparent", async () => {
    const { user } = renderUI(<DocumentPanel />);

    await user.click(screen.getByLabelText("Ground background"));
    expect(screen.queryByLabelText("Ground background Default")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Ground background Transparent")).not.toBeInTheDocument();
    for (const name of PALETTE_SLOT_NAMES) {
      expect(screen.getByLabelText(`Ground background ${name}`)).toBeInTheDocument();
    }
  });

  it("shows the ground's colours as colours", () => {
    const { store } = renderUI(<DocumentPanel />);
    const theme = getTheme(store.getState().plate.themeId);
    store.setGroundColor("fg", PALETTE_SLOT_NAMES.indexOf("Red"));

    const trigger = screen.getByLabelText("Ground foreground");
    expect(trigger.querySelector(".color-trigger-swatch")).toHaveStyle({
      background: theme.palette[PALETTE_SLOT_NAMES.indexOf("Red")],
    });
    expect(trigger).toHaveAttribute("title", "Ground foreground: Red");
  });

  it("closes the colour menu on Escape", async () => {
    const { user } = renderUI(<DocumentPanel />);
    const trigger = screen.getByLabelText("Ground background");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the colour menu when the press lands elsewhere", async () => {
    const { user } = renderUI(<DocumentPanel />);
    const trigger = screen.getByLabelText("Ground foreground");

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Erase outside the border" }));

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("has no border colours or swap of its own", () => {
    renderUI(<DocumentPanel />);

    expect(screen.queryByLabelText("Border color")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border background")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /swap|invert/i })).not.toBeInTheDocument();
  });

  for (const which of ["Title", "Caption"] as const) {
    describe(`${which} block`, () => {
      const key = which.toLowerCase() as "title" | "caption";

      it("takes text", async () => {
        const { store, user } = renderUI(<DocumentPanel />);
        await user.type(screen.getByLabelText(`${which} text`), "Plate One");
        expect(store.getState().plate[key].text).toBe("Plate One");
      });

      it("has no alignment or colour of its own", () => {
        renderUI(<DocumentPanel />);
        const ground = within(screen.getByRole("group", { name: "Ground" }));

        expect(ground.queryByRole("button", { name: "left" })).not.toBeInTheDocument();
        expect(ground.queryByRole("button", { name: "center" })).not.toBeInTheDocument();
        expect(screen.queryByLabelText(`${which} color`)).not.toBeInTheDocument();
      });
    });
  }

  it("renders the title into the plate", async () => {
    const { store, user } = renderUI(<DocumentPanel />);
    await user.type(screen.getByLabelText("Title text"), "HI");

    // The title is composited into the flattened plate, not stored in a layer.
    expect(store.getState().plate.title.text).toBe("HI");
  });
});
