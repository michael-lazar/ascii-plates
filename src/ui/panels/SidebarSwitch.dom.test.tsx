import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUI } from "@/test/utils";
import { Sidebar } from "@/ui/panels/Sidebar";
import { SidebarSwitch } from "@/ui/panels/SidebarSwitch";
import { ToolOptions } from "@/ui/ToolOptions";

function sidebarSwitch(): HTMLElement {
  return screen.getByRole("button", { name: /the sidebar$/ });
}

describe("SidebarSwitch", () => {
  it("is a strip named for the move, with the key", () => {
    renderUI(<SidebarSwitch />);

    expect(sidebarSwitch()).toHaveClass("sidebar-switch");
    expect(sidebarSwitch()).toHaveAccessibleName("Collapse the sidebar");
    expect(sidebarSwitch().title).toBe("Collapse the sidebar (Ctrl+.)");
    expect(sidebarSwitch()).toHaveAttribute("data-shortcut", "Accel+.");
    expect(sidebarSwitch()).not.toHaveAttribute("aria-pressed");
  });

  it("collapses the sidebar and expands it again, turning its chevron", async () => {
    const { user, store } = renderUI(<SidebarSwitch />);
    const expandedPath = sidebarSwitch().querySelector("path")?.getAttribute("d");

    await user.click(sidebarSwitch());

    expect(store.getState().sidebarCollapsed).toBe(true);
    expect(sidebarSwitch()).toHaveAccessibleName("Expand the sidebar");
    expect(sidebarSwitch().title).toBe("Expand the sidebar (Ctrl+.)");
    expect(sidebarSwitch().querySelector("path")?.getAttribute("d")).not.toBe(expandedPath);

    await user.click(sidebarSwitch());
    expect(store.getState().sidebarCollapsed).toBe(false);
  });

  it("heads the sidebar's column, outside the box that scrolls", () => {
    renderUI(<Sidebar />);

    const column = sidebarSwitch().parentElement as HTMLElement;
    expect(column).toHaveClass("sidebar-column");
    expect(column.firstElementChild).toBe(sidebarSwitch());
    expect(document.querySelector(".sidebar")?.contains(sidebarSwitch())).toBe(false);
  });

  it("is not on the options bar, which ends at its last option", () => {
    renderUI(<ToolOptions />);

    expect(screen.queryByRole("button", { name: /the sidebar$/ })).toBeNull();
    expect(document.querySelector(".tool-options-end")).toBeNull();
  });
});
