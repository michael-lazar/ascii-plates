import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { EMPTY } from "@/core/grid";
import { layerCharAt, renderUI } from "@/test/utils";
import { PlatePanel } from "@/ui/panels/PlatePanel";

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

describe("PlatePanel", () => {
  it("shows the plate's current size", () => {
    const { store } = renderUI(<PlatePanel />);
    const { width, height } = store.getState().plate;

    expect(screen.getByLabelText("Canvas width")).toHaveValue(width);
    expect(screen.getByLabelText("Canvas height")).toHaveValue(height);
  });

  it("resizes the plate from the size fields", async () => {
    const { store, user } = renderUI(<PlatePanel />);

    await setNumber(user, screen.getByLabelText("Canvas width"), "40");
    expect(store.getState().plate.width).toBe(40);

    await setNumber(user, screen.getByLabelText("Canvas height"), "12");
    expect(store.getState().plate).toMatchObject({ width: 40, height: 12 });
  });

  it("sweeps the border and margin clear", async () => {
    const { store, user } = renderUI(<PlatePanel />);
    store.setBorder({ enabled: true, inset: { x: 4, y: 2 } });
    // One mark out in the margin, one safely inside the frame.
    store.setCursor(0, 0);
    store.typeText("o");
    store.setCursor(10, 6);
    store.typeText("i");

    await user.click(screen.getByRole("button", { name: "Clear margin" }));

    expect(layerCharAt(0, 0)).toBe(EMPTY);
    expect(layerCharAt(10, 6)).toBe("i");
  });

  it("keeps the size fields within the plate's limits", () => {
    renderUI(<PlatePanel />);
    const width = screen.getByLabelText("Canvas width");

    expect(width).toHaveAttribute("min", "1");
    expect(width).toHaveAttribute("max", "1000");
  });

  it("toggles the border and changes its style", async () => {
    const { store, user } = renderUI(<PlatePanel />);
    const border = within(screen.getByRole("group", { name: "Border" }));

    const show = border.getByLabelText("Show");
    expect(show).toBeChecked();
    await user.click(show);
    expect(store.getState().plate.border.enabled).toBe(false);

    await user.selectOptions(border.getByLabelText("Border style"), "double");
    expect(store.getState().plate.border.styleId).toBe("double");
  });

  it("sets the border inset on each axis", async () => {
    const { store, user } = renderUI(<PlatePanel />);

    await setNumber(user, screen.getByLabelText("Border inset x"), "4");
    await setNumber(user, screen.getByLabelText("Border inset y"), "3");

    expect(store.getState().plate.border.inset).toEqual({ x: 4, y: 3 });
  });

  it("offers one inset field per axis, because the border is centred", () => {
    renderUI(<PlatePanel />);

    expect(screen.getByLabelText("Border inset x")).toBeInTheDocument();
    expect(screen.getByLabelText("Border inset y")).toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset top")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset left")).not.toBeInTheDocument();
  });

  it("offers transparency for the border background but not its colour", async () => {
    const { user } = renderUI(<PlatePanel />);

    await user.click(screen.getByLabelText("Border color"));
    expect(screen.queryByLabelText("Border color Transparent")).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Border background"));
    expect(screen.getByLabelText("Border background Transparent")).toBeInTheDocument();
  });

  it("sets the border colours", async () => {
    const { store, user } = renderUI(<PlatePanel />);

    await user.click(screen.getByLabelText("Border color"));
    await user.click(screen.getByLabelText("Border color Red"));
    expect(store.getState().plate.border.color).toBe(1);

    await user.click(screen.getByLabelText("Border background"));
    await user.click(screen.getByLabelText("Border background Transparent"));
    expect(store.getState().plate.border.background).toBe(COLOR_INHERIT);
  });

  it("no longer offers a crop-to-border button", () => {
    renderUI(<PlatePanel />);

    expect(screen.queryByRole("button", { name: "Crop to border" })).not.toBeInTheDocument();
  });

  it("defaults to a wider inset than it is tall, so the margin looks even", () => {
    renderUI(<PlatePanel />);

    // Cells are about half as wide as they are high.
    expect(screen.getByLabelText("Border inset x")).toHaveValue(4);
    expect(screen.getByLabelText("Border inset y")).toHaveValue(2);
  });

  for (const which of ["Title", "Caption"] as const) {
    describe(`${which} block`, () => {
      const key = which.toLowerCase() as "title" | "caption";

      it("takes text", async () => {
        const { store, user } = renderUI(<PlatePanel />);
        await user.type(screen.getByLabelText(`${which} text`), "Plate One");
        expect(store.getState().plate[key].text).toBe("Plate One");
      });

      it("has no wrap or gap fields; line breaks are typed by hand", () => {
        renderUI(<PlatePanel />);

        expect(screen.queryByLabelText(`${which} wrap width`)).not.toBeInTheDocument();
        expect(screen.queryByLabelText(`${which} gap`)).not.toBeInTheDocument();
      });

      it("sets the alignment and marks the active one", async () => {
        const { store, user } = renderUI(<PlatePanel />);
        const block = within(screen.getByRole("group", { name: which }));

        await user.click(block.getByRole("button", { name: "center" }));
        expect(store.getState().plate[key].align).toBe("center");
        expect(block.getByRole("button", { name: "center" })).toHaveAttribute(
          "aria-pressed",
          "true",
        );

        await user.click(block.getByRole("button", { name: "right" }));
        expect(store.getState().plate[key].align).toBe("right");
        expect(block.getByRole("button", { name: "center" })).toHaveAttribute(
          "aria-pressed",
          "false",
        );
      });

      it("sets the colour", async () => {
        const { store, user } = renderUI(<PlatePanel />);

        await user.click(screen.getByLabelText(`${which} color`));
        await user.click(screen.getByLabelText(`${which} color Green`));
        expect(store.getState().plate[key].color).toBe(2);

        await user.click(screen.getByLabelText(`${which} color`));
        await user.click(screen.getByLabelText(`${which} color Default`));
        expect(store.getState().plate[key].color).toBe(COLOR_DEFAULT);
      });
    });
  }

  it("renders the title into the plate", async () => {
    const { store, user } = renderUI(<PlatePanel />);
    await user.type(screen.getByLabelText("Title text"), "HI");

    // The title is composited into the flattened plate, not stored in a layer.
    expect(store.getState().plate.title.text).toBe("HI");
  });
});
