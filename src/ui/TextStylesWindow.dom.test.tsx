import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createGrid } from "@/core/grid";
import { renderUI } from "@/test/utils";
import { CharacterLookup } from "@/ui/CharacterLookup";
import { TextStylesWindow } from "@/ui/TextStylesWindow";

const styles = () => screen.getByRole("region", { name: "Text Styles" });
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

describe("TextStylesWindow", () => {
  it("opens with the field focused and each style named plainly", () => {
    const { store } = renderUI(<TextStylesWindow />);
    store.toggleTextStyles();
    expect(field()).toHaveFocus();
    const names = within(list())
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(names.slice(0, 2)).toEqual(["Bold", "Italic"]);
    expect(chosen()).toHaveTextContent("Bold");
  });

  it("shows the typed text in every style, and spaces it", async () => {
    const { store, user } = renderUI(<TextStylesWindow />);
    store.toggleTextStyles();
    await user.type(field(), "Hi");
    expect(samples()).toContain("𝐇𝐢");
    expect(samples()).toContain("ℌ𝔦");
    await user.click(within(styles()).getByRole("checkbox", { name: "Spaced" }));
    expect(samples()).toContain("𝐇 𝐢");
    // Each character in a cell of its own, as the canvas lays it out.
    expect(list().querySelector(".text-styles-sample")?.children).toHaveLength(3);
  });

  it("chooses with the arrows, and places with Enter without touching the clipboard", async () => {
    const { store, user } = renderUI(<TextStylesWindow />);
    const copied = createGrid(1, 1);
    store.setClipboard(copied);
    store.toggleTextStyles();
    await user.type(field(), "ab");
    await user.keyboard("{ArrowDown}");
    expect(chosen()).toHaveTextContent("𝑎𝑏");
    await user.keyboard("{Enter}");
    const held = store.getState().floating;
    expect(held).not.toBeNull();
    expect(heldRows(held!.grid)).toEqual(["𝑎𝑏"]);
    expect(store.getState().clipboard).toBe(copied);
    act(() => {
      store.commitFloating();
    });
  });

  it("copies the styled text to the clipboard", async () => {
    const { store, user } = renderUI(<TextStylesWindow />);
    store.toggleTextStyles();
    const copy = within(styles()).getByRole("button", { name: "Copy" });
    expect(copy).toBeDisabled();
    await user.type(field(), "ok");
    await user.click(copy);
    await waitFor(() => {
      expect(store.getState().message).toBe("Copied");
    });
    expect(await navigator.clipboard.readText()).toBe("𝐨𝐤");
  });

  it("trades places with Character Lookup on a press", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { store } = renderUI(
      <>
        <CharacterLookup />
        <TextStylesWindow />
      </>,
    );
    store.toggleLookup();
    store.toggleTextStyles();
    const lookup = () => screen.getByRole("region", { name: "Character Lookup" });
    const z = (element: HTMLElement) => Number(element.style.zIndex);
    expect(z(styles())).toBeGreaterThan(z(lookup()));
    fireEvent.pointerDown(lookup());
    expect(z(lookup())).toBeGreaterThan(z(styles()));
    fireEvent.pointerDown(styles());
    expect(z(styles())).toBeGreaterThan(z(lookup()));
  });
});
