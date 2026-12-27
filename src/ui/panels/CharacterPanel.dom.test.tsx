import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { loadCatalog } from "@/core/characters";
import { ATTR_ITALIC, ATTR_STRIKE, getCell } from "@/core/grid";
import { activeLayer } from "@/core/plate";
import { PALETTE_SLOT_NAMES } from "@/core/themes";
import { installFontFile } from "@/test/fontFile";
import { resizeObserved } from "@/test/setup";
import {
  drawAnywhere,
  fontPermission,
  installDesktopBridge,
  installGlyphCanvas,
  layerCharAt,
  renderUI,
} from "@/test/utils";
import { drawableGlyphs } from "@/ui/drawableGlyphs";
import { CharacterPanel } from "@/ui/panels/CharacterPanel";

/** The catalogue loads asynchronously; wait for the grid's first heading. */
async function whenLoaded(): Promise<void> {
  await waitFor(() => {
    expect(document.querySelector(".char-line-head")).not.toBeNull();
  });
}

/** The scrolling grid. */
function grid(): ReturnType<typeof within> {
  return within(document.querySelector(".char-grid") as HTMLElement);
}

/** The characters in the grid, in order. */
function cells(): string[] {
  return [...document.querySelectorAll(".char-cell")].map((c) => c.textContent ?? "");
}

/** The headings, block labels and empty notices, in order, as kind:text. */
function lines(): string[] {
  return [
    ...document.querySelectorAll(".char-line-head, .char-line-section, .char-line-empty"),
  ].map((line) => `${line.className.replace("char-line char-line-", "")}:${line.textContent}`);
}

/**
 * Make the plate's font one whose character map holds `runs`, and nothing
 * else. Its file is read in the background, so wait for what it changes.
 */
function plateFont(
  store: ReturnType<typeof renderUI>["store"],
  runs: Array<[number, number]>,
): void {
  installFontFile("Test Mono", runs);
  store.setFont({ family: "Test Mono" });
}

const BASIC_LATIN: [number, number] = [0x20, 0x7e];
const LIGHT_LINES: [number, number] = [0x2500, 0x2503];

// The border is an overlay over every layer; these tests are about other
// things, so they work on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

describe("CharacterPanel", () => {
  it("opens on Recent, which is empty for a fresh profile", async () => {
    renderUI(<CharacterPanel />);
    await whenLoaded();

    expect(screen.getByLabelText("Category")).toHaveValue("recent");
    expect(lines()).toEqual(["head:Recent", "empty:No glyphs found"]);
  });

  it("lists a category's characters", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    await user.selectOptions(screen.getByLabelText("Category"), "box");

    await waitFor(() => {
      expect(screen.getByTitle(/^Box Drawings Light Horizontal U\+2500$/)).toBeInTheDocument();
    });
  });

  it("lists Recent and Used above the groups, and the categories under their groups", async () => {
    renderUI(<CharacterPanel />);
    await whenLoaded();

    const select = screen.getByLabelText("Category");
    const top = [...select.children].filter(
      (c) => c.tagName === "OPTION" && !(c as HTMLOptionElement).hidden,
    );
    expect(top.map((o) => o.textContent)).toEqual(["Recent", "Used"]);
    const groups = [...select.querySelectorAll("optgroup")].map((g) => g.label);
    expect(groups).toEqual(["Drawing", "Symbols", "Text", "Code Pages"]);
    expect(
      within(select).getByRole("option", { name: "Box Drawing" }).parentElement,
    ).toHaveAttribute("label", "Drawing");
    expect(within(select).getByRole("option", { name: "CP437" }).parentElement).toHaveAttribute(
      "label",
      "Code Pages",
    );
  });

  it("sets the catalogue in the brush's style, except what the app draws itself", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    store.setBrushAttrs(ATTR_ITALIC | ATTR_STRIKE);

    await user.selectOptions(screen.getByLabelText("Category"), "shapes");
    const circle = await screen.findByTitle(/^White Circle U\+25CB$/);
    const host = circle.closest(".char-grid") as HTMLElement;
    expect(host.style.getPropertyValue("--glyph-slant")).toBe("italic");
    expect(host.style.getPropertyValue("--glyph-line")).toBe("line-through");
    expect(circle).not.toHaveClass("char-block");
    expect(screen.getByTitle(/^Black Lower Right Triangle U\+25E2$/)).toHaveClass("char-block");

    await user.selectOptions(screen.getByLabelText("Category"), "box");
    expect(await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/)).toHaveClass(
      "char-block",
    );

    await user.selectOptions(screen.getByLabelText("Category"), "blocks");
    const block = await screen.findByTitle(/^Full Block U\+2588$/);
    // The canvas fills a block as a shape, so the picker leaves it plain.
    expect(block).toHaveClass("char-block");
  });

  it("sets the block elements in the brush's style too, while the font draws them", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    store.setFont({ blocks: "font" });

    await user.selectOptions(screen.getByLabelText("Category"), "blocks");

    expect(await screen.findByTitle(/^Full Block U\+2588$/)).not.toHaveClass("char-block");
  });

  describe("headings", () => {
    it("heads a category with its name", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "legacy");

      await waitFor(() => {
        expect(lines()[0]).toBe("head:Legacy Computing");
      });
    });

    it("lists the font's own glyphs and another font's together", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      plateFont(store, [BASIC_LATIN, LIGHT_LINES]);

      await user.selectOptions(screen.getByLabelText("Category"), "box");

      await waitFor(() => {
        expect(lines()).toEqual(["head:Box Drawing"]);
      });
      // In code point order, the borrowed ┄ straight after the font's own.
      expect(cells().slice(0, 5)).toEqual(["─", "━", "│", "┃", "┄"]);
    });

    it("keeps the heading over a list with nothing in it", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "used");

      await waitFor(() => {
        expect(lines()).toEqual(["head:Used", "empty:No glyphs found"]);
      });
    });

    it("leaves out what no font can draw", async () => {
      installGlyphCanvas({ missing: ["\u25C9"] });
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      plateFont(store, [BASIC_LATIN]);

      await user.selectOptions(screen.getByLabelText("Category"), "shapes");

      await waitFor(() => {
        expect(cells()).toContain("●");
        expect(cells()).not.toContain("◉");
      });
    });
    it("leaves out what no font can draw where the font cannot be read, as in the browser", async () => {
      // A panel from an earlier test can finish measuring after the reset,
      // with the canvas that drew everything; forget it.
      drawableGlyphs.reset();
      installGlyphCanvas({ missing: ["\u25C9"] });
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "shapes");

      // Which characters those are is measured across the whole catalogue in
      // the background, and the panel waits on that alone here.
      await waitFor(
        () => {
          expect(cells()).toContain("●");
          expect(cells()).not.toContain("◉");
        },
        { timeout: 5000 },
      );
    });

    it("keeps what the app draws for the document, whether or not a font can draw it", async () => {
      // The whole of Box Drawing is drawn by the app, so no font needs it
      // while the document has the app draw it; left to the font, the
      // canvas would show a box, and so would the picker.
      drawableGlyphs.reset();
      installGlyphCanvas({ missing: ["\u2501"] });
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      plateFont(store, [BASIC_LATIN]);

      await user.selectOptions(screen.getByLabelText("Category"), "box");

      await waitFor(() => {
        expect(cells()).toContain("─");
        expect(cells()).toContain("━");
      });

      act(() => {
        store.setFont({ blocks: "font" });
      });
      await waitFor(() => {
        expect(cells()).toContain("─");
        expect(cells()).not.toContain("━");
      });
    });
  });

  describe("drawn cells", () => {
    it("draws a cell as the canvas draws it while the document has the app draw blocks", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "box");

      const cell = () => screen.getByTitle(/^Box Drawings Light Horizontal U\+2500$/);
      await waitFor(() => {
        expect(cell().querySelector("svg")).not.toBeNull();
      });
      expect(cell()).toHaveTextContent("─");

      act(() => {
        store.setFont({ blocks: "font" });
      });
      await waitFor(() => {
        expect(cell().querySelector("svg")).toBeNull();
      });
      expect(cell()).toHaveTextContent("─");
    });
  });

  describe("block labels", () => {
    it("labels each block of a category made of several", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "shapes");

      await waitFor(() => {
        expect(lines().slice(0, 2)).toEqual(["head:Geometric Shapes", "section:Geometric Shapes"]);
      });
    });

    it("labels nothing in a category of one block", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "box");

      await waitFor(() => {
        expect(lines()).toEqual(["head:Box Drawing"]);
      });
    });
  });

  describe("search", () => {
    it("searches across the whole catalogue, whatever the category", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "arrows");

      await user.type(screen.getByLabelText("Search characters"), "heavy horizontal");

      await waitFor(() => {
        expect(screen.getByTitle(/^Box Drawings Heavy Horizontal U\+2501$/)).toBeInTheDocument();
      });
    });

    it("sets the category aside while it searches, and brings it back after", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "arrows");
      const category = screen.getByLabelText("Category") as HTMLSelectElement;

      await user.type(screen.getByLabelText("Search characters"), "star");
      expect(category).toBeDisabled();
      expect(category.selectedOptions[0]).toHaveTextContent("All categories");

      await user.click(screen.getByRole("button", { name: "Clear" }));
      expect(screen.getByLabelText("Search characters")).toHaveValue("");
      expect(category).toBeEnabled();
      expect(category).toHaveValue("arrows");
    });

    it("clears on Escape", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      const search = screen.getByLabelText("Search characters");

      await user.type(search, "star{Escape}");

      expect(search).toHaveValue("");
    });

    it("leaves Escape to an input method that is composing", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      const search = screen.getByLabelText("Search characters");

      await user.type(search, "star");
      fireEvent.keyDown(search, { key: "Escape", isComposing: true, keyCode: 229 });

      expect(search).toHaveValue("star");
    });

    it("disables Clear while there is nothing to clear", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      const clear = screen.getByRole("button", { name: "Clear" });
      expect(clear).toBeDisabled();

      await user.type(screen.getByLabelText("Search characters"), "x");
      expect(clear).toBeEnabled();
    });

    it("says plainly when nothing matches", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.type(screen.getByLabelText("Search characters"), "zzzznotacharacter");

      await waitFor(() => {
        expect(lines()).toEqual(["empty:No matches"]);
      });
    });

    it("groups what it finds by category, and by block within one", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.type(screen.getByLabelText("Search characters"), "heavy horizontal");

      await waitFor(() => {
        expect(lines()).toEqual([
          "head:Box Drawing",
          "head:Legacy Computing",
          "section:Symbols for Legacy Computing",
        ]);
      });
    });
  });

  describe("skin tones", () => {
    it("shows each emoji that takes a tone once, in the chosen tone", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Skin tone"), "2");
      await user.type(screen.getByLabelText("Search characters"), "waving hand");

      await waitFor(() => {
        expect(cells()).toEqual(["👋🏽"]);
      });
      expect(screen.getByTitle(/^Waving Hand: Medium Skin Tone/)).toBeInTheDocument();
      expect(store.getState().prefs.skinTone).toBe(2);
    });

    it("shows the default yellow until a tone is chosen", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      expect(screen.getByLabelText("Skin tone")).toHaveValue("");
      await user.type(screen.getByLabelText("Search characters"), "waving hand");

      await waitFor(() => {
        expect(cells()).toEqual(["👋"]);
      });
    });

    it("shows each tone on a sample emoji", async () => {
      renderUI(<CharacterPanel />);

      const options = within(screen.getByLabelText("Skin tone")).getAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual([
        "👋 Default",
        "👋🏻 Light",
        "👋🏼 Medium-light",
        "👋🏽 Medium",
        "👋🏾 Medium-dark",
        "👋🏿 Dark",
      ]);
    });

    it("leaves an emoji without tones as it is", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Skin tone"), "4");

      await user.type(screen.getByLabelText("Search characters"), "water wave");

      await waitFor(() => {
        expect(cells()).toContain("🌊");
      });
    });

    it("tones the brush's emoji along with the grid", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.chooseBrushChar("👋");

      await user.selectOptions(screen.getByLabelText("Skin tone"), "2");
      expect(store.getState().brush.char).toBe("👋🏽");
      expect(document.querySelector("[data-selection-glyph]")).toHaveTextContent("👋🏽");

      await user.selectOptions(screen.getByLabelText("Skin tone"), "");
      expect(store.getState().brush.char).toBe("👋");
    });

    it("leaves a brush that takes no tone as it is", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.chooseBrushChar("─");
      store.setTool("erase");

      await user.selectOptions(screen.getByLabelText("Skin tone"), "2");
      expect(store.getState().brush.char).toBe("─");
      expect(store.getState().tool).toBe("erase");
    });
  });

  describe("the selection line", () => {
    it("names the selected character and its code point", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();

      store.setBrushChar("─");

      const line = document.querySelector(".char-selection") as HTMLElement;
      await waitFor(() => {
        expect(line).toHaveTextContent("Box Drawings Light Horizontal");
      });
      expect(line).toHaveTextContent("U+2500");
    });

    it("names the plate's font when the font has the character", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await plateFont(store, [BASIC_LATIN]);

      store.setBrushChar("A");

      await waitFor(() => {
        expect(document.querySelector(".char-selection")).toHaveTextContent("U+0041 · Test Mono");
      });
    });

    it("names no font where it cannot tell which drew the character", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await plateFont(store, [BASIC_LATIN]);

      store.setBrushChar("⌘");

      await waitFor(() => {
        expect(document.querySelector(".char-selection")).toHaveTextContent("U+2318");
      });
      expect(document.querySelector(".char-selection")).not.toHaveTextContent("·");
    });

    it("calls a block the app draws built in, as the magnifier does", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();

      store.setBrushChar("█");

      await waitFor(() => {
        expect(document.querySelector(".char-selection")).toHaveTextContent(
          "U+2588 · Built-in glyph",
        );
      });
    });

    it("draws a character the app draws itself, as the grid does, not in the font", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();

      store.setBrushChar("\u{1FB26}");

      const glyph = document.querySelector("[data-selection-glyph]") as HTMLElement;
      await waitFor(() => {
        expect(glyph.querySelector("svg.cell-glyph")).not.toBeNull();
      });
      // The character stays, clipped away, for whatever reads the button as text.
      expect(glyph.querySelector(".char-cell-text")).toHaveTextContent("\u{1FB26}");
    });

    it("asks the desktop which font drew it, where it can", async () => {
      installDesktopBridge({ renderedFonts: async () => ["Apple Symbols"] });
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();

      store.setBrushChar("⌘");

      await waitFor(() => {
        expect(document.querySelector(".char-selection")).toHaveTextContent(
          "U+2318 · Apple Symbols",
        );
      });
    });

    it("says so when nothing is selected", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();

      store.setBrushChar("");

      expect(document.querySelector(".char-selection")).toHaveTextContent("No character selected");
    });

    describe("clicking the character", () => {
      const glyph = () => screen.getByRole("button", { name: "Selected character" });

      it("types it in the Text tool as a click in the grid does, and shows it", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        act(() => {
          store.setBrushChar("─");
          store.setTool("type");
          store.setCursor(1, 0);
        });

        await user.click(glyph());

        expect(store.getState().tool).toBe("type");
        expect(getCell(activeLayer(store.getState().plate).grid, 1, 0).char).toBe("─");
        await waitFor(() => {
          expect(screen.getByLabelText("Category")).toHaveValue("box");
        });
      });

      it("hands a tool that would not draw it over to the brush", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        act(() => {
          store.setBrushChar("─");
          store.setTool("erase");
        });

        await user.click(glyph());

        expect(store.getState().tool).toBe("brush");
      });

      it("shows it in its category, out of a search", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        await user.type(screen.getByLabelText("Search characters"), "heart");
        act(() => {
          store.chooseBrushChar("─");
        });

        await user.click(glyph());

        await waitFor(() => {
          expect(screen.getByLabelText("Category")).toHaveValue("box");
        });
        expect(screen.getByLabelText("Search characters")).toHaveValue("");
        const cell = document.querySelector('.char-cell[aria-pressed="true"]') as HTMLElement;
        expect(cell).toHaveTextContent("─");
      });

      it("finds an emoji in a skin tone under its untoned self", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        act(() => {
          store.setSkinTone(2);
          store.chooseBrushChar("\u{1F44B}\u{1F3FD}");
        });

        await user.click(glyph());

        await waitFor(() => {
          expect(screen.getByLabelText("Category")).toHaveValue("emoji");
        });
        expect(store.getState().brush.char).toBe("\u{1F44B}\u{1F3FD}");
      });

      it("takes the skin tone of the emoji it was asked to show", async () => {
        const { store } = renderUI(<CharacterPanel />);
        await whenLoaded();
        act(() => {
          store.setSkinTone(0);
          store.chooseBrushChar("\u{1F44B}\u{1F3FF}");
          store.revealInPicker("\u{1F44B}\u{1F3FF}");
        });

        await waitFor(() => {
          expect(store.getState().prefs.skinTone).toBe(4);
        });
        expect(store.getState().brush.char).toBe("\u{1F44B}\u{1F3FF}");
        expect(screen.getByLabelText("Skin tone")).toHaveValue("4");
      });

      it("magnifies the character beside the sidebar while it is hovered", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        act(() => {
          store.chooseBrushChar("╔");
        });

        await user.hover(glyph());
        const magnifier = screen.getByRole("tooltip");
        expect(magnifier).toHaveClass("char-magnifier-beside");
        expect(magnifier).toHaveTextContent("Box Drawing");
        expect(glyph()).not.toHaveAttribute("title");

        await user.unhover(glyph());
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      });

      it("goes to the character's block, not to a view that lists it again", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        await user.selectOptions(screen.getByLabelText("Category"), "cp437");

        act(() => {
          store.chooseBrushChar("─");
          store.revealInPicker("─");
        });

        await waitFor(() => {
          expect(screen.getByLabelText("Category")).toHaveValue("box");
        });
      });

      it("opens the panel to show a character asked for while it is folded", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        await user.click(screen.getByRole("button", { name: "Characters" }));
        expect(screen.queryByLabelText("Category")).not.toBeInTheDocument();

        act(() => {
          store.chooseBrushChar("─");
          store.revealInPicker("─");
        });

        await waitFor(() => {
          expect(screen.getByLabelText("Category")).toHaveValue("box");
        });
      });

      it("says so when the character is not in the list", async () => {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        act(() => {
          store.chooseBrushChar("\u{E000}");
        });

        await user.click(glyph());

        await waitFor(() => {
          expect(store.getState().message).toBe("U+E000 is not in the character list");
        });
      });

      it("cannot be clicked with no character", async () => {
        const { store } = renderUI(<CharacterPanel />);
        await whenLoaded();

        act(() => {
          store.setBrushChar("");
        });

        expect(screen.getByRole("button", { name: "No character selected" })).toBeDisabled();
      });
    });
  });

  describe("the grid", () => {
    it("builds only the lines on screen, however long the list is", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "emoji");

      // A couple of screenfuls of cells, not a couple of thousand.
      await waitFor(() => {
        expect(cells().length).toBeGreaterThan(0);
      });
      expect(cells().length).toBeLessThan(400);
    });

    it("gives the spacer the height of the whole list", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "box");

      // The heading, then twelve columns of 19px rows.
      const sizer = document.querySelector(".char-grid-sizer") as HTMLElement;
      await waitFor(() => {
        expect(sizer.style.height).toBe(`${17 + Math.ceil(128 / 12) * 19}px`);
      });
    });

    it("measures the frame that is on screen after a collapse and reopen", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      const title = screen.getByRole("button", { name: "Characters" });
      await user.click(title);
      expect(document.querySelector(".char-grid")).toBeNull();
      await user.click(title);

      // The column count comes from the frame's measured width, so an
      // observer left watching the frame that was unmounted would measure
      // nothing and lay the picker out one character to a row.
      const frame = document.querySelector(".char-grid") as HTMLElement;
      expect(resizeObserved.has(frame)).toBe(true);
      await waitFor(() => {
        const row = document.querySelector(".char-line-cells") as HTMLElement;
        expect(row.style.gridTemplateColumns).toBe("repeat(12, 1fr)");
      });
    });

    it("shows a later part of the list once it is scrolled to", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "emoji");
      await waitFor(() => {
        expect(cells().length).toBeGreaterThan(0);
      });
      const first = cells()[0];

      const frame = document.querySelector(".char-grid") as HTMLElement;
      frame.scrollTop = 4000;
      fireEvent.scroll(frame);

      await waitFor(() => {
        expect(cells()[0]).not.toBe(first);
      });
    });

    it("doubles the cell, the row and the character on the 2x toggle", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      const row = () => document.querySelector(".char-line-cells") as HTMLElement;
      await waitFor(() => {
        expect(row().style.height).toBe("19px");
      });
      expect(row().style.gridTemplateColumns).toBe("repeat(12, 1fr)");

      await user.click(screen.getByRole("button", { name: "2×" }));

      // Twice the row and half the columns, from the one multiplier, so the
      // stylesheet and the windowing cannot disagree about a cell.
      expect(row().style.height).toBe("38px");
      expect(row().style.gridTemplateColumns).toBe("repeat(6, 1fr)");
      const frame = document.querySelector(".char-grid") as HTMLElement;
      expect(frame.style.getPropertyValue("--char-cell")).toBe("38px");
      expect(frame.style.getPropertyValue("--char-size")).toBe("30px");
    });

    it("spaces the block labels off the rows, and grows them by half at 2x", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      // Two short blocks, so both labels are inside the rendered window.
      await user.selectOptions(screen.getByLabelText("Category"), "letterlike");
      const labels = () => [...document.querySelectorAll<HTMLElement>(".char-line-section")];
      await waitFor(() => {
        expect(labels().length).toBeGreaterThan(1);
      });

      // Less space under the heading than between one block and the next.
      const [first, second] = labels();
      expect(first!.style.paddingTop).toBe("4px");
      expect(second!.style.paddingTop).toBe("8px");
      expect(second!.style.paddingBottom).toBe("4px");
      expect(second!.style.height).toBe("27px");

      await user.click(screen.getByRole("button", { name: "2×" }));

      // The labels grow by half rather than doubling with the cells.
      const frame = document.querySelector(".char-grid") as HTMLElement;
      expect(frame.style.getPropertyValue("--char-label-scale")).toBe("1.5");
      expect((document.querySelector(".char-line-head") as HTMLElement).style.height).toBe(
        "25.5px",
      );
      await waitFor(() => {
        expect(labels()[0]!.style.paddingTop).toBe("6px");
      });
    });

    it("keeps the top character in view when the size changes", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "emoji");
      await waitFor(() => {
        expect(cells().length).toBeGreaterThan(0);
      });

      const frame = document.querySelector(".char-grid") as HTMLElement;
      frame.scrollTop = 1900;
      fireEvent.scroll(frame);
      await waitFor(() => {
        expect(cells().length).toBeGreaterThan(12);
      });
      // The first row in view, which may be partly scrolled past -- or just
      // below the top, when a block's label is what the top edge cuts.
      const rowAtTop = () =>
        [...document.querySelectorAll<HTMLElement>(".char-line-cells")].find((r) => {
          const top = Number.parseFloat(r.style.top);
          return frame.scrollTop < top + Number.parseFloat(r.style.height);
        });
      const top = rowAtTop()!.firstChild!.textContent;

      await user.click(screen.getByRole("button", { name: "2×" }));

      // The same offset on twice the row and half the columns would land
      // somewhere else entirely; this stays put.
      await waitFor(() => {
        expect([...rowAtTop()!.children].map((c) => c.textContent)).toContain(top);
      });
    });

    it("starts a new list back at the top", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "emoji");

      const frame = document.querySelector(".char-grid") as HTMLElement;
      frame.scrollTop = 4000;
      fireEvent.scroll(frame);
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      // Otherwise a short category opens scrolled past its own end.
      await waitFor(() => {
        expect(frame.scrollTop).toBe(0);
      });
      expect(screen.getByTitle(/^Box Drawings Light Horizontal U\+2500$/)).toBeInTheDocument();
    });

    it("stays where it is scrolled to when the plate is drawn on", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "emoji");
      await waitFor(() => {
        expect(cells().length).toBeGreaterThan(0);
      });

      const frame = document.querySelector(".char-grid") as HTMLElement;
      frame.scrollTop = 4000;
      fireEvent.scroll(frame);
      const before = store.getState().revision;
      await act(async () => {
        store.setCursor(0, 0);
        store.typeText("x");
      });

      // Drawing refreshes the list, but it is still the same list.
      expect(store.getState().revision).toBeGreaterThan(before);
      expect(frame.scrollTop).toBe(4000);
    });
  });

  it("picks a character as the brush on a single click", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");
    const cell = await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/);

    await user.click(cell);

    expect(store.getState().brush.char).toBe("─");
    expect(cell).toHaveAttribute("aria-pressed", "true");
  });
  it.each(["erase", "crop", "select", "dropper"] as const)(
    "reaches for the brush when a character is picked in the %s tool",
    async (tool) => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setTool(tool);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      await user.click(await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/));

      // Picking a character is something you do in order to draw with it,
      // and none of these would have drawn with it.
      expect(store.getState().tool).toBe("brush");
    },
  );

  it.each(["brush", "line", "box", "ellipse", "fill"] as const)(
    "leaves the %s tool selected, since it writes the character itself",
    async (tool) => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setTool(tool);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      await user.click(await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/));

      expect(store.getState().tool).toBe(tool);
    },
  );

  it("places a character on double-click without binding it first", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    store.setCursor(1, 1);
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");
    const cell = await screen.findByTitle(/^Box Drawings Light Vertical U\+2502$/);

    await user.dblClick(cell);

    expect(layerCharAt(1, 1)).toBe("│");
  });

  it("is one tab stop, on the brush's character, and moves on the arrows", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    store.setCursor(4, 4);
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");
    const vertical = await screen.findByTitle(/^Box Drawings Light Vertical U\+2502$/);
    store.setBrushChar("│");

    await waitFor(() => expect(vertical).toHaveAttribute("tabindex", "0"));
    const cells = [...document.querySelectorAll<HTMLElement>(".char-cell")];
    expect(cells.filter((cell) => cell.tabIndex === 0)).toEqual([vertical]);

    vertical.focus();
    // The set runs ─ ━ │, and the left edge holds.
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByTitle(/^Box Drawings Heavy Horizontal U\+2501$/)).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByTitle(/^Box Drawings Light Horizontal U\+2500$/)).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(vertical).toHaveFocus();

    // The arrows stay in the grid, and moving is not choosing.
    expect(store.getState().cursor).toMatchObject({ x: 4, y: 4 });
    expect(store.getState().brush.char).toBe("│");
  });

  it("shows characters placed earlier under Recent", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    // Placed newest first; shown in code point order, which is the reverse.
    store.notePlaced("☆");
    store.notePlaced("★");

    await waitFor(() => {
      expect(cells()).toEqual(["★", "☆"]);
    });

    await user.click(grid().getByText("★"));
    expect(store.getState().brush.char).toBe("★");
  });

  it("names a recent character rather than repeating its code point", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();

    store.notePlaced("\u2605");

    await waitFor(() => {
      expect(cells()).toEqual(["\u2605"]);
    });
    // Testing Library collapses the newline in the attribute to a space.
    expect(screen.getByTitle("Black Star U+2605")).toBeInTheDocument();
  });

  it("names a character the catalogue has no name for only once", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();
    store.notePlaced("\u{E000}");

    await waitFor(() => {
      expect(screen.getByTitle("U+E000")).toBeInTheDocument();
    });
  });

  it("keeps Recent in the same order as characters are added to it", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();

    store.notePlaced("★");
    store.notePlaced("☆");
    await waitFor(() => {
      expect(cells()).toEqual(["★", "☆"]);
    });

    // Using one that is already there must not shuffle the row under the
    // pointer; the palette stays where it was.
    store.notePlaced("★");
    expect(cells()).toEqual(["★", "☆"]);
  });

  it("does not count a character as recent just for being selected", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    // Not the Text tool, where a click types it.
    store.setTool("brush");
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");

    await user.click(await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/));
    expect(store.getState().brush.char).toBe("─");
    expect(store.getState().prefs.recentChars).toEqual([]);
  });

  it("counts it once it is actually placed", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    drawAnywhere();
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");

    // Double-clicking places it at the cursor, which is what Recent means.
    await user.dblClick(await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/));
    expect(store.getState().prefs.recentChars).toEqual(["─"]);
  });

  describe("showing a character the Character Lookup picked", () => {
    /** The cell for a character, by its catalogue name. */
    const cellNamed = (name: string) =>
      [...document.querySelectorAll<HTMLElement>(".char-cell")].find((c) =>
        c.title.startsWith(`${name}\n`),
      );

    it("opens its category and scrolls it into view, chosen", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();
      const catalog = await loadCatalog();
      const emoji = catalog.entries.filter((e) => e.categoryId === "emoji");
      const far = emoji[emoji.length - 1]!;

      act(() => {
        store.chooseBrushChar(far.char);
        store.revealInPicker(far.char);
      });

      await waitFor(() => {
        expect(cellNamed(far.name)).toHaveAttribute("aria-pressed", "true");
      });
      expect(screen.getByLabelText("Category")).toHaveValue("emoji");
      const frame = document.querySelector(".char-grid") as HTMLElement;
      expect(frame.scrollTop).toBeGreaterThan(0);
    });

    it("clears a search to do it", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.type(screen.getByLabelText("Search characters"), "heart");

      act(() => {
        store.chooseBrushChar("─");
        store.revealInPicker("─");
      });

      await waitFor(() => {
        expect(cellNamed("Box Drawings Light Horizontal")).toHaveAttribute("aria-pressed", "true");
      });
      expect(screen.getByLabelText("Search characters")).toHaveValue("");
      expect(screen.getByLabelText("Category")).toHaveValue("box");
    });

    it("leaves a collapsed sidebar collapsed", () => {
      const { store } = renderUI(<CharacterPanel />);
      act(() => {
        store.setSidebarCollapsed(true);
        store.revealInPicker("─");
      });
      expect(store.getState().sidebarCollapsed).toBe(true);
    });

    it("gives the brush the skin tone the picker shows it in", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();
      act(() => {
        store.setSkinTone(2);
        store.chooseBrushChar("\u{1F44B}");
        store.revealInPicker("\u{1F44B}");
      });

      await waitFor(() => {
        expect(store.getState().brush.char).toBe("\u{1F44B}\u{1F3FD}");
      });
    });
  });

  describe("the font's own list", () => {
    const permissions = Object.getOwnPropertyDescriptor(navigator, "permissions");
    afterEach(() => {
      Reflect.deleteProperty(window, "queryLocalFonts");
      if (permissions) Object.defineProperty(navigator, "permissions", permissions);
      else Reflect.deleteProperty(navigator, "permissions");
    });

    /** A local font API reporting one face of `family`, whose file holds `bytes`. */
    function installFace(family: string, bytes: ArrayBuffer): void {
      const face = {
        family,
        style: "Regular",
        postscriptName: family.replace(/\s/g, ""),
        blob: async () => ({ arrayBuffer: async () => bytes }) as unknown as Blob,
      };
      Object.defineProperty(window, "queryLocalFonts", {
        configurable: true,
        writable: true,
        value: async () => [face],
      });
    }

    async function chooseFont(user: ReturnType<typeof renderUI>["user"], name: string) {
      const option = await screen.findByRole("option", { name });
      await user.selectOptions(screen.getByLabelText("Category"), option);
    }

    it("lists every character the font has, under the categories' headings", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      plateFont(store, [[0x20, 0x21], LIGHT_LINES, [0xe000, 0xe000]]);

      await chooseFont(user, "Test Mono");

      await waitFor(() => {
        expect(lines()[0]).toBe("head:Box Drawing");
      });
      // No heading for the font itself: its name is in the select.
      expect(lines()).not.toContain("head:Test Mono");
      expect(lines()[lines().length - 1]).toBe("head:Uncategorized");
      expect(cells()).toEqual(["─", "━", "│", "┃", " ", "!", "\uE000"]);
    });

    it("has no entry for the browser's generic face, which has no file to read", async () => {
      const { store } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.setFont({ family: "monospace" });

      expect(screen.getAllByRole("option").map((o) => o.textContent)).not.toContain("monospace");
    });

    it("says so when the font is not installed", async () => {
      installFontFile("Other Mono", [BASIC_LATIN]);
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.setFont({ family: "Test Mono" });

      await chooseFont(user, "Test Mono (not installed)");

      await waitFor(() => {
        expect(lines()).toEqual(["empty:Test Mono is not installed"]);
      });
    });

    it("says so when the font's file cannot be read", async () => {
      installFace("Test Mono", new ArrayBuffer(4));
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.setFont({ family: "Test Mono" });

      await chooseFont(user, "Test Mono");

      await waitFor(() => {
        expect(lines()).toEqual(["empty:Test Mono could not be read"]);
      });
    });

    it("offers to allow font access, and lists the font once it is allowed", async () => {
      installFontFile("Test Mono", [LIGHT_LINES]);
      fontPermission("prompt");
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.setFont({ family: "Test Mono" });

      await chooseFont(user, "Test Mono");
      await user.click(await grid().findByRole("button", { name: "Allow font access" }));

      await waitFor(() => {
        expect(cells()).toEqual(["─", "━", "│", "┃"]);
      });
    });

    it("waits for a window out of sight to be shown, rather than offering to allow font access", async () => {
      // On the desktop, where nothing is asked, as Chromium does: no fonts
      // are listed for a page that cannot be seen.
      window.asciiPlates = {} as never;
      installFontFile("Test Mono", [LIGHT_LINES]);
      const list = (window as unknown as { queryLocalFonts: () => Promise<unknown> })
        .queryLocalFonts;
      let hidden = true;
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => (hidden ? "hidden" : "visible"),
      });
      Object.defineProperty(window, "queryLocalFonts", {
        configurable: true,
        writable: true,
        value: () => (hidden ? Promise.reject(new Error("Page needs to be visible.")) : list()),
      });
      try {
        const { store, user } = renderUI(<CharacterPanel />);
        await whenLoaded();
        store.setFont({ family: "Test Mono" });
        await chooseFont(user, "Test Mono");
        expect(screen.queryByRole("button", { name: "Allow font access" })).toBeNull();

        hidden = false;
        act(() => {
          document.dispatchEvent(new Event("visibilitychange"));
        });

        await waitFor(() => {
          expect(cells()).toEqual(["─", "━", "│", "┃"]);
        });
      } finally {
        Reflect.deleteProperty(document, "visibilityState");
      }
    });

    it("says when the browser was told not to allow font access", async () => {
      Object.defineProperty(window, "queryLocalFonts", {
        configurable: true,
        writable: true,
        value: async () => [],
      });
      fontPermission("denied");
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.setFont({ family: "Test Mono" });

      await chooseFont(user, "Test Mono");

      await waitFor(() => {
        expect(lines()).toEqual(["empty:Allow fonts in site settings, then reload the page"]);
      });
      expect(grid().queryByRole("button")).toBeNull();
    });

    it("says so where the browser cannot read fonts at all", async () => {
      Reflect.deleteProperty(window, "queryLocalFonts");
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      store.setFont({ family: "Test Mono" });

      await chooseFont(user, "Test Mono");

      await waitFor(() => {
        expect(lines()).toEqual(["empty:This browser does not allow font access"]);
      });
    });

    it("goes back to Recent when the font changes to one with no list", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      plateFont(store, [LIGHT_LINES]);
      await chooseFont(user, "Test Mono");

      store.setFont({ family: "monospace" });

      await waitFor(() => {
        expect(screen.getByLabelText("Category")).toHaveValue("recent");
      });
    });
  });

  describe("Used", () => {
    it("lists the characters the plate actually uses, in code point order", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      store.setCursor(0, 0);
      store.typeText("cab");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "used");

      await waitFor(() => {
        expect(cells()).toEqual(["a", "b", "c"]);
      });
    });

    it("counts each character once however often it appears", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      store.setCursor(0, 0);
      store.typeText("aaaa");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "used");

      await waitFor(() => {
        expect(cells()).toEqual(["a"]);
      });
    });

    it("leaves out the border, the title and the caption", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setFrameEnabled(true);
      store.setBorderStyle("single");
      store.setTextBlock("title", "T");
      store.setTextBlock("caption", "C");
      store.setCursor(0, 0);
      store.typeText("x");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "used");

      await waitFor(() => {
        expect(cells()).toEqual(["x"]);
      });
    });

    it("keeps a border character the art uses too", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setFrameEnabled(true);
      store.setBorderStyle("single");
      store.setCursor(0, 0);
      store.typeText("─");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "used");

      await waitFor(() => {
        expect(cells()).toEqual(["─"]);
      });
    });

    it("follows the plate as it is edited", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "used");
      await waitFor(() => {
        expect(lines()).toContain("empty:No glyphs found");
      });

      store.setCursor(0, 0);
      store.typeText("z");

      await waitFor(() => {
        expect(cells()).toEqual(["z"]);
      });
    });

    it("picks a character from the group as the brush", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      store.setCursor(0, 0);
      store.typeText("q");
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "used");
      await waitFor(() => {
        expect(cells()).toEqual(["q"]);
      });

      await user.click(grid().getByText("q"));

      expect(store.getState().brush.char).toBe("q");
    });
  });

  it("is not a drag source: a character is picked by clicking it", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");

    const cell = await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/);
    expect(cell).not.toHaveAttribute("draggable");
  });

  it("shows the characters in the plate's own font", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();

    store.setFont({ family: "IBM 3270" });

    // Quoted, because a bare `IBM 3270` is not a name CSS will accept; and
    // with the default behind it, as the plate draws it.
    expect(document.querySelector(".char-grid")).toHaveStyle({
      fontFamily: '"IBM 3270", monospace',
    });
  });

  it("leaves the brush's colours out of the grid, where they could be hard to read", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();

    store.setBrushColor("fg", PALETTE_SLOT_NAMES.indexOf("Red"));
    store.setBrushColor("bg", PALETTE_SLOT_NAMES.indexOf("Blue"));

    const grid = document.querySelector<HTMLElement>(".char-grid")!;
    expect(grid.style.color).toBe("");
    expect(grid.style.background).toBe("");
  });

  it("names the code point in each tooltip", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");

    const cell = await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/);
    expect(cell.getAttribute("title")).toContain("U+2500");
  });
});
