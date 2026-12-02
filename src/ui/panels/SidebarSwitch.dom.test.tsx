import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUI } from "@/test/utils";
import { ToolOptions } from "@/ui/ToolOptions";

function sidebarSwitch(): HTMLElement {
  return screen.getByRole("button", { name: "Sidebar" });
}

describe("SidebarSwitch", () => {
  it("ends the options bar, past the tool's own options and after a rule", () => {
    renderUI(<ToolOptions />);

    const options = screen.getByRole("region", { name: "Tool options" });
    expect(options.contains(sidebarSwitch())).toBe(false);
    const end = options.nextElementSibling as HTMLElement;
    expect(end.contains(sidebarSwitch())).toBe(true);
    expect(sidebarSwitch().previousElementSibling?.className).toContain("tool-options-rule");
  });

  it("is down while the sidebar is expanded, and says what a press would do", () => {
    renderUI(<ToolOptions />);

    expect(sidebarSwitch()).toHaveAttribute("aria-pressed", "true");
    expect(sidebarSwitch().title).toBe("Sidebar (Ctrl+.) — Collapse the sidebar");
    expect(sidebarSwitch()).toHaveAttribute("data-shortcut", "Accel+.");
  });

  it("collapses the sidebar and expands it again, under the one name", async () => {
    const { user, store } = renderUI(<ToolOptions />);

    await user.click(sidebarSwitch());

    expect(store.getState().sidebarCollapsed).toBe(true);
    expect(sidebarSwitch()).toHaveAttribute("aria-pressed", "false");
    expect(sidebarSwitch().title).toMatch(/Expand the sidebar$/);

    await user.click(sidebarSwitch());
    expect(store.getState().sidebarCollapsed).toBe(false);
  });

  it("stays on the bar whichever tool is chosen", () => {
    const { store } = renderUI(<ToolOptions />);

    store.setTool("select");

    expect(sidebarSwitch()).toBeInTheDocument();
  });
});
