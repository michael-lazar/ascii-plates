import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TOOLS } from "@/state/types";
import { renderUI } from "@/test/utils";
import { ShortcutsDialog } from "@/ui/ShortcutsDialog";

function setup() {
  const onClose = vi.fn();
  return { onClose, ...renderUI(<ShortcutsDialog onClose={onClose} />) };
}

describe("ShortcutsDialog", () => {
  it("is a labelled modal dialog", () => {
    setup();

    const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("groups the shortcuts by area", () => {
    setup();

    for (const name of ["File", "Edit", "Typing", "Tools", "View", "Hotkey bar"]) {
      expect(screen.getByRole("group", { name })).toBeInTheDocument();
    }
  });

  it("lists every tool under Tools", () => {
    setup();
    const tools = within(screen.getByRole("group", { name: "Tools" }));

    for (const tool of TOOLS) {
      expect(tools.getByText(tool.name)).toBeInTheDocument();
    }
  });

  it("closes on the close button", async () => {
    const { onClose, user } = setup();

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes on Escape", async () => {
    const { onClose, user } = setup();

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes when the backdrop is clicked", async () => {
    const { onClose, user } = setup();

    await user.click(document.querySelector(".modal-backdrop") as HTMLElement);

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open when the sheet itself is clicked", async () => {
    const { onClose, user } = setup();

    await user.click(screen.getByRole("dialog"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("stops Escape from reaching the canvas behind it", async () => {
    const onCanvasKey = vi.fn();
    window.addEventListener("keydown", onCanvasKey);
    const { user } = setup();

    await user.keyboard("{Escape}");

    // The dialog listens in the capture phase and stops propagation, so a
    // bubble-phase listener must never see the key.
    expect(onCanvasKey).not.toHaveBeenCalled();
    window.removeEventListener("keydown", onCanvasKey);
  });

  it("names the accelerator the current platform uses", () => {
    setup();
    const file = within(screen.getByRole("group", { name: "File" }));

    // jsdom reports a non-Mac user agent, so the sheet should say Ctrl.
    expect(file.getByText("Ctrl+N")).toBeInTheDocument();
  });
});
