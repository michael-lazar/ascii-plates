import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderUI } from "@/test/utils";
import { CanvasSizeDialog } from "@/ui/CanvasSizeDialog";

describe("CanvasSizeDialog", () => {
  it("opens on the plate's current size", () => {
    const { store } = renderUI(<CanvasSizeDialog onClose={vi.fn()} />);
    const { width, height } = store.getState().plate;

    expect(screen.getByLabelText("Width")).toHaveValue(width);
    expect(screen.getByLabelText("Height")).toHaveValue(height);
  });

  it("resizes on Resize, and closes", async () => {
    const onClose = vi.fn();
    const { store, user } = renderUI(<CanvasSizeDialog onClose={onClose} />);

    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "24");
    await user.clear(screen.getByLabelText("Height"));
    await user.type(screen.getByLabelText("Height"), "9");
    await user.click(screen.getByRole("button", { name: "Resize" }));

    expect(store.getState().plate).toMatchObject({ width: 24, height: 9 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("resizes on Enter from either field", async () => {
    const onClose = vi.fn();
    const { store, user } = renderUI(<CanvasSizeDialog onClose={onClose} />);

    await user.clear(screen.getByLabelText("Height"));
    await user.type(screen.getByLabelText("Height"), "7{Enter}");

    expect(store.getState().plate.height).toBe(7);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("changes nothing until Resize is pressed", async () => {
    const { store, user } = renderUI(<CanvasSizeDialog onClose={vi.fn()} />);
    const before = store.getState().plate.width;

    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "5");

    expect(store.getState().plate.width).toBe(before);
  });

  it("clamps a size outside the plate's limits", async () => {
    const { store, user } = renderUI(<CanvasSizeDialog onClose={vi.fn()} />);

    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "5000");
    await user.clear(screen.getByLabelText("Height"));
    await user.type(screen.getByLabelText("Height"), "0");
    await user.click(screen.getByRole("button", { name: "Resize" }));

    expect(store.getState().plate).toMatchObject({ width: 1000, height: 1 });
  });

  it("cuts the rows back when the size is more cells than a canvas holds", async () => {
    const { store, user } = renderUI(<CanvasSizeDialog onClose={vi.fn()} />);

    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "1000");
    await user.clear(screen.getByLabelText("Height"));
    await user.type(screen.getByLabelText("Height"), "5000");
    await user.click(screen.getByRole("button", { name: "Resize" }));

    expect(store.getState().plate).toMatchObject({ width: 1000, height: 1000 });
  });

  it("keeps the old dimension when a field is left empty", async () => {
    const { store, user } = renderUI(<CanvasSizeDialog onClose={vi.fn()} />);
    const { height } = store.getState().plate;

    await user.clear(screen.getByLabelText("Height"));
    await user.click(screen.getByRole("button", { name: "Resize" }));

    expect(store.getState().plate.height).toBe(height);
  });

  it("reads a number as the field takes it, exponent and fraction included", async () => {
    const { store, user } = renderUI(<CanvasSizeDialog onClose={vi.fn()} />);

    // parseInt stopped at the "e" and resized to one column.
    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "1e2");
    await user.clear(screen.getByLabelText("Height"));
    await user.type(screen.getByLabelText("Height"), "9.6");
    await user.click(screen.getByRole("button", { name: "Resize" }));

    expect(store.getState().plate).toMatchObject({ width: 100, height: 10 });
  });

  it("closes on Cancel, on the close button and on Escape, resizing nothing", async () => {
    const onClose = vi.fn();
    const { store, user } = renderUI(<CanvasSizeDialog onClose={onClose} />);
    const before = store.getState().plate.width;
    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "3");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledTimes(3);
    expect(store.getState().plate.width).toBe(before);
  });
});
