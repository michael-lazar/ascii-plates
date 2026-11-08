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
const sizes = () => within(screen.getByRole("group", { name: "Size" }));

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
        expect(screen.getByRole("group", { name: "Size" })).toBeInTheDocument();
      }

      for (const tool of ["type", "fill", "select", "dropper", "stamp", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Size" })).toBeNull();
      }
    });

    it("goes away for a filled shape, which has no stroke to widen", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("ellipse");
      expect(screen.getByRole("group", { name: "Size" })).toBeInTheDocument();

      store.setShapeStyle("fill");
      expect(screen.queryByRole("group", { name: "Size" })).toBeNull();
    });

    it("offers the ladder, and nothing to type into", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const buttons = sizes().getAllByRole("button");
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
        await user.click(sizes().getByRole("button", { name: `Size ${size}` }));
        expect(store.getState().toolSize).toBe(size);

        const pressed = sizes()
          .getAllByRole("button")
          .filter((button) => button.getAttribute("aria-pressed") === "true");
        expect(pressed).toHaveLength(1);
        expect(pressed[0]).toHaveAccessibleName(`Size ${size}`);
      }
    });

    it("counts the cells in the tooltip, where it is not in the way", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      expect(sizes().getByRole("button", { name: "Size 1" })).toHaveAttribute(
        "title",
        expect.stringContaining("1 cell across"),
      );
      expect(sizes().getByRole("button", { name: "Size 8" })).toHaveAttribute(
        "title",
        expect.stringContaining("8 cells across"),
      );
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
      expect(segments()).toEqual(["writes-label", "size-label"]);

      store.setTool("box");
      expect(segments()).toEqual(["writes-label", "style-label", "size-label"]);

      // Filling the shape takes Size away, and takes nothing with it:
      // Writes and Style are where they were.
      store.setShapeStyle("fill");
      expect(segments()).toEqual(["writes-label", "style-label"]);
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
