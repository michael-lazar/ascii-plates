import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TOOL_SIZES } from "@/core/nib";
import type { ToolId } from "@/state/types";
import { renderUI } from "@/test/utils";
import { ToolOptions } from "@/ui/ToolOptions";

/** The segments on the bar, left to right, by the group each one labels. */
function segments(): string[] {
  return screen.getAllByRole("group").map((group) => group.getAttribute("aria-labelledby") ?? "");
}

const writes = () => within(screen.getByRole("group", { name: "Writes" }));
const nib = () => within(screen.getByRole("group", { name: "Nib" }));

/** The size half of the Nib segment: the ladder, not the three shapes. */
const sizeButtons = () =>
  nib()
    .getAllByRole("button")
    .filter((button) => /^Size /.test(button.getAttribute("aria-label") ?? ""));

/** The shape half of it. */
const shapeButtons = () =>
  nib()
    .getAllByRole("button")
    .filter((button) => / nib$/.test(button.getAttribute("aria-label") ?? ""));

describe("ToolOptions", () => {
  it("names the live tool, whether or not it has any options", () => {
    const { store } = renderUI(<ToolOptions />);

    store.setTool("brush");
    expect(screen.getByText("Brush")).toBeInTheDocument();

    // Pan has nothing to set, and still says what it is: the bar is one
    // height always, so the canvas below it never moves.
    store.setTool("pan");
    expect(screen.getByText("Pan")).toBeInTheDocument();
    expect(screen.queryAllByRole("group")).toHaveLength(0);
  });

  describe("writes", () => {
    it("offers the channels the tool will actually consult", () => {
      const { store } = renderUI(<ToolOptions />);

      store.setTool("brush");
      expect(
        writes()
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Char", "Fg", "Bg"]);

      // Type writes whatever the keyboard sent, so the character is not a
      // choice -- only the two colours are.
      store.setTool("type");
      expect(
        writes()
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Fg", "Bg"]);

      // Erase clears a cell outright and never looks at the flags.
      for (const tool of ["erase", "stamp", "select", "dropper", "crop", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Writes" })).toBeNull();
      }
    });

    it("toggles a channel, and shows which ones are on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      expect(store.getState().apply).toEqual({ char: true, fg: true, bg: true });
      for (const button of writes().getAllByRole("button")) {
        expect(button).toHaveAttribute("aria-pressed", "true");
      }

      await user.click(writes().getByRole("button", { name: "Char" }));
      expect(store.getState().apply.char).toBe(false);
      expect(writes().getByRole("button", { name: "Char" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      await user.click(writes().getByRole("button", { name: "Char" }));
      expect(store.getState().apply.char).toBe(true);
    });

    it("refuses to turn off the last channel, so a paint always writes something", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      await user.click(writes().getByRole("button", { name: "Char" }));
      await user.click(writes().getByRole("button", { name: "Fg" }));
      expect(store.getState().apply).toEqual({ char: false, fg: false, bg: true });

      // The guard in the store holds, and the button stays in step with it.
      await user.click(writes().getByRole("button", { name: "Bg" }));
      expect(store.getState().apply.bg).toBe(true);
      expect(writes().getByRole("button", { name: "Bg" })).toHaveAttribute("aria-pressed", "true");
    });
  });

  describe("shape style", () => {
    it("stays out of the way until a shape tool is picked", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");
      expect(screen.queryByRole("button", { name: "Shape outline" })).toBeNull();

      store.setTool("box");
      expect(screen.getByRole("button", { name: "Shape outline" })).toBeInTheDocument();

      store.setTool("ellipse");
      expect(screen.getByRole("button", { name: "Shape fill" })).toBeInTheDocument();

      store.setTool("brush");
      expect(screen.queryByRole("button", { name: "Shape outline" })).toBeNull();
    });

    it("switches the style, and shows which one is on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("box");

      const outline = screen.getByRole("button", { name: "Shape outline" });
      const fill = screen.getByRole("button", { name: "Shape fill" });
      expect(outline).toHaveAttribute("aria-pressed", "true");

      await user.click(fill);
      expect(store.getState().shapeStyle).toBe("fill");
      expect(fill).toHaveAttribute("aria-pressed", "true");
      expect(outline).toHaveAttribute("aria-pressed", "false");
    });

    it("draws the styles rather than naming them", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("box");

      for (const name of ["Shape outline", "Shape fill"]) {
        const button = screen.getByRole("button", { name });
        expect(button.querySelector("svg")).not.toBeNull();
        expect(button.textContent).toBe("");
      }
    });
  });

  describe("size", () => {
    it("appears for the tools that draw a stroke, and not for the others", () => {
      const { store } = renderUI(<ToolOptions />);

      for (const tool of ["brush", "erase", "line", "box", "ellipse"] as const) {
        store.setTool(tool);
        expect(screen.getByRole("group", { name: "Nib" })).toBeInTheDocument();
      }

      for (const tool of ["type", "fill", "select", "dropper", "stamp", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Nib" })).toBeNull();
      }
    });

    it("goes away for a filled shape, which has no stroke to widen", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("ellipse");
      expect(screen.getByRole("group", { name: "Nib" })).toBeInTheDocument();

      store.setShapeStyle("fill");
      expect(screen.queryByRole("group", { name: "Nib" })).toBeNull();
    });

    it("offers the ladder, and nothing to type into", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const buttons = sizeButtons();
      expect(buttons).toHaveLength(TOOL_SIZES.length);
      buttons.forEach((button, index) => {
        expect(button).toHaveAccessibleName(`Size ${TOOL_SIZES[index]}`);
        // Drawn, not numbered: the mark is the whole of the button.
        expect(button.textContent).toBe("");
      });
      expect(screen.queryByRole("spinbutton")).toBeNull();
      expect(screen.queryByRole("textbox")).toBeNull();
    });

    it("sets the size that was pressed, and marks it", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");
      expect(store.getState().toolSize).toBe(1);

      for (const size of TOOL_SIZES) {
        await user.click(nib().getByRole("button", { name: `Size ${size}` }));
        expect(store.getState().toolSize).toBe(size);

        const pressed = sizeButtons().filter(
          (button) => button.getAttribute("aria-pressed") === "true",
        );
        expect(pressed).toHaveLength(1);
        expect(pressed[0]).toHaveAccessibleName(`Size ${size}`);
      }
    });

    it("counts the cells in the tooltip, where it is not in the way", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      expect(nib().getByRole("button", { name: "Size 1" })).toHaveAttribute(
        "title",
        expect.stringContaining("1 cell across"),
      );
      expect(nib().getByRole("button", { name: "Size 8" })).toHaveAttribute(
        "title",
        expect.stringContaining("8 cells across"),
      );
    });
  });

  describe("nib shape", () => {
    /** The path a size button draws its mark with. */
    const markPath = (size: number) =>
      nib()
        .getByRole("button", { name: `Size ${size}` })
        .querySelector("path")
        ?.getAttribute("d");

    it("offers the three shapes, drawn rather than named", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      expect(shapeButtons().map((button) => button.getAttribute("aria-label"))).toEqual([
        "Square nib",
        "Round nib",
        "Cross nib",
      ]);
      for (const button of shapeButtons()) {
        expect(button.querySelector("svg")).not.toBeNull();
        expect(button.textContent).toBe("");
      }
    });

    it("sets the shape that was pressed, and marks it", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");
      expect(store.getState().nibShape).toBe("square");

      for (const [name, shape] of [
        ["Round nib", "round"],
        ["Cross nib", "cross"],
        ["Square nib", "square"],
      ] as const) {
        await user.click(nib().getByRole("button", { name }));
        expect(store.getState().nibShape).toBe(shape);

        const pressed = shapeButtons().filter(
          (button) => button.getAttribute("aria-pressed") === "true",
        );
        expect(pressed).toHaveLength(1);
        expect(pressed[0]).toHaveAccessibleName(name);
      }
    });

    /**
     * The point of the whole arrangement: a size button is the nib, so it
     * has to be redrawn when the nib changes shape.
     */
    it("redraws the ladder in the shape that is chosen", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const square = markPath(8);
      await user.click(nib().getByRole("button", { name: "Round nib" }));
      expect(markPath(8)).not.toBe(square);

      await user.click(nib().getByRole("button", { name: "Cross nib" }));
      expect(markPath(8)).not.toBe(square);
      expect(markPath(8)).not.toBe(markPath(5));
    });

    /**
     * And the other half of the point: where the nib cannot differ, the
     * mark must not pretend it does. One cell is one cell in all three.
     */
    it("draws the same mark where the shapes come to the same cells", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const square = markPath(1);
      for (const name of ["Round nib", "Cross nib"]) {
        await user.click(nib().getByRole("button", { name }));
        expect(markPath(1)).toBe(square);
      }
    });
  });

  describe("paste", () => {
    it("rides with the tools whose business is a block of cells", () => {
      const { store } = renderUI(<ToolOptions />);

      for (const tool of ["stamp", "select", "lasso"] as const) {
        store.setTool(tool);
        expect(screen.getByRole("group", { name: "Paste" })).toBeInTheDocument();
      }

      // A stroke is not a block, so the drawing tools say nothing about it.
      for (const tool of ["brush", "line", "box", "erase", "type", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Paste" })).toBeNull();
      }
    });

    it("sets the mode the Edit menu sets, and shows which one is on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("stamp");
      const paste = () => within(screen.getByRole("group", { name: "Paste" }));

      expect(paste().getByRole("button", { name: "Paste transparent" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await user.click(paste().getByRole("button", { name: "Paste over" }));
      expect(store.getState().prefs.pasteMode).toBe("over");
      expect(paste().getByRole("button", { name: "Paste over" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(paste().getByRole("button", { name: "Paste transparent" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      // One preference, wherever it is set from.
      store.setPasteMode("under");
      expect(paste().getByRole("button", { name: "Paste under" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
  });

  describe("commands", () => {
    it("carries the selection commands on the selection tools", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("select");

      // Nothing selected, so there is nothing to drop -- but the button
      // holds its place, because a control that comes and goes is the
      // thing this bar exists to stop.
      expect(screen.getByRole("button", { name: "None" })).toBeDisabled();

      await user.click(screen.getByRole("button", { name: "All" }));
      expect(store.getState().selection).not.toBeNull();
      expect(screen.getByRole("button", { name: "None" })).toBeEnabled();

      await user.click(screen.getByRole("button", { name: "None" }));
      expect(store.getState().selection).toBeNull();
    });

    it("offers Apply only while a crop has been dragged out", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("crop");
      expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();

      store.set({ drag: { kind: "crop", from: { x: 1, y: 1 }, to: { x: 4, y: 4 } } });
      expect(screen.getByRole("button", { name: "Apply" })).toBeEnabled();
    });

    it("puts the plate back in view from the pan tool", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("pan");

      await user.click(screen.getByRole("button", { name: "Fit" }));
      expect(store.getState().viewRequest).toMatchObject({ kind: "fit" });

      await user.click(screen.getByRole("button", { name: "Center" }));
      expect(store.getState().viewRequest).toMatchObject({ kind: "center" });

      // Each press is its own request, even when it repeats the last one.
      const id = store.getState().viewRequest.id;
      await user.click(screen.getByRole("button", { name: "Center" }));
      expect(store.getState().viewRequest.id).toBe(id + 1);
    });

    it("leaves the drawing tools without any", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of ["brush", "line", "box", "fill", "erase", "type", "dropper"] as const) {
        store.setTool(tool);
        for (const name of ["All", "None", "Apply", "Fit", "Center"]) {
          expect(screen.queryByRole("button", { name })).toBeNull();
        }
      }
    });
  });

  describe("the order of the segments", () => {
    /**
     * The whole point of the bar: a control's place must not depend on
     * another control's value. The steady segments come first and the
     * conditional ones trail, so a vanishing segment has nothing after it
     * to drag along.
     */
    it("keeps the conditional segments at the end", () => {
      const { store } = renderUI(<ToolOptions />);

      store.setTool("brush");
      expect(segments()).toEqual(["writes-label", "nib-label"]);

      store.setTool("box");
      expect(segments()).toEqual(["writes-label", "style-label", "nib-label"]);

      // Filling the shape takes Size away, and takes nothing with it:
      // Writes and Style are where they were.
      store.setShapeStyle("fill");
      expect(segments()).toEqual(["writes-label", "style-label"]);

      // Nothing about a selection is conditional, so its one segment
      // never moves at all.
      store.setTool("select");
      expect(segments()).toEqual(["paste-label"]);
    });

    it("captions every segment, so no control is left unnamed", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of ["brush", "box", "type", "erase"] as ToolId[]) {
        store.setTool(tool);
        for (const group of screen.queryAllByRole("group")) {
          expect(group).toHaveAccessibleName();
        }
      }
    });
  });
});
