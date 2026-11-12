import { act, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { EMPTY } from "@/core/grid";
import { getTheme, PALETTE_SLOT_NAMES } from "@/core/themes";
import { MAX_FONT_SIZE, MIN_FONT_SIZE } from "@/render/metrics";
import { layerCharAt, renderUI } from "@/test/utils";
import { DocumentPanel } from "@/ui/panels/DocumentPanel";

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

/**
 * Replace a number field's contents and commit, which is what a person does.
 * The fields hold a draft until blur or Enter, so typing alone changes nothing.
 */
async function setNumber(
  user: ReturnType<typeof renderUI>["user"],
  field: HTMLElement,
  value: string,
): Promise<void> {
  await user.clear(field);
  await user.type(field, `${value}{Enter}`);
}

describe("DocumentPanel", () => {
  it("is titled Document and holds the size and the ground", () => {
    renderUI(<DocumentPanel />);

    expect(screen.getByRole("button", { name: /^Document/ })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Ground" })).toBeInTheDocument();
  });

  it("shows the plate's current size", () => {
    const { store } = renderUI(<DocumentPanel />);
    const { width, height } = store.getState().plate;

    expect(screen.getByLabelText("Canvas width")).toHaveValue(width);
    expect(screen.getByLabelText("Canvas height")).toHaveValue(height);
  });

  it("resizes the plate from the size fields", async () => {
    const { store, user } = renderUI(<DocumentPanel />);

    await setNumber(user, screen.getByLabelText("Canvas width"), "40");
    expect(store.getState().plate.width).toBe(40);

    await setNumber(user, screen.getByLabelText("Canvas height"), "12");
    expect(store.getState().plate).toMatchObject({ width: 40, height: 12 });
  });

  it("erases outside the border", async () => {
    const { store, user } = renderUI(<DocumentPanel />);
    store.setBorderStyle("single");
    store.setBorderInset("x", 4);
    store.setBorderInset("y", 2);
    // One mark out in the margin, one safely inside the frame.
    store.setCursor(0, 0);
    store.typeText("o");
    store.setCursor(10, 6);
    store.typeText("i");

    await user.click(screen.getByRole("button", { name: "Erase outside the border" }));

    expect(layerCharAt(0, 0)).toBe(EMPTY);
    expect(layerCharAt(10, 6)).toBe("i");
  });

  it("keeps the size fields within the plate's limits", () => {
    renderUI(<DocumentPanel />);
    const width = screen.getByLabelText("Canvas width");

    expect(width).toHaveAttribute("min", "1");
    expect(width).toHaveAttribute("max", "1000");
  });

  it("changes the border style, with none as one of the choices", async () => {
    const { store, user } = renderUI(<DocumentPanel />);
    const border = screen.getByLabelText("Border style");

    await user.selectOptions(border, "double");
    expect(store.getState().plate.border.styleId).toBe("double");

    await user.selectOptions(border, BORDER_NONE_ID);
    expect(store.getState().plate.border.styleId).toBe(BORDER_NONE_ID);
    // There is no Show checkbox any more: none is how a rule is turned off.
    expect(screen.queryByLabelText("Show")).not.toBeInTheDocument();
  });

  it("sets the margin on each axis", async () => {
    const { store, user } = renderUI(<DocumentPanel />);

    await setNumber(user, screen.getByLabelText("Margin columns"), "4");
    await setNumber(user, screen.getByLabelText("Margin rows"), "3");

    expect(store.getState().plate.border.inset).toEqual({ x: 4, y: 3 });
  });

  it("offers one margin field per axis, because the border is centred", () => {
    renderUI(<DocumentPanel />);

    expect(screen.getByLabelText("Margin columns")).toBeInTheDocument();
    expect(screen.getByLabelText("Margin rows")).toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset top")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border inset left")).not.toBeInTheDocument();
  });

  it("defaults to a wider margin than it is tall, so it looks even", () => {
    renderUI(<DocumentPanel />);

    // Cells are about half as wide as they are high.
    expect(screen.getByLabelText("Margin columns")).toHaveValue(4);
    expect(screen.getByLabelText("Margin rows")).toHaveValue(2);
  });

  it("sets the ground's two colours from the palette", async () => {
    const { store, user } = renderUI(<DocumentPanel />);

    await user.click(screen.getByLabelText("Ground foreground"));
    await user.click(screen.getByLabelText("Ground foreground Red"));
    await user.click(screen.getByLabelText("Ground background"));
    await user.click(screen.getByLabelText("Ground background Blue"));

    expect(store.getState().plate.ground).toMatchObject({ fg: 1, bg: 4 });
  });

  it("offers the ground only palette slots: no Default, no Transparent", async () => {
    const { user } = renderUI(<DocumentPanel />);

    await user.click(screen.getByLabelText("Ground background"));
    expect(screen.queryByLabelText("Ground background Default")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Ground background Transparent")).not.toBeInTheDocument();
    for (const name of PALETTE_SLOT_NAMES) {
      expect(screen.getByLabelText(`Ground background ${name}`)).toBeInTheDocument();
    }
  });

  it("shows the ground's colours as colours", () => {
    const { store } = renderUI(<DocumentPanel />);
    const theme = getTheme(store.getState().plate.themeId);
    store.setGroundColor("fg", PALETTE_SLOT_NAMES.indexOf("Red"));

    const trigger = screen.getByLabelText("Ground foreground");
    expect(trigger.querySelector(".color-trigger-swatch")).toHaveStyle({
      background: theme.palette[PALETTE_SLOT_NAMES.indexOf("Red")],
    });
    expect(trigger).toHaveAttribute("title", "Ground foreground: Red");
  });

  it("closes the colour menu on Escape", async () => {
    const { user } = renderUI(<DocumentPanel />);
    const trigger = screen.getByLabelText("Ground background");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the colour menu when the press lands elsewhere", async () => {
    const { user } = renderUI(<DocumentPanel />);
    const trigger = screen.getByLabelText("Ground foreground");

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Erase outside the border" }));

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("ends the group with the broom, after the lettering", () => {
    renderUI(<DocumentPanel />);
    const group = screen.getByRole("group", { name: "Ground" });
    const controls = group.querySelectorAll("button, input, select, textarea");

    expect([...controls].at(-1)).toHaveAccessibleName("Erase outside the border");
  });

  it("has no border colours or swap of its own", () => {
    renderUI(<DocumentPanel />);

    expect(screen.queryByLabelText("Border color")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Border background")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /swap|invert/i })).not.toBeInTheDocument();
  });

  for (const which of ["Title", "Caption"] as const) {
    describe(`${which} block`, () => {
      const key = which.toLowerCase() as "title" | "caption";

      it("takes text", async () => {
        const { store, user } = renderUI(<DocumentPanel />);
        await user.type(screen.getByLabelText(`${which} text`), "Plate One");
        expect(store.getState().plate[key].text).toBe("Plate One");
      });

      it("has no alignment or colour of its own", () => {
        renderUI(<DocumentPanel />);
        const ground = within(screen.getByRole("group", { name: "Ground" }));

        expect(ground.queryByRole("button", { name: "left" })).not.toBeInTheDocument();
        expect(ground.queryByRole("button", { name: "center" })).not.toBeInTheDocument();
        expect(screen.queryByLabelText(`${which} color`)).not.toBeInTheDocument();
      });
    });
  }

  describe("the font", () => {
    it("is the plate's, shown in a group of its own", () => {
      const { store } = renderUI(<DocumentPanel />);
      const group = within(screen.getByRole("group", { name: "Font" }));

      expect(group.getByLabelText("Font family")).toHaveValue(store.getState().plate.font.family);
      expect(group.getByLabelText("Font size")).toBeInTheDocument();
      expect(group.getByLabelText("Letter spacing")).toBeInTheDocument();
      expect(group.getByLabelText("Line height")).toBeInTheDocument();
      // The zoom was never a font setting, and it is not here at all.
      expect(screen.queryByLabelText("Zoom")).not.toBeInTheDocument();
    });

    it("changes the plate's family, and leaves the default alone", async () => {
      installFontQuery(vi.fn().mockResolvedValue([{ family: "Courier New" }]));
      const { store, user } = renderUI(<DocumentPanel />);
      const before = store.getState().defaultFont;

      await screen.findByRole("option", { name: "Courier New" });
      await user.selectOptions(screen.getByLabelText("Font family"), "Courier New");

      expect(store.getState().plate.font.family).toBe("Courier New");
      expect(store.getState().defaultFont).toEqual(before);
    });

    it("always offers the current family, even when it is not in the list", () => {
      const { store } = renderUI(<DocumentPanel />);
      store.setFont({ family: "Some Installed Face" });

      expect(screen.getByLabelText("Font family")).toHaveValue("Some Installed Face");
    });

    it("sets the size, spacing and line height", async () => {
      const { store, user } = renderUI(<DocumentPanel />);

      const size = screen.getByLabelText("Font size");
      await user.clear(size);
      await user.type(size, "18{Enter}");
      expect(store.getState().plate.font.size).toBe(18);

      const spacing = screen.getByLabelText("Letter spacing");
      await user.clear(spacing);
      await user.type(spacing, "1.5{Enter}");
      expect(store.getState().plate.font.letterSpacing).toBe(1.5);

      const line = screen.getByLabelText("Line height");
      await user.clear(line);
      await user.type(line, "1.4{Enter}");
      expect(store.getState().plate.font.lineHeight).toBe(1.4);
    });

    it("clamps the size to its limits", async () => {
      const { store, user } = renderUI(<DocumentPanel />);
      const size = screen.getByLabelText("Font size");

      await user.clear(size);
      await user.type(size, "999{Enter}");
      expect(store.getState().plate.font.size).toBe(MAX_FONT_SIZE);

      await user.clear(size);
      await user.type(size, "1{Enter}");
      expect(store.getState().plate.font.size).toBe(MIN_FONT_SIZE);
    });

    it("resets to the font a new plate starts with", async () => {
      const { store, user } = renderUI(<DocumentPanel />);
      const preferred = store.getState().defaultFont;
      store.setFont({ family: "Courier New", size: 24, letterSpacing: 2, lineHeight: 1.8 });

      await user.click(screen.getByRole("button", { name: "Reset" }));

      expect(store.getState().plate.font).toEqual(preferred);
    });

    it("disables Reset while the plate is in the default font", () => {
      const { store } = renderUI(<DocumentPanel />);
      const reset = screen.getByRole("button", { name: "Reset" });
      expect(reset).toBeDisabled();

      act(() => {
        store.setFont({ size: 24 });
      });
      expect(reset).toBeEnabled();
    });

    it("reads the installed fonts on its own where the browser allows it", async () => {
      const queryLocalFonts = vi
        .fn()
        .mockResolvedValue([{ family: "Iosevka" }, { family: "Berkeley Mono" }]);
      installFontQuery(queryLocalFonts);

      renderUI(<DocumentPanel />);

      // No press: on the desktop the list simply answers, and being made to
      // ask for what the app can fetch by itself is a button for nothing.
      expect(queryLocalFonts).toHaveBeenCalled();
      expect(await screen.findByRole("option", { name: "Iosevka" })).toBeInTheDocument();
    });

    it("reads the list again when refreshed", async () => {
      const queryLocalFonts = vi.fn().mockResolvedValue([{ family: "Iosevka" }]);
      installFontQuery(queryLocalFonts);

      const { user, findByRole } = renderUI(<DocumentPanel />);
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

      const { user, findByRole } = renderUI(<DocumentPanel />);
      expect(screen.getByRole("option", { name: "monospace (default)" })).toBeInTheDocument();

      await user.click(await findByRole("button", { name: "Refresh installed fonts" }));

      expect(await screen.findByRole("option", { name: "Iosevka" })).toBeInTheDocument();
    });

    it("says the list is not available when permission is refused", async () => {
      installFontQuery(vi.fn().mockRejectedValue(new Error("denied")));

      const { user, findByRole } = renderUI(<DocumentPanel />);
      await user.click(await findByRole("button", { name: "Refresh installed fonts" }));

      expect(await screen.findByRole("option", { name: "Not available" })).toBeDisabled();
      expect(screen.getByRole("option", { name: "monospace (default)" })).toBeInTheDocument();
    });

    it("says it is loading until the list arrives, and nothing else", () => {
      installFontQuery(() => new Promise(() => {}));
      renderUI(<DocumentPanel />);

      const options = within(screen.getByLabelText("Font family"))
        .getAllByRole("option")
        .map((o) => o.textContent);
      expect(options).toEqual(["monospace (default)", "Loading…"]);
      expect(screen.getByRole("option", { name: "Loading…" })).toBeDisabled();
    });

    it("lists the default first, then the installed families", async () => {
      installFontQuery(
        vi.fn().mockResolvedValue([{ family: "Iosevka" }, { family: "Berkeley Mono" }]),
      );
      const { store } = renderUI(<DocumentPanel />);
      store.setFont({ family: "Iosevka" });

      await screen.findByRole("option", { name: "Iosevka" });
      expect(
        within(screen.getByLabelText("Font family"))
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["monospace (default)", "Berkeley Mono", "Iosevka"]);
    });

    it("lists the default once when it is installed too", async () => {
      installFontQuery(
        vi.fn().mockResolvedValue([{ family: "Iosevka" }, { family: "Berkeley Mono" }]),
      );
      const { store } = renderUI(<DocumentPanel />);
      act(() => {
        store.resolveDefaultFont("Iosevka");
      });

      await screen.findByRole("option", { name: "Berkeley Mono" });
      expect(
        within(screen.getByLabelText("Font family"))
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["Iosevka (default)", "Berkeley Mono"]);
    });

    it("marks the plate's font when this machine does not have it", async () => {
      installFontQuery(vi.fn().mockResolvedValue([{ family: "Iosevka" }]));
      const { store } = renderUI(<DocumentPanel />);
      store.setFont({ family: "Iosevka Term" });

      expect(
        await screen.findByRole("option", { name: "Iosevka Term (not installed)" }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Font family")).toHaveValue("Iosevka Term");
      expect(
        within(screen.getByLabelText("Font family"))
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["Iosevka Term (not installed)", "monospace (default)", "Iosevka"]);
    });

    it("makes ambiguous characters wide straight away when nothing is in the way", async () => {
      const { store, user } = renderUI(<DocumentPanel />);

      await user.selectOptions(screen.getByLabelText("Ambiguous"), "Wide (2 cells)");

      expect(store.getState().plate.font.ambiguousWidth).toBe(2);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("asks first when making them wide would overwrite something", async () => {
      const { store, user } = renderUI(<DocumentPanel />);
      store.setCursor(0, 0);
      store.typeText("─x");

      await user.selectOptions(screen.getByLabelText("Ambiguous"), "Wide (2 cells)");

      const dialog = screen.getByRole("dialog", { name: "Ambiguous Width" });
      expect(dialog).toHaveTextContent("overwrites 1 character");
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(store.getState().plate.font.ambiguousWidth).toBe(1);

      await user.selectOptions(screen.getByLabelText("Ambiguous"), "Wide (2 cells)");
      await user.click(screen.getByRole("button", { name: "Change" }));
      expect(store.getState().plate.font.ambiguousWidth).toBe(2);
      expect(screen.getByLabelText("Ambiguous")).toHaveValue("2");
    });

    it("shows no refresh button when the browser cannot list fonts", () => {
      renderUI(<DocumentPanel />);

      expect(
        screen.queryByRole("button", { name: "Refresh installed fonts" }),
      ).not.toBeInTheDocument();
    });
  });

  it("renders the title into the plate", async () => {
    const { store, user } = renderUI(<DocumentPanel />);
    await user.type(screen.getByLabelText("Title text"), "HI");

    // The title is composited into the flattened plate, not stored in a layer.
    expect(store.getState().plate.title.text).toBe("HI");
  });
});
