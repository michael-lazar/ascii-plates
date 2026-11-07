import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MAX_TOOL_SIZE } from "@/core/nib";
import { TOOLS } from "@/state/types";
import { renderUI } from "@/test/utils";
import { ToolBar } from "@/ui/ToolBar";

describe("ToolBar", () => {
  it("offers a button for every tool", () => {
    renderUI(<ToolBar />);
    expect(screen.getAllByRole("button")).toHaveLength(TOOLS.length);
  });

  it("draws every tool, rather than borrowing a font glyph", () => {
    const { container } = renderUI(<ToolBar />);

    const buttons = container.querySelectorAll(".tool-button");
    expect(buttons).toHaveLength(TOOLS.length);
    for (const button of buttons) {
      // An inline SVG, and nothing else: a glyph would depend on the
      // machine having a font that covers it.
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.textContent).toBe("");
    }
  });

  it("names each tool for a screen reader, since the icon says nothing", () => {
    renderUI(<ToolBar />);

    for (const tool of TOOLS) {
      expect(screen.getByRole("button", { name: tool.name })).toBeInTheDocument();
    }
  });

  it("lets the icons take their colour from the button", () => {
    const { container } = renderUI(<ToolBar />);

    // Pressed tools invert, so a hard-coded stroke would vanish.
    for (const svg of container.querySelectorAll(".tool-button svg")) {
      expect(svg.getAttribute("stroke")).toBe("currentColor");
    }
  });

  it("marks the active tool as pressed, and only that one", () => {
    const { store } = renderUI(<ToolBar />);
    const pressed = () =>
      screen
        .getAllByRole("button")
        .filter((button) => button.getAttribute("aria-pressed") === "true");

    // "type" is the tool a fresh document opens with.
    expect(pressed()).toHaveLength(1);
    expect(store.getState().tool).toBe("type");

    store.setTool("brush");
    expect(pressed()).toHaveLength(1);
  });

  it("selects the tool that was clicked", async () => {
    const { store, user } = renderUI(<ToolBar />);

    for (const tool of TOOLS) {
      const button = screen.getByTitle(new RegExp(`^${tool.name} \\(`));
      await user.click(button);
      expect(store.getState().tool).toBe(tool.id);
      expect(button).toHaveAttribute("aria-pressed", "true");
    }
  });

  it("names the shortcut and the hint in each tooltip", () => {
    renderUI(<ToolBar />);
    TOOLS.forEach((tool, index) => {
      const title = screen.getByTitle(new RegExp(`^${tool.name} \\(`)).getAttribute("title") ?? "";
      expect(title).toContain(tool.key.toUpperCase());
      expect(title).toContain(tool.hint);
      // The accelerator is a single digit, so only the first nine have one.
      if (index < 9) expect(title).toContain(`Ctrl+${index + 1}`);
      else expect(title).not.toContain("Ctrl+");
    });
  });

  describe("shape style", () => {
    it("stays out of the way until a shape tool is picked", () => {
      const { store } = renderUI(<ToolBar />);
      expect(screen.queryByRole("button", { name: "Shape outline" })).toBeNull();

      store.setTool("box");
      expect(screen.getByRole("button", { name: "Shape outline" })).toBeInTheDocument();

      store.setTool("brush");
      expect(screen.queryByRole("button", { name: "Shape outline" })).toBeNull();
    });

    it("offers the same choice to both shape tools", () => {
      const { store } = renderUI(<ToolBar />);

      store.setTool("ellipse");
      expect(screen.getByRole("button", { name: "Shape fill" })).toBeInTheDocument();
    });

    it("switches the style, and shows which one is on", async () => {
      const { store, user } = renderUI(<ToolBar />);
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
      const { store, container } = renderUI(<ToolBar />);
      store.setTool("box");

      // Every tool, plus the two style options.
      const buttons = container.querySelectorAll(".tool-button");
      expect(buttons).toHaveLength(TOOLS.length + 2);
      for (const button of buttons) {
        expect(button.querySelector("svg")).not.toBeNull();
        expect(button.textContent).toBe("");
      }
    });
  });

  describe("tool size", () => {
    it("appears for the tools that draw a stroke, and not for the others", () => {
      const { store } = renderUI(<ToolBar />);
      // Type is the tool a fresh document opens with, and it has no stroke.
      expect(screen.queryByLabelText("Tool size")).toBeNull();

      for (const tool of ["brush", "erase", "line", "box", "ellipse"] as const) {
        store.setTool(tool);
        expect(screen.getByLabelText("Tool size")).toBeInTheDocument();
      }

      for (const tool of ["fill", "select", "dropper", "stamp", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByLabelText("Tool size")).toBeNull();
      }
    });

    it("goes away for a filled shape, which has no stroke to widen", () => {
      const { store } = renderUI(<ToolBar />);
      store.setTool("ellipse");
      expect(screen.getByLabelText("Tool size")).toBeInTheDocument();

      store.setShapeStyle("fill");
      expect(screen.queryByLabelText("Tool size")).toBeNull();
    });

    it("steps the nib up and down", async () => {
      const { store, user } = renderUI(<ToolBar />);
      store.setTool("brush");
      expect(screen.getByLabelText("Tool size")).toHaveTextContent("1");

      await user.click(screen.getByRole("button", { name: "Larger" }));
      await user.click(screen.getByRole("button", { name: "Larger" }));
      expect(store.getState().toolSize).toBe(3);
      expect(screen.getByLabelText("Tool size")).toHaveTextContent("3");

      await user.click(screen.getByRole("button", { name: "Smaller" }));
      expect(store.getState().toolSize).toBe(2);
    });

    it("stops at each end rather than offering a step that does nothing", () => {
      const { store } = renderUI(<ToolBar />);
      store.setTool("brush");
      expect(screen.getByRole("button", { name: "Smaller" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Larger" })).toBeEnabled();

      store.setToolSize(MAX_TOOL_SIZE);
      expect(screen.getByRole("button", { name: "Larger" })).toBeDisabled();
    });
  });

  it("offers a pan tool that does not claim an unreachable number", () => {
    renderUI(<ToolBar />);

    const pan = screen.getByTitle(/^Pan \(/);
    expect(pan.getAttribute("title")).toContain("H");
    expect(pan.getAttribute("title")).not.toContain("Ctrl+10");
  });
});
