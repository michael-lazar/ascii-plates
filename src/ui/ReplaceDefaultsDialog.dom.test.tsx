import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT, directFromHex } from "@/core/colors";
import { getCell, setCell } from "@/core/grid";
import { renderUI, store as shared } from "@/test/utils";
import { ReplaceDefaultsDialog } from "@/ui/ReplaceDefaultsDialog";

describe("ReplaceDefaultsDialog", () => {
  it("greys Replace and says why when no cell is in the default colors", () => {
    renderUI(<ReplaceDefaultsDialog onClose={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Replace" })).toBeDisabled();
    expect(
      screen.getByText("No cells are currently using the default colors."),
    ).toBeInTheDocument();
  });

  it("counts each channel, and replaces with the slot holding the default", async () => {
    const onClose = vi.fn();
    const { grid } = shared.getState().plate.layers[0]!;
    setCell(grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    setCell(grid, 1, 0, { char: "b", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    const { store, user } = renderUI(<ReplaceDefaultsDialog onClose={onClose} />);

    expect(screen.getByText("2 cells")).toBeInTheDocument();
    expect(screen.getByText("1 cell")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Replace" }));

    const { plate } = store.getState();
    // Ink's defaults are black on white, which are slots 0 and 15.
    expect(getCell(plate.layers[0]!.grid, 1, 0)).toMatchObject({ fg: 0, bg: 15 });
    expect(plate.swatches).toEqual([]);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("replaces with a color picked from the palette", async () => {
    const { grid } = shared.getState().plate.layers[0]!;
    setCell(grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    const { store, user } = renderUI(<ReplaceDefaultsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^Foreground becomes/ }));
    await user.click(screen.getByRole("button", { name: "Red" }));
    expect(screen.getByRole("button", { name: "Foreground becomes Red" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Replace" }));

    expect(getCell(store.getState().plate.layers[0]!.grid, 0, 0).fg).toBe(1);
  });

  it("keeps a default from outside the palette, and adds it to the Swatches", async () => {
    const paper = directFromHex("#282a36")!;
    shared.setDefaultColor("bg", paper);
    setCell(shared.getState().plate.layers[0]!.grid, 0, 0, { char: "a", fg: 3, bg: COLOR_DEFAULT });
    const { store, user } = renderUI(<ReplaceDefaultsDialog onClose={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Background becomes #282a36" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Replace" }));

    const { plate } = store.getState();
    expect(getCell(plate.layers[0]!.grid, 0, 0).bg).toBe(paper);
    expect(plate.swatches).toEqual([paper]);
  });
});
