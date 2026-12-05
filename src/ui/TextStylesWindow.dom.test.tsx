import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
  it("opens on a sample, selected so the first key typed replaces it", async () => {
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("Ascii Plates 1996");
    expect(samples()[0]).toBe("𝐀𝐬𝐜𝐢𝐢 𝐏𝐥𝐚𝐭𝐞𝐬 𝟏𝟗𝟗𝟔");
    expect(chosen()).toHaveTextContent("Bold");
    await user.keyboard("Hi");
    expect(field()).toHaveValue("Hi");
  });

  it("names each style plainly while the field is empty", async () => {
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    await user.clear(field());
    const names = within(list())
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(names.slice(0, 2)).toEqual(["Bold", "Italic"]);
  });

  it("shows the typed text in every style, a cell to each character", async () => {
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    await user.keyboard("Hi");
    expect(samples()).toContain("𝐇𝐢");
    expect(samples()).toContain("ℌ𝔦");
    expect(list().querySelector(".text-styles-sample")?.children).toHaveLength(2);
  });

  it("spaces the styles whose characters are all too wide, and no others", async () => {
    // A canvas that draws the enclosed letters at two-thirds again a
    // cell's width, and everything else at one.
    const measure = {
      font: "",
      measureText: (g: string) => ({ width: /[\u2460-\u24ff]/u.test(g) ? 16.6 : 10 }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      measure as unknown as CanvasRenderingContext2D,
    );
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    await user.keyboard("ab");
    expect(samples()).toContain("ⓐ ⓑ");
    expect(samples()).toContain("𝐚𝐛");
  });

  it("chooses with the arrows, and places with Enter without touching the clipboard", async () => {
    const { store, user } = renderUI(<Opened />);
    const copied = createGrid(1, 1);
    store.setClipboard(copied);
    store.showTextStyles();
    await user.keyboard("ab");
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

  it("closes on Esc and on Cancel, placing nothing", async () => {
    const { store, user } = renderUI(<Opened />);
    store.showTextStyles();
    await user.keyboard("ab");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    store.showTextStyles();
    await user.click(within(styles()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().floating).toBeNull();
  });
});
