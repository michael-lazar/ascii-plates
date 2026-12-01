import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUI } from "@/test/utils";
import { ToolBar } from "@/ui/ToolBar";

function sidebarSwitch(): HTMLElement {
  return screen.getByRole("button", { name: "Sidebar" });
}

describe("SidebarSwitch", () => {
  it("stands last among the view switches at the foot of the tool column", () => {
    renderUI(<ToolBar />);

    const column = document.querySelector(".toolbar-toggles") as HTMLElement;
    const switches = within(column).getAllByRole("button");
    expect(switches.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Grid",
      "Guides",
      "Reference image",
      "Preview",
      "Sidebar",
    ]);
    expect(sidebarSwitch().className).toContain("view-toggle");
  });

  it("is down while the sidebar is expanded, and says what a press would do", () => {
    renderUI(<ToolBar />);

    expect(sidebarSwitch()).toHaveAttribute("aria-pressed", "true");
    expect(sidebarSwitch().title).toBe("Sidebar (Ctrl+.) — Collapse the sidebar");
    expect(sidebarSwitch()).toHaveAttribute("data-shortcut", "Accel+.");
  });

  it("collapses the sidebar and expands it again, under the one name", async () => {
    const { user, store } = renderUI(<ToolBar />);

    await user.click(sidebarSwitch());

    expect(store.getState().sidebarCollapsed).toBe(true);
    expect(sidebarSwitch()).toHaveAttribute("aria-pressed", "false");
    expect(sidebarSwitch().title).toMatch(/Expand the sidebar$/);

    await user.click(sidebarSwitch());
    expect(store.getState().sidebarCollapsed).toBe(false);
  });

  it("stays in the column whichever tool is chosen", () => {
    const { store } = renderUI(<ToolBar />);

    store.setTool("select");

    expect(sidebarSwitch()).toBeInTheDocument();
  });
});
