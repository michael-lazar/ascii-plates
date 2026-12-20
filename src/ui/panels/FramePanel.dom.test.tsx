import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { EMPTY } from "@/core/grid";
import { layerCharAt, renderUI } from "@/test/utils";
import { FramePanel } from "@/ui/panels/FramePanel";

const MASK = "Hide art on the border and margin";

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

  it("labels the margin boxes with what they hold, on one row", () => {
    renderUI(<FramePanel />);
    const row = screen.getByLabelText("Margin columns").closest(".row") as HTMLElement;

    // Each box is followed by its own unit, so neither reads as the next box's label.
    expect(row).toContainElement(screen.getByLabelText("Margin rows"));
    expect(row).toHaveTextContent(/^Margin\s*cols\s*rows$/);
  });

  it("masks the frame without erasing what is drawn there", async () => {
    const { store, user } = renderUI(<FramePanel />);
    store.setFrameEnabled(true);
    store.setCursor(0, 0);
    store.typeText("o");

    await user.click(screen.getByRole("checkbox", { name: MASK }));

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
    expect(screen.getByRole("checkbox", { name: MASK })).toBeDisabled();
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

  it("has the frame's switch on its title bar", () => {
    renderUI(<FramePanel />);
    const title = document.querySelector('[data-panel="frame"] .panel-title') as HTMLElement;

    expect(within(title).getByRole("checkbox", { name: "Use frame" })).toBeInTheDocument();
  });

  it("does not fold when the switch is clicked", async () => {
    const { user } = renderUI(<FramePanel />);

    await user.click(screen.getByRole("checkbox", { name: "Use frame" }));

    expect(screen.getByRole("button", { name: /^Frame/ })).toHaveAttribute("aria-expanded", "true");
  });

  it("groups the border's settings, then the lettering", () => {
    renderUI(<FramePanel />);
    const group = (name: string) => screen.getByRole("group", { name });
    const border = within(group("Border"));
    const lettering = within(group("Title and caption"));

    expect(border.getByLabelText("Border style")).toBeInTheDocument();
    expect(border.getByLabelText("Margin columns")).toBeInTheDocument();
    expect(border.getByRole("checkbox", { name: MASK })).toBeInTheDocument();
    expect(border.getByRole("button", { name: "Reset" })).toBeInTheDocument();
    expect(lettering.getByLabelText("Title text")).toBeInTheDocument();
    expect(lettering.getByLabelText("Caption text")).toBeInTheDocument();
  });

  describe("Reset", () => {
    it("is greyed out while the frame is the default", () => {
      const { store } = renderUI(<FramePanel />);
      store.setFrameEnabled(true);

      expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
    });

    it("puts the border, margin and mask back", async () => {
      const { store, user } = renderUI(<FramePanel />);
      store.setFrameEnabled(true);
      store.setBorderStyle("double");
      store.setMargin("x", 7);
      store.setFrameMasked(true);

      await user.click(screen.getByRole("button", { name: "Reset" }));

      const { frame } = store.getState().plate;
      expect(frame).toMatchObject({ border: "single", inset: { x: 4, y: 2 }, masked: false });
      expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
    });

    it("leaves the switch and the lettering alone", async () => {
      const { store, user } = renderUI(<FramePanel />);
      store.setFrameEnabled(true);
      store.setTextBlock("title", "Harbor");
      store.setBorderStyle("heavy");

      await user.click(screen.getByRole("button", { name: "Reset" }));

      expect(store.getState().plate.frame.enabled).toBe(true);
      expect(store.getState().plate.title.text).toBe("Harbor");
    });

    it("goes back to the New Documents frame, not the built-in one", async () => {
      const { store, user } = renderUI(<FramePanel />);
      const { prefs } = store.getState();
      store.applySettings({
        ...prefs,
        newDocument: {
          ...prefs.newDocument,
          frame: { ...prefs.newDocument.frame, border: "round" },
        },
      });
      store.setFrameEnabled(true);

      await user.click(screen.getByRole("button", { name: "Reset" }));

      expect(store.getState().plate.frame.border).toBe("round");
    });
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
