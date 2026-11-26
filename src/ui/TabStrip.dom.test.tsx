import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { nextTab, TabStrip, tabSheetProps } from "@/ui/TabStrip";

type Tab = "sample" | "canvas" | "json";

const TABS = [
  { id: "sample", label: "Sample" },
  { id: "canvas", label: "Canvas" },
  { id: "json", label: "JSON" },
] as const;

function Strip() {
  const [tab, setTab] = useState<Tab>("sample");
  return (
    <>
      <button type="button">Before</button>
      <TabStrip tabs={TABS} selected={tab} onSelect={setTab} label="Preview" idPrefix="t" />
      <div {...tabSheetProps("t", tab)}>{tab}</div>
      <button type="button">After</button>
    </>
  );
}

describe("nextTab", () => {
  it("steps with Left and Right, wrapping at the ends", () => {
    expect(nextTab("ArrowRight", 0, 3)).toBe(1);
    expect(nextTab("ArrowRight", 2, 3)).toBe(0);
    expect(nextTab("ArrowLeft", 0, 3)).toBe(2);
  });

  it("leaves every other key alone", () => {
    expect(nextTab("Home", 1, 3)).toBeNull();
    expect(nextTab("ArrowDown", 1, 3)).toBeNull();
  });
});

describe("TabStrip", () => {
  it("opens the tab beside it with the arrows and takes the focus there", async () => {
    const user = userEvent.setup();
    render(<Strip />);

    screen.getByRole("tab", { name: "Sample" }).focus();
    await user.keyboard("{ArrowLeft}");

    expect(screen.getByRole("tab", { name: "JSON" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "JSON" })).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "JSON" })).toHaveTextContent("json");
  });

  it("is one tab stop, on the chosen tab", async () => {
    const user = userEvent.setup();
    render(<Strip />);
    await user.click(screen.getByRole("tab", { name: "Canvas" }));

    screen.getByRole("button", { name: "Before" }).focus();
    await user.tab();
    expect(screen.getByRole("tab", { name: "Canvas" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });
});
