import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BUILT_IN_DEFAULTS } from "@/core/plate";
import { fontPermission, installDesktopBridge, renderUI } from "@/test/utils";
import { SettingsDialog } from "@/ui/SettingsDialog";

describe("SettingsDialog", () => {
  it("opens on General, first of the tabs", () => {
    renderUI(<SettingsDialog onClose={vi.fn()} />);

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["General", "New Documents"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
  });

  it("shows the defaults for a new document as they stand", async () => {
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "New Documents" }));
    expect(screen.getByLabelText("Width")).toHaveValue(BUILT_IN_DEFAULTS.width);
    expect(screen.getByLabelText("Height")).toHaveValue(BUILT_IN_DEFAULTS.height);
  });

  it("does not ask the browser for the fonts on opening", async () => {
    // Settings opens from a click, which would let the browser's prompt up.
    const queryLocalFonts = vi.fn().mockResolvedValue([{ family: "Iosevka" }]);
    Object.defineProperty(window, "queryLocalFonts", {
      configurable: true,
      value: queryLocalFonts,
    });
    const permission = fontPermission("prompt");
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);
    await user.click(screen.getByRole("tab", { name: "New Documents" }));

    await waitFor(() => {
      expect(permission).toHaveBeenCalled();
    });
    expect(queryLocalFonts).not.toHaveBeenCalled();
  });

  it("keeps the defaults on OK, and closes", async () => {
    const onClose = vi.fn();
    const { store, user } = renderUI(<SettingsDialog onClose={onClose} />);

    await user.click(screen.getByRole("tab", { name: "New Documents" }));
    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "64");
    await user.selectOptions(screen.getByLabelText("Theme"), "vga");
    await user.click(screen.getByRole("button", { name: "OK" }));

    expect(store.getState().prefs.newDocument).toMatchObject({ width: 64, themeId: "vga" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps a number typed with Enter, which also presses OK", async () => {
    const onClose = vi.fn();
    const { store, user } = renderUI(<SettingsDialog onClose={onClose} />);

    await user.click(screen.getByRole("tab", { name: "New Documents" }));
    await user.clear(screen.getByLabelText("Height"));
    await user.type(screen.getByLabelText("Height"), "30{Enter}");

    expect(store.getState().prefs.newDocument.height).toBe(30);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps a canvas size and margin typed as a fraction as whole numbers", async () => {
    const { store, user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "New Documents" }));
    await user.clear(screen.getByLabelText("Width"));
    await user.type(screen.getByLabelText("Width"), "80.5");
    // The margin is the frame's, and greyed out until there is one.
    await user.click(screen.getByLabelText("Use frame"));
    await user.clear(screen.getByLabelText("Margin columns"));
    await user.type(screen.getByLabelText("Margin columns"), "2.4");
    await user.click(screen.getByRole("button", { name: "OK" }));

    const defaults = store.getState().prefs.newDocument;
    expect(defaults.width).toBe(81);
    expect(defaults.frame.inset.x).toBe(2);
  });

  it("changes nothing on Cancel", async () => {
    const onClose = vi.fn();
    const { store, user } = renderUI(<SettingsDialog onClose={onClose} />);
    const before = store.getState().prefs;

    await user.click(screen.getByRole("tab", { name: "New Documents" }));
    await user.selectOptions(screen.getByLabelText("Theme"), "vga");
    await user.click(screen.getByRole("tab", { name: "General" }));
    await user.selectOptions(screen.getByLabelText("Text cursor"), "Blinking block");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.getState().prefs).toBe(before);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows what can be seen as it changes, and puts it back on Cancel", async () => {
    const { store, user } = renderUI(<SettingsDialog onClose={vi.fn()} />);
    const before = store.getState().prefs;

    await user.click(screen.getByRole("tab", { name: "General" }));
    await user.selectOptions(screen.getByLabelText("Appearance"), "Dark");
    await user.selectOptions(screen.getByLabelText("Canvas backdrop"), "Light");
    await user.click(screen.getByLabelText("Disable blinking text"));
    expect(store.getState().prefs).toMatchObject({
      appearance: "dark",
      backdrop: "light",
      animateBlink: false,
    });
    expect(localStorage.getItem("ascii-plates.library.v1") ?? "").not.toContain('"dark"');

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(store.getState().prefs).toBe(before);
  });

  it("puts what was shown back when it closes any other way than OK", async () => {
    const { store, user, unmount } = renderUI(<SettingsDialog onClose={vi.fn()} />);
    const before = store.getState().prefs;

    await user.click(screen.getByRole("tab", { name: "General" }));
    await user.selectOptions(screen.getByLabelText("Appearance"), "Dark");
    unmount();

    expect(store.getState().prefs).toBe(before);
  });

  it("keeps the General tab's settings on OK", async () => {
    const { store, user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "General" }));
    await user.selectOptions(screen.getByLabelText("Text cursor"), "Blinking block");
    await user.click(screen.getByLabelText("Disable blinking text"));
    await user.click(screen.getByRole("button", { name: "OK" }));

    expect(store.getState().prefs).toMatchObject({ cursorStyle: "block", animateBlink: false });
  });

  it("keeps the appearance and the backdrop on OK", async () => {
    const { store, user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "General" }));
    await user.selectOptions(screen.getByLabelText("Appearance"), "Dark");
    await user.selectOptions(screen.getByLabelText("Canvas backdrop"), "Match canvas");
    await user.click(screen.getByRole("button", { name: "OK" }));

    expect(store.getState().prefs).toMatchObject({ appearance: "dark", backdrop: "paper" });
  });

  it("puts a tab back with Restore defaults, greyed out while it already is", async () => {
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);
    await user.click(screen.getByRole("tab", { name: "New Documents" }));
    const restore = screen.getByRole("button", { name: "Restore defaults" });
    expect(restore).toBeDisabled();

    await user.click(screen.getByLabelText("Use frame"));
    expect(restore).toBeEnabled();
    await user.click(restore);

    expect(screen.getByLabelText("Use frame")).not.toBeChecked();
    expect(restore).toBeDisabled();
  });

  it("restores only the tab it is on", async () => {
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);
    await user.click(screen.getByRole("tab", { name: "New Documents" }));
    await user.selectOptions(screen.getByLabelText("Theme"), "vga");
    await user.click(screen.getByRole("tab", { name: "General" }));
    await user.selectOptions(screen.getByLabelText("Text cursor"), "Blinking block");

    await user.click(screen.getByRole("button", { name: "Restore defaults" }));
    await user.click(screen.getByRole("tab", { name: "New Documents" }));

    expect(screen.getByLabelText("Theme")).toHaveValue("vga");
  });

  it("moves between the tabs with the arrow keys", async () => {
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    screen.getByRole("tab", { name: "General" }).focus();
    await user.keyboard("{ArrowRight}");

    const next = screen.getByRole("tab", { name: "New Documents" });
    expect(next).toHaveAttribute("aria-selected", "true");
    expect(next).toHaveFocus();
  });

  it("has no startup setting in the browser", async () => {
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "General" }));

    expect(screen.queryByLabelText("Reopen documents from last session")).toBeNull();
  });

  it("asks the desktop host for the startup setting, and tells it on OK", async () => {
    const setReopenDocuments = vi.fn();
    installDesktopBridge({ reopenDocuments: async () => false, setReopenDocuments });
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "General" }));
    const reopen = await screen.findByLabelText("Reopen documents from last session");
    expect(reopen).not.toBeChecked();
    await user.click(reopen);
    await user.click(screen.getByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(setReopenDocuments).toHaveBeenCalledWith(true);
    });
  });

  it("has no Automation setting in the browser", async () => {
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "General" }));

    expect(screen.queryByLabelText("Allow control from other programs")).toBeNull();
  });

  it("asks the desktop host whether other programs may control the app, and tells it on OK", async () => {
    const setAgentBridge = vi.fn();
    installDesktopBridge({ agentBridge: async () => false, setAgentBridge });
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "General" }));
    const allow = await screen.findByLabelText("Allow control from other programs");
    expect(allow).not.toBeChecked();
    await user.click(allow);
    await user.click(screen.getByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(setAgentBridge).toHaveBeenCalledWith(true);
    });
  });

  it("turns control from other programs back off with Restore Defaults", async () => {
    const setAgentBridge = vi.fn();
    installDesktopBridge({ agentBridge: async () => true, setAgentBridge });
    const { user } = renderUI(<SettingsDialog onClose={vi.fn()} />);

    await user.click(screen.getByRole("tab", { name: "General" }));
    expect(await screen.findByLabelText("Allow control from other programs")).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Restore defaults" }));
    await user.click(screen.getByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(setAgentBridge).toHaveBeenCalledWith(false);
    });
  });
});
