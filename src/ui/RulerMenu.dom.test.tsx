import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderUI } from "@/test/utils";
import { RulerMenu } from "@/ui/RulerMenu";

const at = { x: 10, y: 10 };

describe("RulerMenu", () => {
  it("shows and hides the ruler marks, ticked while they are shown", async () => {
    const { store, user } = renderUI(<RulerMenu index={null} at={at} onClose={vi.fn()} />);
    expect(store.getState().prefs.showRulerMarks).toBe(true);

    const item = screen.getByRole("menuitemcheckbox", { name: "Show Marks" });
    expect(item).toHaveAttribute("aria-checked", "true");

    await user.click(item);
    expect(store.getState().prefs.showRulerMarks).toBe(false);
    expect(screen.getByRole("menuitemcheckbox", { name: "Show Marks" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("clears the marks, and only once there are some", async () => {
    const { store, user } = renderUI(<RulerMenu index={null} at={at} onClose={vi.fn()} />);
    expect(screen.getByRole("menuitem", { name: "Clear All Marks" })).toBeDisabled();

    store.setRulerMarks("Add mark", [{ axis: "x", kind: "mark", at: 4 }]);
    await user.click(await screen.findByRole("menuitem", { name: "Clear All Marks" }));
    expect(store.getState().plate.rulerMarks).toHaveLength(0);
  });
});
