import { act, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { EMPTY } from "@/core/grid";
import { MAX_FONT_SIZE, MIN_FONT_SIZE } from "@/render/metrics";
import { fontPermission, layerCharAt, renderUI } from "@/test/utils";
import { installedFonts } from "@/ui/fonts";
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
  it("is titled Document and holds the size, the font and the frame, in that order", () => {
    renderUI(<DocumentPanel />);

    expect(screen.getByRole("button", { name: /^Document/ })).toBeInTheDocument();
    const body = document.querySelector(".panel-body") as HTMLElement;
    const groups = [...body.querySelectorAll(":scope > fieldset > legend")];
    expect(groups.map((legend) => legend.textContent)).toEqual(["Font", "Frame"]);
    // The size is loose rows above them, in no group of its own.
    expect(body.firstElementChild).toContainElement(screen.getByLabelText("Canvas width"));
  });

  describe("the size", () => {
    it("labels the size boxes with what they hold", () => {
      renderUI(<DocumentPanel />);
      const rowOf = (label: string) => screen.getByLabelText(label).closest(".row") as HTMLElement;

      expect(rowOf("Canvas width")).toHaveTextContent(/^Width\s*columns$/);
      expect(rowOf("Canvas height")).toHaveTextContent(/^Height\s*rows$/);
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

    it("keeps the size fields within the plate's limits", () => {
      renderUI(<DocumentPanel />);
      const width = screen.getByLabelText("Canvas width");

      expect(width).toHaveAttribute("min", "1");
      expect(width).toHaveAttribute("max", "1000");
    });
  });

  describe("the font", () => {
    it("is the plate's", () => {
      const { store } = renderUI(<DocumentPanel />);

      expect(screen.getByLabelText("Font family")).toHaveValue(store.getState().plate.font.family);
      expect(screen.getByLabelText("Font size")).toBeInTheDocument();
      expect(screen.getByLabelText("Letter spacing")).toBeInTheDocument();
      expect(screen.getByLabelText("Line height")).toBeInTheDocument();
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

    it("keeps every font setting in the one group, as Settings does", () => {
      renderUI(<DocumentPanel />);
      const font = within(screen.getByRole("group", { name: "Font" }));

      expect(font.getByLabelText("Font family")).toBeInTheDocument();
      expect(font.getByLabelText("Font size")).toBeInTheDocument();
      expect(font.getByLabelText("Letter spacing")).toBeInTheDocument();
      expect(font.getByLabelText("Line height")).toBeInTheDocument();
      expect(font.getByLabelText("Ambiguous width")).toBeInTheDocument();
      expect(font.getByLabelText("Block drawing")).toBeInTheDocument();
      expect(font.getByRole("button", { name: "Reset" })).toBeInTheDocument();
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

      fontPermission("granted");

      renderUI(<DocumentPanel />);

      // No press: once allowed the list simply answers, and being made to
      // ask for what the app can fetch by itself is a button for nothing.
      expect(await screen.findByRole("option", { name: "Iosevka" })).toBeInTheDocument();
      expect(queryLocalFonts).toHaveBeenCalledOnce();
    });

    it("leaves the browser unasked until the fonts are asked for", async () => {
      // Anything opened by a click may prompt; a panel opening is no reason to.
      const queryLocalFonts = vi.fn().mockResolvedValue([{ family: "Iosevka" }]);
      installFontQuery(queryLocalFonts);
      fontPermission("prompt");
      const { user } = renderUI(<DocumentPanel />);

      expect(
        await screen.findByRole("option", { name: "Permission needed: press Refresh" }),
      ).toBeDisabled();
      expect(queryLocalFonts).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Refresh installed fonts" }));
      expect(await screen.findByRole("option", { name: "Iosevka" })).toBeInTheDocument();
    });

    it("refills the list when the fonts are read again anywhere", async () => {
      const queryLocalFonts = vi.fn().mockResolvedValue([{ family: "Iosevka" }]);
      installFontQuery(queryLocalFonts);

      renderUI(<DocumentPanel />);
      await screen.findByRole("option", { name: "Iosevka" });

      // The Font Browser's Refresh, or the app coming back to the front.
      queryLocalFonts.mockResolvedValue([{ family: "Iosevka" }, { family: "Berkeley Mono" }]);
      await act(async () => {
        await installedFonts(true);
      });

      expect(await screen.findByRole("option", { name: "Berkeley Mono" })).toBeInTheDocument();
    });

    it("asks for a Refresh when the browser turns the list down", async () => {
      // What a browser does with no user gesture behind the call.
      installFontQuery(vi.fn().mockRejectedValue(new Error("gesture required")));

      renderUI(<DocumentPanel />);

      expect(
        await screen.findByRole("option", { name: "Permission needed: press Refresh" }),
      ).toBeDisabled();
      expect(screen.getByRole("option", { name: "Monospace (system)" })).toBeInTheDocument();
    });

    it("says when the browser has been told not to list fonts", async () => {
      installFontQuery(vi.fn().mockResolvedValue([]));
      fontPermission("denied");

      renderUI(<DocumentPanel />);

      expect(
        await screen.findByRole("option", {
          name: "Font permission denied",
        }),
      ).toBeDisabled();
    });

    it("says so where the browser cannot list fonts at all", () => {
      renderUI(<DocumentPanel />);

      expect(
        screen.getByRole("option", { name: "This browser does not allow font access" }),
      ).toBeDisabled();
      expect(screen.queryByRole("button", { name: "Refresh installed fonts" })).toBeNull();
    });

    it("opens the Font Browser from the three dots", async () => {
      const { user, store } = renderUI(<DocumentPanel />);

      await user.click(screen.getByRole("button", { name: "Browse fonts…" }));

      expect(store.getState().fontsOpen).toBe(true);
    });

    it("says it is loading until the list arrives, and nothing else", () => {
      installFontQuery(() => new Promise(() => {}));
      renderUI(<DocumentPanel />);

      const options = within(screen.getByLabelText("Font family"))
        .getAllByRole("option")
        .map((o) => o.textContent);
      expect(options).toEqual(["Monospace (system)", "Loading…"]);
      expect(screen.getByRole("option", { name: "Loading…" })).toBeDisabled();
    });

    it("lists the system face first, then the installed families", async () => {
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
      ).toEqual(["Monospace (system)", "Berkeley Mono", "Iosevka"]);
    });

    it("lists the system face once when it is installed too", async () => {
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
      ).toEqual(["Iosevka (system)", "Berkeley Mono"]);
    });

    it("lists a default font from Settings with the rest, not as the system's", async () => {
      installFontQuery(
        vi.fn().mockResolvedValue([{ family: "Iosevka" }, { family: "Berkeley Mono" }]),
      );
      const { store } = renderUI(<DocumentPanel />);
      act(() => {
        const { prefs } = store.getState();
        store.applySettings({
          ...prefs,
          newDocument: {
            ...prefs.newDocument,
            font: { ...prefs.newDocument.font, family: "Iosevka" },
          },
        });
      });

      await screen.findByRole("option", { name: "Berkeley Mono" });
      expect(
        within(screen.getByLabelText("Font family"))
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["Monospace (system)", "Berkeley Mono", "Iosevka"]);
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
      ).toEqual(["Iosevka Term (not installed)", "Monospace (system)", "Iosevka"]);
    });

    it("makes ambiguous characters wide straight away when nothing is in the way", async () => {
      const { store, user } = renderUI(<DocumentPanel />);

      await user.selectOptions(screen.getByLabelText("Ambiguous width"), "Wide (2 cells)");

      expect(store.getState().plate.font.ambiguousWidth).toBe(2);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("asks first when making them wide would overwrite something", async () => {
      const { store, user } = renderUI(<DocumentPanel />);
      store.setCursor(0, 0);
      store.typeText("─x");

      await user.selectOptions(screen.getByLabelText("Ambiguous width"), "Wide (2 cells)");

      const dialog = screen.getByRole("dialog", { name: "Ambiguous Width" });
      expect(dialog).toHaveTextContent("overwrites 1 character");
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(store.getState().plate.font.ambiguousWidth).toBe(1);

      await user.selectOptions(screen.getByLabelText("Ambiguous width"), "Wide (2 cells)");
      await user.click(screen.getByRole("button", { name: "Change" }));
      expect(store.getState().plate.font.ambiguousWidth).toBe(2);
      expect(screen.getByLabelText("Ambiguous width")).toHaveValue("2");
    });

    it("keeps the three dots where the browser cannot list fonts", () => {
      renderUI(<DocumentPanel />);

      // The window still has the default font to show, and says why it has no more.
      expect(screen.getByRole("button", { name: "Browse fonts…" })).toBeInTheDocument();
    });
  });

  describe("the frame", () => {
    it("labels the margin boxes with what they hold", () => {
      renderUI(<DocumentPanel />);
      const rowOf = (label: string) => screen.getByLabelText(label).closest(".row") as HTMLElement;

      // A row per box, as the Canvas Size dialog has the size, under the one Margin label.
      expect(rowOf("Margin columns")).toHaveTextContent(/^Margin\s*columns$/);
      expect(rowOf("Margin rows")).toHaveTextContent(/^rows$/);
    });

    it("masks the frame without erasing what is drawn there", async () => {
      const { store, user } = renderUI(<DocumentPanel />);
      store.setCursor(0, 0);
      store.typeText("o");

      await user.click(screen.getByRole("checkbox", { name: "Mask the frame" }));

      expect(store.getState().plate.frame.masked).toBe(true);
      expect(store.composited().chars[0]).toBe(EMPTY);
      expect(layerCharAt(0, 0)).toBe("o");
    });

    it("turns the frame off, greying out its settings and keeping them", async () => {
      const { store, user } = renderUI(<DocumentPanel />);

      await user.click(screen.getByRole("checkbox", { name: "Use frame" }));

      expect(store.getState().plate.frame.enabled).toBe(false);
      expect(screen.getByLabelText("Border style")).toBeDisabled();
      expect(screen.getByLabelText("Margin columns")).toBeDisabled();
      expect(screen.getByLabelText("Title text")).toBeDisabled();
      expect(screen.getByRole("checkbox", { name: "Mask the frame" })).toBeDisabled();
      expect(screen.getByLabelText("Margin columns")).toHaveValue(4);

      await user.click(screen.getByRole("checkbox", { name: "Use frame" }));
      expect(screen.getByLabelText("Border style")).toBeEnabled();
    });

    it("changes the border style, with none as one of the choices", async () => {
      const { store, user } = renderUI(<DocumentPanel />);
      const border = screen.getByLabelText("Border style");

      await user.selectOptions(border, "double");
      expect(store.getState().plate.frame.border).toBe("double");

      await user.selectOptions(border, BORDER_NONE_ID);
      expect(store.getState().plate.frame.border).toBe(BORDER_NONE_ID);
      // There is no Show checkbox any more: none is how a rule is turned off.
      expect(screen.queryByLabelText("Show")).not.toBeInTheDocument();
    });

    it("sets the margin on each axis", async () => {
      const { store, user } = renderUI(<DocumentPanel />);

      await setNumber(user, screen.getByLabelText("Margin columns"), "4");
      await setNumber(user, screen.getByLabelText("Margin rows"), "3");

      expect(store.getState().plate.frame.inset).toEqual({ x: 4, y: 3 });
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

    it("opens with the frame's switch and ends with the mask", () => {
      renderUI(<DocumentPanel />);
      const group = screen.getByRole("group", { name: "Frame" });
      const controls = [...group.querySelectorAll("button, input, select, textarea")];

      expect(controls.at(0)).toHaveAccessibleName("Use frame");
      expect(controls.at(-1)).toHaveAccessibleName("Mask the frame");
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
          const frame = within(screen.getByRole("group", { name: "Frame" }));

          expect(frame.queryByRole("button", { name: "left" })).not.toBeInTheDocument();
          expect(frame.queryByRole("button", { name: "center" })).not.toBeInTheDocument();
          expect(screen.queryByLabelText(`${which} color`)).not.toBeInTheDocument();
        });
      });
    }

    it("renders the title into the plate", async () => {
      const { store, user } = renderUI(<DocumentPanel />);
      await user.type(screen.getByLabelText("Title text"), "HI");

      // The title is composited into the flattened plate, not stored in a layer.
      expect(store.getState().plate.title.text).toBe("HI");
    });
  });
});
