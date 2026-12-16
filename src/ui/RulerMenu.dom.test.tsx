import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderUI } from "@/test/utils";
import { RulerMenu } from "@/ui/RulerMenu";

const at = { x: 10, y: 10 };

describe("RulerMenu", () => {
  it("shows and hides the ruler marks, saying which it will do", async () => {
    const { store, user } = renderUI(<RulerMenu index={null} at={at} onClose={vi.fn()} />);
    expect(store.getState().prefs.showRulerMarks).toBe(true);

    await user.click(screen.getByRole("menuitem", { name: "Hide Ruler Marks" }));
    expect(store.getState().prefs.showRulerMarks).toBe(false);
    expect(screen.getByRole("menuitem", { name: "Show Ruler Marks" })).toBeInTheDocument();
  });

  it("clears the marks, and only once there are some", async () => {
    const { store, user } = renderUI(<RulerMenu index={null} at={at} onClose={vi.fn()} />);
    expect(screen.getByRole("menuitem", { name: "Clear Ruler Marks" })).toBeDisabled();

    store.setRulerMarks("Add mark", [{ axis: "x", kind: "mark", at: 4 }]);
    await user.click(await screen.findByRole("menuitem", { name: "Clear Ruler Marks" }));
    expect(store.getState().plate.rulerMarks).toHaveLength(0);
  });
});
