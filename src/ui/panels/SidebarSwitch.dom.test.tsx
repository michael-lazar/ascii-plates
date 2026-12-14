import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUI } from "@/test/utils";
import { SidebarSwitch } from "@/ui/panels/SidebarSwitch";
import { ToolOptions } from "@/ui/ToolOptions";

function sidebarTab(): HTMLElement {
  return screen.getByRole("button", { name: /the sidebar$/ });
}

describe("SidebarSwitch", () => {
  it("is a tab named for the move, with the key", () => {
    renderUI(<SidebarSwitch />);

    expect(sidebarTab()).toHaveClass("sidebar-tab");
    expect(sidebarTab()).toHaveAccessibleName("Collapse the sidebar");
    expect(sidebarTab().title).toBe("Collapse the sidebar (Ctrl+.)");
    expect(sidebarTab()).toHaveAttribute("data-shortcut", "Accel+.");
    expect(sidebarTab()).not.toHaveAttribute("aria-pressed");
  });

  it("collapses the sidebar and expands it again, turning its chevron", async () => {
    const { user, store } = renderUI(<SidebarSwitch />);
    const expandedPath = sidebarTab().querySelector("path")?.getAttribute("d");

    await user.click(sidebarTab());

    expect(store.getState().sidebarCollapsed).toBe(true);
    expect(sidebarTab()).toHaveAccessibleName("Expand the sidebar");
    expect(sidebarTab().title).toBe("Expand the sidebar (Ctrl+.)");
    expect(sidebarTab().querySelector("path")?.getAttribute("d")).not.toBe(expandedPath);

    await user.click(sidebarTab());
    expect(store.getState().sidebarCollapsed).toBe(false);
  });

  it("is not on the options bar, which ends at its last option", () => {
    renderUI(<ToolOptions />);

    expect(screen.queryByRole("button", { name: /the sidebar$/ })).toBeNull();
    expect(document.querySelector(".tool-options-end")).toBeNull();
  });
});
