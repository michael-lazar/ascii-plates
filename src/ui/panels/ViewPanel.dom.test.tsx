import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FONT, MAX_FONT_SIZE, MAX_ZOOM, MIN_FONT_SIZE, MIN_ZOOM } from "@/render/metrics";
import { renderUI } from "@/test/utils";
import { ViewPanel } from "@/ui/panels/ViewPanel";

/** The View panel starts collapsed, so every test opens it first. */
async function openPanel(user: ReturnType<typeof renderUI>["user"]): Promise<void> {
  await user.click(screen.getByRole("button", { name: "View" }));
}

/** Stand in for the local font API, which jsdom does not have. */
function installFontQuery(query: () => Promise<Array<{ family: string }>>): void {
  Object.defineProperty(window, "queryLocalFonts", {
    configurable: true,
    writable: true,
    value: query,
  });
}

afterEach(() => {
  Reflect.deleteProperty(window, "queryLocalFonts");
});

describe("ViewPanel", () => {
  it("starts collapsed", () => {
    renderUI(<ViewPanel />);

    expect(screen.getByRole("button", { name: "View" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Font family")).not.toBeInTheDocument();
  });

  it("opens to show the font controls", async () => {
    const { user } = renderUI(<ViewPanel />);
    await openPanel(user);

    expect(screen.getByLabelText("Font family")).toBeInTheDocument();
    expect(screen.getByLabelText("Font size")).toBeInTheDocument();
    expect(screen.getByLabelText("Letter spacing")).toBeInTheDocument();
    expect(screen.getByLabelText("Line height")).toBeInTheDocument();
  });

  it("keeps the zoom out of the font group, where it is not a font setting", async () => {
    const { user } = renderUI(<ViewPanel />);
    await openPanel(user);

    const fontGroup = screen.getByRole("group", { name: "Font" });
    expect(fontGroup).toContainElement(screen.getByLabelText("Line height"));
    expect(fontGroup).not.toContainElement(screen.getByLabelText("Zoom"));
  });

  it("changes the font family", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    await openPanel(user);

    await user.selectOptions(screen.getByLabelText("Font family"), "Courier New");

    expect(store.getState().prefs.font.family).toBe("Courier New");
  });

  it("always offers the current family, even when it is not in the list", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    store.setFont({ family: "Some Installed Face" });
    await openPanel(user);

    expect(screen.getByLabelText("Font family")).toHaveValue("Some Installed Face");
  });

  it("sets the font size, spacing and line height", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    await openPanel(user);

    const size = screen.getByLabelText("Font size");
    await user.clear(size);
    await user.type(size, "18{Enter}");
    expect(store.getState().prefs.font.size).toBe(18);

    const spacing = screen.getByLabelText("Letter spacing");
    await user.clear(spacing);
    await user.type(spacing, "1.5{Enter}");
    expect(store.getState().prefs.font.letterSpacing).toBe(1.5);

    const line = screen.getByLabelText("Line height");
    await user.clear(line);
    await user.type(line, "1.4{Enter}");
    expect(store.getState().prefs.font.lineHeight).toBe(1.4);
  });

  it("clamps the font size to its limits", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    await openPanel(user);
    const size = screen.getByLabelText("Font size");

    await user.clear(size);
    await user.type(size, "999{Enter}");
    expect(store.getState().prefs.font.size).toBe(MAX_FONT_SIZE);

    await user.clear(size);
    await user.type(size, "1{Enter}");
    expect(store.getState().prefs.font.size).toBe(MIN_FONT_SIZE);
  });

  it("toggles the grid and the guides", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    await openPanel(user);

    expect(store.getState().prefs.showGrid).toBe(false);
    await user.click(screen.getByLabelText("Grid"));
    expect(store.getState().prefs.showGrid).toBe(true);

    expect(store.getState().prefs.showGuides).toBe(true);
    await user.click(screen.getByLabelText("Border outline"));
    expect(store.getState().prefs.showGuides).toBe(false);
  });

  it("shows the current zoom", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    store.setViewport({ zoom: 1.5, offsetX: 0, offsetY: 0 });
    await openPanel(user);

    expect(screen.getByLabelText("Zoom")).toHaveValue(150);
  });

  it("sets the zoom from the field", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    await openPanel(user);

    const zoom = screen.getByLabelText("Zoom");
    await user.clear(zoom);
    await user.type(zoom, "250{Enter}");

    expect(store.getState().viewport.zoom).toBe(2.5);
  });

  it("clamps the zoom to its limits", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    await openPanel(user);
    const zoom = screen.getByLabelText("Zoom");

    await user.clear(zoom);
    await user.type(zoom, "9000{Enter}");
    expect(store.getState().viewport.zoom).toBe(MAX_ZOOM);

    await user.clear(zoom);
    await user.type(zoom, "1{Enter}");
    expect(store.getState().viewport.zoom).toBe(MIN_ZOOM);
  });

  it("reads the installed fonts on its own where the browser allows it", async () => {
    const queryLocalFonts = vi
      .fn()
      .mockResolvedValue([{ family: "Iosevka" }, { family: "Berkeley Mono" }]);
    installFontQuery(queryLocalFonts);

    const { user } = renderUI(<ViewPanel />);
    await openPanel(user);

    // No press: on the desktop the list simply answers, and being made to
    // ask for what the app can fetch by itself is a button for nothing.
    expect(queryLocalFonts).toHaveBeenCalled();
    expect(await screen.findByRole("option", { name: "Iosevka" })).toBeInTheDocument();
  });

  it("says nothing about a read that worked", async () => {
    installFontQuery(vi.fn().mockResolvedValue([{ family: "Iosevka" }, { family: "Iosevka" }]));

    const { user } = renderUI(<ViewPanel />);
    await openPanel(user);
    await screen.findByRole("option", { name: "Iosevka" });

    // The tally -- "81 monospaced of 363 installed" -- described the font
    // folder rather than the list, and the list is the confirmation.
    expect(screen.queryByText(/monospaced of/)).not.toBeInTheDocument();
  });

  it("reads the list again when refreshed", async () => {
    const queryLocalFonts = vi.fn().mockResolvedValue([{ family: "Iosevka" }]);
    installFontQuery(queryLocalFonts);

    const { user, findByRole } = renderUI(<ViewPanel />);
    await openPanel(user);
    await screen.findByRole("option", { name: "Iosevka" });

    // A font installed since launch is picked up by pressing it.
    queryLocalFonts.mockResolvedValue([{ family: "Iosevka" }, { family: "Berkeley Mono" }]);
    await user.click(await findByRole("button", { name: "Refresh installed fonts" }));

    expect(await screen.findByRole("option", { name: "Berkeley Mono" })).toBeInTheDocument();
  });

  it("falls back to the refresh when the browser wants a gesture", async () => {
    // What a browser does with no user gesture behind the call.
    const queryLocalFonts = vi.fn().mockRejectedValueOnce(new Error("gesture required"));
    queryLocalFonts.mockResolvedValue([{ family: "Iosevka" }]);
    installFontQuery(queryLocalFonts);

    const { user, findByRole } = renderUI(<ViewPanel />);
    await openPanel(user);
    expect(screen.getByRole("option", { name: "monospace" })).toBeInTheDocument();

    await user.click(await findByRole("button", { name: "Refresh installed fonts" }));

    expect(await screen.findByRole("option", { name: "Iosevka" })).toBeInTheDocument();
  });

  it("keeps the fallback list when permission is refused, and says so", async () => {
    installFontQuery(vi.fn().mockRejectedValue(new Error("denied")));

    const { user, findByRole } = renderUI(<ViewPanel />);
    await openPanel(user);
    await user.click(await findByRole("button", { name: "Refresh installed fonts" }));

    expect(await screen.findByText("Permission refused")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "monospace" })).toBeInTheDocument();
  });

  it("shows no button at all when the browser cannot list fonts", async () => {
    const { user } = renderUI(<ViewPanel />);
    await openPanel(user);

    expect(
      screen.queryByRole("button", { name: "Refresh installed fonts" }),
    ).not.toBeInTheDocument();
  });

  it("reverts the font settings to their defaults", async () => {
    const { store, user } = renderUI(<ViewPanel />);
    store.setFont({ family: "Courier New", size: 24, letterSpacing: 2, lineHeight: 1.8 });
    await openPanel(user);

    await user.click(screen.getByRole("button", { name: "Reset font settings" }));

    expect(store.getState().prefs.font).toEqual(DEFAULT_FONT);
  });
});
