import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { EMPTY } from "@/core/grid";
import { layerCharAt, renderUI } from "@/test/utils";
import { FramePanel } from "@/ui/panels/FramePanel";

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

describe("FramePanel", () => {
  it("is titled Frame", () => {
    renderUI(<FramePanel />);

    expect(screen.getByRole("button", { name: /^Frame/ })).toBeInTheDocument();
  });

  it("labels the margin boxes with what they hold", () => {
    renderUI(<FramePanel />);
    const rowOf = (label: string) => screen.getByLabelText(label).closest(".row") as HTMLElement;

    // A row per box, as the Canvas Size dialog has the size, under the one Margin label.
    expect(rowOf("Margin columns")).toHaveTextContent(/^Margin\s*columns$/);
    expect(rowOf("Margin rows")).toHaveTextContent(/^rows$/);
  });

  it("masks the frame without erasing what is drawn there", async () => {
    const { store, user } = renderUI(<FramePanel />);
    store.setFrameEnabled(true);
    store.setCursor(0, 0);
    store.typeText("o");

    await user.click(screen.getByRole("checkbox", { name: "Mask the frame" }));

    expect(store.getState().plate.frame.masked).toBe(true);
    expect(store.composited().chars[0]).toBe(EMPTY);
    expect(layerCharAt(0, 0)).toBe("o");
  });

  it("starts with the frame off, its settings greyed out", () => {
    const { store } = renderUI(<FramePanel />);

    expect(store.getState().plate.frame.enabled).toBe(false);
    expect(screen.getByRole("checkbox", { name: "Use frame" })).not.toBeChecked();
    expect(screen.getByLabelText("Border style")).toBeDisabled();
  });

  it("turns the frame off, greying out its settings and keeping them", async () => {
    const { store, user } = renderUI(<FramePanel />);
    store.setFrameEnabled(true);

    await user.click(screen.getByRole("checkbox", { name: "Use frame" }));

    expect(store.getState().plate.frame.enabled).toBe(false);
    expect(screen.getByLabelText("Border style")).toBeDisabled();
    expect(screen.getByLabelText("Margin columns")).toBeDisabled();
    expect(screen.getByLabelText("Title text")).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Mask the frame" })).toBeDisabled();
    expect(screen.getByLabelText("Margin columns")).toHaveValue(4);

    await user.click(screen.getByRole("checkbox", { name: "Use frame" }));
    expect(screen.getByLabelText("Border style")).toBeEnabled();
  });

  it("changes the border style, with none as one of the choices", async () => {
    const { store, user } = renderUI(<FramePanel />);
    store.setFrameEnabled(true);
    const border = screen.getByLabelText("Border style");

    await user.selectOptions(border, "double");
    expect(store.getState().plate.frame.border).toBe("double");

    await user.selectOptions(border, BORDER_NONE_ID);
    expect(store.getState().plate.frame.border).toBe(BORDER_NONE_ID);
    // There is no Show checkbox any more: none is how a rule is turned off.
    expect(screen.queryByLabelText("Show")).not.toBeInTheDocument();
  });

  it("sets the margin on each axis", async () => {
    const { store, user } = renderUI(<FramePanel />);
    store.setFrameEnabled(true);

    await setNumber(user, screen.getByLabelText("Margin columns"), "4");
    await setNumber(user, screen.getByLabelText("Margin rows"), "3");

    expect(store.getState().plate.frame.inset).toEqual({ x: 4, y: 3 });
  });

  it("offers one margin field per axis, because the border is centred", () => {
    renderUI(<FramePanel />);

    expect(screen.getByLabelText("Margin columns")).toBeInTheDocument();
    expect(screen.getByLabelText("Margin rows")).toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset top")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset left")).not.toBeInTheDocument();
  });

  it("defaults to a wider margin than it is tall, so it looks even", () => {
    renderUI(<FramePanel />);

    // Cells are about half as wide as they are high.
    expect(screen.getByLabelText("Margin columns")).toHaveValue(4);
    expect(screen.getByLabelText("Margin rows")).toHaveValue(2);
  });

  it("opens with the frame's switch and ends with the mask", () => {
    renderUI(<FramePanel />);
    const body = document.querySelector('[data-panel="frame"] .panel-body') as HTMLElement;
    const controls = [...body.querySelectorAll("button, input, select, textarea")];

    expect(controls.at(0)).toHaveAccessibleName("Use frame");
    expect(controls.at(-1)).toHaveAccessibleName("Mask the frame");
  });

  it("has no border colours or swap of its own", () => {
    renderUI(<FramePanel />);

    expect(screen.queryByLabelText("Border color")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border background")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /swap|invert/i })).not.toBeInTheDocument();
  });

  for (const which of ["Title", "Caption"] as const) {
    describe(`${which} block`, () => {
      const key = which.toLowerCase() as "title" | "caption";

      it("takes text", async () => {
        const { store, user } = renderUI(<FramePanel />);
        store.setFrameEnabled(true);
        await user.type(screen.getByLabelText(`${which} text`), "Plate One");
        expect(store.getState().plate[key].text).toBe("Plate One");
      });

      it("has no alignment or colour of its own", () => {
        renderUI(<FramePanel />);
        const frame = within(document.querySelector('[data-panel="frame"]') as HTMLElement);

        expect(frame.queryByRole("button", { name: "left" })).not.toBeInTheDocument();
        expect(frame.queryByRole("button", { name: "center" })).not.toBeInTheDocument();
        expect(screen.queryByLabelText(`${which} color`)).not.toBeInTheDocument();
      });
    });
  }

  it("renders the title into the plate", async () => {
    const { store, user } = renderUI(<FramePanel />);
    store.setFrameEnabled(true);
    await user.type(screen.getByLabelText("Title text"), "HI");

    // The title is composited into the flattened plate, not stored in a layer.
    expect(store.getState().plate.title.text).toBe("HI");
  });
});
