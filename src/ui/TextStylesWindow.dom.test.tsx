import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createGrid } from "@/core/grid";
import { renderUI } from "@/test/utils";
import { useEditor, useStore } from "@/ui/hooks";
import { TextStylesWindow } from "@/ui/TextStylesWindow";

const styles = () => screen.getByRole("dialog", { name: "Text Styles" });
const field = () => within(styles()).getByRole("combobox", { name: "Text to style" });
const list = () => within(styles()).getByRole("listbox", { name: "Styles" });
const chosen = () => within(list()).getByRole("option", { selected: true });
/** What each row shows in its style. */
const samples = () =>
  Array.from(list().querySelectorAll(".text-styles-sample"), (sample) => sample.textContent);

/** The characters of the block held over the canvas, row by row. */
function heldRows(grid: ReturnType<typeof createGrid>): string[] {
  const rows: string[] = [];
  for (let y = 0; y < grid.height; y++) {
    let row = "";
    for (let x = 0; x < grid.width; x++) row += grid.chars[y * grid.width + x] || " ";
    rows.push(row);
  }
  return rows;
}

/** The dialog as the app shows it: there while the store says it is open. */
function Opened(): React.ReactElement | null {
  const { textStylesOpen } = useEditor();
  const store = useStore();
  return textStylesOpen ? (
    <TextStylesWindow
      onClose={() => {
        store.closeTextStyles();
      }}
    />
  ) : null;
}

describe("TextStylesWindow", () => {
  it("opens with the field focused and each style named plainly", () => {
    const { store } = renderUI(<Opened />);
    store.showTextStyles();
    expect(field()).toHaveFocus();
    const names = within(list())
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(names.slice(0, 2)).toEqual(["Bold", "Italic"]);
    expect(chosen()).toHaveTextContent("Bold");
  });

  it("shows the typed text in every style, and spaces it", async () => {
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    await user.type(field(), "Hi");
    expect(samples()).toContain("𝐇𝐢");
    expect(samples()).toContain("ℌ𝔦");
    await user.click(within(styles()).getByRole("checkbox", { name: "Spaced" }));
    expect(samples()).toContain("𝐇 𝐢");
    // Each character in a cell of its own, as the canvas lays it out.
    expect(list().querySelector(".text-styles-sample")?.children).toHaveLength(3);
  });

  it("chooses with the arrows, and places with Enter without touching the clipboard", async () => {
    const { store, user } = renderUI(<Opened />);
    const copied = createGrid(1, 1);
    store.setClipboard(copied);
    store.showTextStyles();
    await user.type(field(), "ab");
    await user.keyboard("{ArrowDown}");
    expect(chosen()).toHaveTextContent("𝑎𝑏");
    await user.keyboard("{Enter}");
    const held = store.getState().floating;
    expect(held).not.toBeNull();
    expect(heldRows(held!.grid)).toEqual(["𝑎𝑏"]);
    expect(store.getState().clipboard).toBe(copied);
    // Placing closes the dialog, and the next opening starts where it left off.
    expect(screen.queryByRole("dialog")).toBeNull();
    store.commitFloating();
    store.showTextStyles();
    expect(field()).toHaveValue("ab");
    expect(chosen()).toHaveTextContent("Italic");
  });

  it("copies the styled text to the clipboard", async () => {
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    const copy = within(styles()).getByRole("button", { name: "Copy" });
    expect(copy).toBeDisabled();
    await user.type(field(), "ok");
    await user.click(copy);
    await waitFor(() => {
      expect(store.getState().message).toBe("Copied");
    });
    expect(await navigator.clipboard.readText()).toBe("𝐨𝐤");
  });

  it("closes on Esc", async () => {
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
