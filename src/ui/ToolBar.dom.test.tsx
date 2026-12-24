import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ATTR_BOLD, ATTR_ITALIC, setCell } from "@/core/grid";
import { activeLayer } from "@/core/plate";
import { rectSelection } from "@/core/selection";
import { ATTRS, NUMBERED_TOOLS, SHOWN_TOOLS } from "@/state/types";
import { installDesktopBridge, renderUI } from "@/test/utils";
import { ToolBar } from "@/ui/ToolBar";

// TEMPORARY, with iconPreview.tsx: the app opens on the Fluent picks while
// they are judged, and these tests are about the shipped icons.
vi.mock("@/ui/iconPreview", () => ({
  useIconPreview: () => ({
    tool: (_: unknown, shipped: unknown) => shipped,
    attr: (_: unknown, shipped: unknown) => shipped,
    view: (_: unknown, shipped: unknown) => shipped,
  }),
}));

/** The view toggles under the tools, in the order they are shown. */
const VIEW_TOGGLES = ["Cell grid", "Guides", "Reference image", "Preview window"];

describe("ToolBar", () => {
  it("offers a button for every tool, style and view toggle, and nothing else", () => {
    const { store } = renderUI(<ToolBar />);
    const count = SHOWN_TOOLS.length + ATTRS.length + VIEW_TOGGLES.length;
    expect(screen.getAllByRole("button")).toHaveLength(count);

    // The shape style and the nib live on the options bar now. The column
    // holding them was what made it shuffle as tools were switched.
    store.setTool("box");
    expect(screen.getAllByRole("button")).toHaveLength(count);
    store.setTool("brush");
    expect(screen.getAllByRole("button")).toHaveLength(count);
  });

  it("draws every tool, rather than borrowing a font glyph", () => {
    const { container } = renderUI(<ToolBar />);

    const buttons = container.querySelectorAll(".tool-button");
    expect(buttons).toHaveLength(SHOWN_TOOLS.length + ATTRS.length + VIEW_TOGGLES.length);
    for (const button of buttons) {
      // An inline SVG, and nothing else: a glyph would depend on the
      // machine having a font that covers it.
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.textContent).toBe("");
    }
  });

  it("fits the canvas to the window on a double-click of the Pan tool, and only that tool", async () => {
    const { store, user } = renderUI(<ToolBar />);
    const before = store.getState().viewRequest.id;

    await user.dblClick(screen.getByRole("button", { name: "Select" }));
    expect(store.getState().viewRequest.id).toBe(before);

    await user.dblClick(screen.getByRole("button", { name: "Pan" }));
    expect(store.getState().tool).toBe("pan");
    expect(store.getState().viewRequest).toMatchObject({ kind: "fit", id: before + 1 });
  });

  it("names each tool for a screen reader, since the icon says nothing", () => {
    renderUI(<ToolBar />);

    for (const tool of SHOWN_TOOLS) {
      expect(screen.getByRole("button", { name: tool.name })).toBeInTheDocument();
    }
  });

  it("gives the hidden tools no button", () => {
    renderUI(<ToolBar />);
    expect(screen.queryByRole("button", { name: "Spline" })).toBeNull();
  });

  it("draws every icon on the grid it was authored on", () => {
    const { container } = renderUI(<ToolBar />);

    // Pixel art has to land on whole pixels. A viewBox off the 16 grid, or
    // a renderer free to smooth, and the keyline goes soft.
    for (const svg of container.querySelectorAll(".tool-button svg")) {
      expect(svg.getAttribute("viewBox")).toBe("0 0 16 16");
      expect(svg.getAttribute("shape-rendering")).toBe("crispEdges");
      expect(svg.getAttribute("width")).toBe("16");
    }
  });

  it("gives each tool its own silhouette, not just its own detail", () => {
    const { container } = renderUI(<ToolBar />);

    // The set this replaced was one stroke weight in one colour, so the
    // only thing separating two tools was their interior detail. Every
    // icon here has to differ in the pixels themselves.
    const drawn = [...container.querySelectorAll(".tool-button svg")].map((svg) => svg.innerHTML);
    expect(new Set(drawn).size).toBe(SHOWN_TOOLS.length + ATTRS.length + VIEW_TOGGLES.length);
  });

  it("marks the active tool as pressed, and only that one", () => {
    const { store } = renderUI(<ToolBar />);
    const pressed = () =>
      screen
        .getAllByRole("button")
        .filter(
          (button) =>
            button.getAttribute("aria-pressed") === "true" &&
            !button.classList.contains("view-toggle") &&
            !button.classList.contains("attr-toggle"),
        );

    // "type" is the tool a fresh document opens with.
    expect(pressed()).toHaveLength(1);
    expect(store.getState().tool).toBe("type");

    store.setTool("brush");
    expect(pressed()).toHaveLength(1);
  });

  describe("the style toggles", () => {
    it("sit between the tools and the view toggles, two by two", () => {
      const { container } = renderUI(<ToolBar />);
      const block = container.querySelector(".toolbar-attrs")!;
      expect(
        [...block.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")),
      ).toEqual(["Bold", "Italic", "Underline", "Strikethrough", "Blink", "Reverse"]);
      const children = [...container.querySelector(".toolbar")!.children].map((c) => c.className);
      expect(children).toEqual([
        "toolbar-group",
        "toolbar-separator",
        "toolbar-attrs",
        "toolbar-separator",
        "toolbar-toggles",
      ]);
    });

    it("show the brush's styles, and flip them independently", async () => {
      const { store, user } = renderUI(<ToolBar />);
      const bold = screen.getByRole("button", { name: "Bold" });
      const italic = screen.getByRole("button", { name: "Italic" });
      expect(bold).toHaveAttribute("aria-pressed", "false");

      await user.click(bold);
      await user.click(italic);
      expect(store.getState().brush.attrs).toBe(ATTR_BOLD | ATTR_ITALIC);
      expect(bold).toHaveAttribute("aria-pressed", "true");

      await user.click(bold);
      expect(store.getState().brush.attrs).toBe(ATTR_ITALIC);
      expect(bold).toHaveAttribute("aria-pressed", "false");
    });

    it("set the style on a selection as one undo step", async () => {
      const { store, user } = renderUI(<ToolBar />);
      const grid = activeLayer(store.getState().plate).grid;
      setCell(grid, 1, 1, { char: "a", fg: 1, bg: 2 });
      setCell(grid, 2, 1, { char: "b", fg: 1, bg: 2, attrs: ATTR_BOLD });
      store.setSelection(
        rectSelection({ x: 1, y: 1, width: 2, height: 1 }, grid.width, grid.height),
      );

      await user.click(screen.getByRole("button", { name: "Bold" }));
      expect(grid.attrs[grid.width + 1]).toBe(ATTR_BOLD);
      expect(grid.attrs[grid.width + 2]).toBe(ATTR_BOLD);

      store.undo();
      expect(grid.attrs[grid.width + 1]).toBe(0);
      expect(grid.attrs[grid.width + 2]).toBe(ATTR_BOLD);
    });

    it("name the accelerator in each tooltip", () => {
      renderUI(<ToolBar />);
      expect(screen.getByRole("button", { name: "Bold" }).getAttribute("title")).toMatch(/\+B\)/);
      expect(screen.getByRole("button", { name: "Strikethrough" }).getAttribute("title")).toMatch(
        /\+Shift\+X\)/,
      );
    });
  });

  describe("the view toggles", () => {
    it("sit under the tools, after a groove, in a column of their own", () => {
      const { container } = renderUI(<ToolBar />);
      expect(container.querySelectorAll(".toolbar-group")).toHaveLength(1);
      expect(container.querySelector(".toolbar-group")!.querySelectorAll("button")).toHaveLength(
        SHOWN_TOOLS.length,
      );
      const column = container.querySelector(".toolbar-toggles")!;
      expect(
        [...column.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")),
      ).toEqual(VIEW_TOGGLES);
      expect(container.querySelector(".toolbar-separator")).not.toBeNull();
    });

    it("leave the splines, the ruler marks and the layer mask to the menus and their keys", () => {
      renderUI(<ToolBar />);
      for (const name of ["Splines", "Ruler marks", "Layer mask"]) {
        expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
      }
    });

    it("choose the guides' division from the Guides button's right-click", async () => {
      const { store, user } = renderUI(<ToolBar />);
      const guides = screen.getByRole("button", { name: "Guides" });
      expect(guides).toHaveAttribute("aria-haspopup", "menu");
      expect(guides.getAttribute("title")).toMatch(/Right-click for options\.$/);

      await user.pointer({ keys: "[MouseRight]", target: guides });
      const menu = screen.getByRole("menu", { name: "Guides menu" });
      expect(
        [...menu.querySelectorAll("button")].map((b) => [
          b.textContent,
          b.getAttribute("aria-checked"),
        ]),
      ).toEqual([
        ["Show Composition Guides", "false"],
        ["Grid (2 × 2)", "false"],
        ["Grid (3 × 3)", "true"],
        ["Grid (4 × 4)", "false"],
        ["Grid (5 × 5)", "false"],
      ]);
      // The menu holds the focus, so no item is lit until the pointer or an arrow reaches it.
      expect(menu).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(
        screen.getByRole("menuitemcheckbox", { name: "Show Composition Guides" }),
      ).toHaveFocus();
      await user.keyboard("{Escape}");
      await user.pointer({ keys: "[MouseRight]", target: guides });

      await user.click(screen.getByRole("menuitemradio", { name: "Grid (5 × 5)" }));
      expect(store.getState().prefs).toMatchObject({ guideDivisions: 5, showGuides: true });
      expect(screen.queryByRole("menu", { name: "Guides menu" })).not.toBeInTheDocument();

      await user.pointer({ keys: "[MouseRight]", target: guides });
      await user.click(screen.getByRole("menuitemcheckbox", { name: "Show Composition Guides" }));
      expect(store.getState().prefs.showGuides).toBe(false);
    });

    it("give no other switch a menu", () => {
      renderUI(<ToolBar />);
      for (const name of ["Cell grid", "Reference image", "Preview window"]) {
        expect(screen.getByRole("button", { name })).not.toHaveAttribute("aria-haspopup");
      }
    });

    it("show each switch's state, and flip it", async () => {
      const { store, user } = renderUI(<ToolBar />);
      const grid = screen.getByRole("button", { name: "Cell grid" });
      const guides = screen.getByRole("button", { name: "Guides" });

      // Both start off.
      expect(grid).toHaveAttribute("aria-pressed", "false");
      expect(guides).toHaveAttribute("aria-pressed", "false");

      await user.click(grid);
      expect(store.getState().prefs.showGrid).toBe(true);
      expect(grid).toHaveAttribute("aria-pressed", "true");

      await user.click(guides);
      expect(store.getState().prefs.showGuides).toBe(true);
      expect(guides).toHaveAttribute("aria-pressed", "true");
    });

    it("leave the active tool alone", async () => {
      const { store, user } = renderUI(<ToolBar />);
      store.setTool("brush");

      await user.click(screen.getByRole("button", { name: "Cell grid" }));

      expect(store.getState().tool).toBe("brush");
    });
  });

  it("selects the tool that was clicked", async () => {
    const { store, user } = renderUI(<ToolBar />);

    for (const tool of SHOWN_TOOLS) {
      const button = screen.getByTitle(new RegExp(`^${tool.name}( \\(|$)`));
      await user.click(button);
      expect(store.getState().tool).toBe(tool.id);
      expect(button).toHaveAttribute("aria-pressed", "true");
    }
  });

  it("names only the tool and its shortcut in each tooltip", () => {
    renderUI(<ToolBar />);
    SHOWN_TOOLS.forEach((tool, index) => {
      // Only the first few have a number; Ctrl+9 is Fit to Window. In a
      // browser it takes Alt as well, since Safari keeps Cmd+1 to Cmd+9.
      const title = index < NUMBERED_TOOLS ? `${tool.name} (Ctrl+Alt+${index + 1})` : tool.name;
      expect(screen.getByRole("button", { name: tool.name })).toHaveAttribute("title", title);
    });
  });

  it("names the desktop's number keys on the desktop", () => {
    installDesktopBridge();
    renderUI(<ToolBar />);

    expect(screen.getByTitle(/^Brush \(/)).toHaveAttribute(
      "title",
      expect.stringContaining("(Ctrl+2)"),
    );
  });

  it("offers a pan tool that claims no shortcut at all", () => {
    renderUI(<ToolBar />);

    // No number, since Ctrl+10 cannot be typed, and no letter, since the
    // tools have none.
    const pan = screen.getByRole("button", { name: "Pan" });
    expect(pan.getAttribute("title")).not.toContain("(");
  });
});
