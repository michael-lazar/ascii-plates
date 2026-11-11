import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_INHERIT } from "@/core/colors";
import { STYLE_ITALIC, STYLE_STRIKE } from "@/core/grid";
import { PALETTE_SLOT_NAMES, THEMES } from "@/core/themes";
import { resizeObserved } from "@/test/setup";
import { drawAnywhere, installGlyphCanvas, layerCharAt, renderUI } from "@/test/utils";
import { CharacterPanel } from "@/ui/panels/CharacterPanel";

/** The catalogue loads asynchronously; wait for the count to replace "Loading". */
async function whenLoaded(): Promise<void> {
  await waitFor(() => {
    expect(screen.getByText(/characters?$/)).toBeInTheDocument();
  });
}

/** The scrolling grid of character buttons. */
function grid(): ReturnType<typeof within> {
  const cell = screen.queryAllByRole("button").find((b) => b.className === "char-cell");
  return within((cell?.parentElement ?? document.body) as HTMLElement);
}

// The border is an overlay over every layer; these tests are about other
// things, so they work on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

describe("CharacterPanel", () => {
  it("says it is loading, then reports how many characters there are", async () => {
    renderUI(<CharacterPanel />);
    await whenLoaded();

    expect(screen.getByText(/characters?$/)).toBeInTheDocument();
  });

  it("opens on Recent, which is empty for a fresh profile", async () => {
    renderUI(<CharacterPanel />);
    await whenLoaded();

    expect(screen.getByLabelText("Category")).toHaveValue("recent");
    expect(screen.getByText("0 characters")).toBeInTheDocument();
  });

  it("lists a category's characters", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    await user.selectOptions(screen.getByLabelText("Category"), "box");

    await waitFor(() => {
      expect(screen.getByTitle(/^Box Drawings Light Horizontal U\+2500$/)).toBeInTheDocument();
    });
  });

  it("sets the catalogue in the brush's style, except the block elements", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    store.setBrushStyle(STYLE_ITALIC | STYLE_STRIKE);

    await user.selectOptions(screen.getByLabelText("Category"), "box");
    const rule = await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/);
    const host = rule.closest(".char-grid") as HTMLElement;
    expect(host.style.getPropertyValue("--glyph-slant")).toBe("italic");
    expect(host.style.getPropertyValue("--glyph-line")).toBe("line-through");
    expect(rule).not.toHaveClass("char-block");

    await user.selectOptions(screen.getByLabelText("Category"), "blocks");
    const block = await screen.findByTitle(/^Full Block U\+2588$/);
    // The canvas fills a block as a shape, so the picker leaves it plain.
    expect(block).toHaveClass("char-block");
  });

  describe("All", () => {
    /** The number the count line reports. */
    async function count(): Promise<number> {
      const text = (await screen.findByText(/characters?$/)).textContent!;
      return Number(text.split(" ")[0]);
    }

    it("shows the whole catalogue, not the first few hundred of it", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "");

      // It used to stop at six hundred, which made "All" the name of a
      // sample. The stub font draws everything, so this is the catalogue.
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });
    });

    it("builds only the rows on screen, however long the list is", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "");
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });

      // A couple of screenfuls of cells, not a couple of thousand.
      const cells = document.querySelectorAll(".char-cell");
      expect(cells.length).toBeGreaterThan(0);
      expect(cells.length).toBeLessThan(400);
    });

    it("gives the spacer the height of the whole list", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "");
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });

      // Twelve columns of 19px rows: the scrollbar has to be as long as
      // the list, or scrolling cannot reach the end of it.
      const sizer = document.querySelector(".char-grid-sizer") as HTMLElement;
      const rows = Math.ceil((await count()) / 12);
      expect(sizer.style.height).toBe(`${rows * 19}px`);
    });

    it("measures the frame that is on screen after a collapse and reopen", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "");
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });

      const title = screen.getByRole("button", { name: "Characters" });
      await user.click(title);
      expect(document.querySelector(".char-grid")).toBeNull();
      await user.click(title);

      // The column count comes from the frame's measured width, so an
      // observer left watching the frame that was unmounted would measure
      // nothing and lay the picker out one character to a row.
      const frame = document.querySelector(".char-grid") as HTMLElement;
      expect(resizeObserved.has(frame)).toBe(true);
      const rows = document.querySelector(".char-grid-rows") as HTMLElement;
      expect(rows.style.gridTemplateColumns).toBe("repeat(12, 1fr)");
    });

    it("shows a later part of the list once it is scrolled to", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "");
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });
      const first = document.querySelector(".char-cell")!.textContent;

      const frame = document.querySelector(".char-grid") as HTMLElement;
      frame.scrollTop = 4000;
      fireEvent.scroll(frame);

      await waitFor(() => {
        expect(document.querySelector(".char-cell")!.textContent).not.toBe(first);
      });
    });

    it("doubles the cell, the row and the character on the 2x toggle", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "");
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });

      const rows = () => document.querySelector(".char-grid-rows") as HTMLElement;
      expect(rows().style.gridAutoRows).toBe("19px");
      expect(rows().style.gridTemplateColumns).toBe("repeat(12, 1fr)");

      await user.click(screen.getByRole("button", { name: "2×" }));

      // Twice the row, half the columns, and a list twice as tall to
      // scroll through -- all from the one multiplier, so the stylesheet
      // and the windowing cannot end up disagreeing about a cell.
      expect(rows().style.gridAutoRows).toBe("38px");
      expect(rows().style.gridTemplateColumns).toBe("repeat(6, 1fr)");
      const frame = document.querySelector(".char-grid") as HTMLElement;
      expect(frame.style.getPropertyValue("--char-cell")).toBe("38px");
      expect(frame.style.getPropertyValue("--char-size")).toBe("30px");
      const sizer = document.querySelector(".char-grid-sizer") as HTMLElement;
      expect(sizer.style.height).toBe(`${Math.ceil((await count()) / 6) * 38}px`);
    });

    it("keeps the top character in view when the size changes", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "");
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });

      const frame = document.querySelector(".char-grid") as HTMLElement;
      frame.scrollTop = 19 * 100;
      fireEvent.scroll(frame);

      // The band is built four rows above the frame, so the character at
      // the top of the frame is four rows into the rendered cells.
      const cells = () => [...document.querySelectorAll(".char-cell")].map((c) => c.textContent);
      await waitFor(() => {
        expect(cells().length).toBeGreaterThan(4 * 12);
      });
      const top = cells()[4 * 12];

      await user.click(screen.getByRole("button", { name: "2×" }));

      // The same offset on twice the row and half the columns would land
      // about four times further down the catalogue; this stays put.
      await waitFor(() => {
        expect(cells()[4 * 6]).toBe(top);
      });
    });

    it("starts a new list back at the top", async () => {
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "");
      await waitFor(async () => {
        expect(await count()).toBeGreaterThan(5000);
      });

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
  });

  it("searches across the whole catalogue", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    await user.type(screen.getByLabelText("Search characters"), "heavy horizontal");

    await waitFor(() => {
      expect(screen.getByTitle(/^Box Drawings Heavy Horizontal U\+2501$/)).toBeInTheDocument();
    });
  });

  it("reports an empty search plainly", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    await user.type(screen.getByLabelText("Search characters"), "zzzznotacharacter");

    await waitFor(() => {
      expect(screen.getByText("0 characters")).toBeInTheDocument();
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

  it.each(["type", "erase", "crop", "select", "dropper", "stamp"] as const)(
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

  it("inserts the current character with the Insert button", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    store.setCursor(4, 2);
    store.setBrushChar("@");
    await whenLoaded();

    await user.click(screen.getByRole("button", { name: "Insert" }));

    expect(layerCharAt(4, 2)).toBe("@");
  });

  it("disables Insert when the brush holds no character", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    store.setBrushChar("");
    expect(screen.getByRole("button", { name: "Insert" })).toBeDisabled();

    store.setBrushChar("x");
    expect(screen.getByRole("button", { name: "Insert" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Insert" }));
  });

  it("shows characters placed earlier under Recent", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    // Placed newest first; shown in code point order, which is the reverse.
    store.notePlaced("☆");
    store.notePlaced("★");

    await waitFor(() => {
      expect(screen.getByText("2 characters")).toBeInTheDocument();
    });
    const cells = grid().getAllByRole("button");
    expect(cells[0]).toHaveTextContent("★");
    expect(cells[1]).toHaveTextContent("☆");

    await user.click(cells[0]!);
    expect(store.getState().brush.char).toBe("★");
  });

  it("names a recent character rather than repeating its code point", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();

    store.notePlaced("\u2605");

    await waitFor(() => {
      expect(screen.getByText("1 character")).toBeInTheDocument();
    });
    // Testing Library collapses the newline in the attribute to a space.
    expect(screen.getByTitle("Black Star U+2605")).toBeInTheDocument();
  });

  it("names a character the catalogue has no name for only once", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    store.notePlaced("\u{E000}");

    await waitFor(() => {
      expect(screen.getByText("1 character")).toBeInTheDocument();
    });
    expect(screen.getByTitle("U+E000")).toBeInTheDocument();

    // And the same for a range category, which is numbered rather than named.
    await user.selectOptions(screen.getByLabelText("Category"), "cjk");
    await waitFor(() => {
      expect(screen.getByTitle("U+4E00")).toBeInTheDocument();
    });
  });

  it("keeps Recent in the same order as characters are added to it", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();

    store.notePlaced("★");
    store.notePlaced("☆");
    await waitFor(() => {
      expect(screen.getByText("2 characters")).toBeInTheDocument();
    });

    // Using one that is already there must not shuffle the row under the
    // pointer; the palette stays where it was.
    store.notePlaced("★");
    const cells = grid().getAllByRole("button");
    expect(cells.map((cell: HTMLElement) => cell.textContent)).toEqual(["★", "☆"]);
  });

  it("does not count a character as recent just for being selected", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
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

  it("searches within a category rather than across everything", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    await user.selectOptions(screen.getByLabelText("Category"), "arrows");
    await user.type(screen.getByLabelText("Search characters"), "horizontal");

    // "Box Drawings Light Horizontal" lives under box, so it must not appear.
    await waitFor(() => {
      expect(
        screen.queryByTitle(/^Box Drawings Light Horizontal U\+2500$/),
      ).not.toBeInTheDocument();
    });
  });

  describe("the in-plate group", () => {
    it("lists the characters the plate actually uses, in code point order", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      store.setCursor(0, 0);
      store.typeText("cab");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");

      await waitFor(() => {
        expect(screen.getByText("3 characters")).toBeInTheDocument();
      });
      const cells = grid().getAllByRole("button");
      expect(cells.map((c: HTMLElement) => c.textContent)).toEqual(["a", "b", "c"]);
    });

    it("counts each character once however often it appears", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      store.setCursor(0, 0);
      store.typeText("aaaa");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");

      await waitFor(() => {
        expect(screen.getByText("1 character")).toBeInTheDocument();
      });
    });

    it("includes the border, which is on the page too", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle("single");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");

      await waitFor(() => {
        expect(grid().getAllByRole("button").length).toBeGreaterThan(0);
      });
      const chars = grid()
        .getAllByRole("button")
        .map((c: HTMLElement) => c.textContent);
      expect(chars).toContain("─");
      expect(chars).toContain("┌");
    });

    it("follows the plate as it is edited", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");
      await waitFor(() => {
        expect(screen.getByText("0 characters")).toBeInTheDocument();
      });

      store.setCursor(0, 0);
      store.typeText("z");

      await waitFor(() => {
        expect(screen.getByText("1 character")).toBeInTheDocument();
      });
    });

    it("picks a character from the group as the brush", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorderStyle(BORDER_NONE_ID);
      store.setCursor(0, 0);
      store.typeText("q");
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");
      await waitFor(() => {
        expect(screen.getByText("1 character")).toBeInTheDocument();
      });

      await user.click(grid().getAllByRole("button")[0]!);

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

    // Quoted, because a bare `IBM 3270` is not a name CSS will accept.
    expect(document.querySelector(".char-grid")).toHaveStyle({ fontFamily: '"IBM 3270"' });
  });

  it("shows the characters in the brush's own colours", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();
    const theme = THEMES[0]!;
    const red = PALETTE_SLOT_NAMES.indexOf("Red");
    const blue = PALETTE_SLOT_NAMES.indexOf("Blue");

    store.setBrushColor("fg", red);
    store.setBrushColor("bg", blue);

    expect(document.querySelector(".char-grid")).toHaveStyle({
      color: theme.palette[red],
      background: theme.palette[blue],
    });
  });

  it("shows a transparent brush over the ground, as the plate would", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();
    const theme = THEMES[0]!;
    const yellow = PALETTE_SLOT_NAMES.indexOf("Yellow");

    store.setGroundColor("bg", yellow);
    store.setBrushColor("bg", COLOR_INHERIT);

    expect(document.querySelector(".char-grid")).toHaveStyle({
      background: theme.palette[yellow],
    });
  });

  describe("characters the font cannot draw", () => {
    /** A machine with every box-drawing glyph but the heavy horizontal. */
    function machineMissing(char: string): void {
      installGlyphCanvas({ missing: [char] });
    }

    it("hides them by default", async () => {
      machineMissing("\u2501");
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      await waitFor(() => {
        expect(screen.getByTitle(/^Box Drawings Light Horizontal U\+2500$/)).toBeInTheDocument();
      });
      expect(
        screen.queryByTitle(/^Box Drawings Heavy Horizontal U\+2501$/),
      ).not.toBeInTheDocument();
    });

    it("shows them when asked", async () => {
      machineMissing("\u2501");
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      await user.click(screen.getByLabelText("Show Missing"));

      await waitFor(() => {
        expect(screen.getByTitle(/^Box Drawings Heavy Horizontal U\+2501$/)).toBeInTheDocument();
      });
    });

    it("counts only what is shown", async () => {
      machineMissing("\u2501");
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      const hidden = Number(
        (await screen.findByText(/characters? \(1 hidden\)$/)).textContent!.split(" ")[0],
      );
      await user.click(screen.getByLabelText("Show Missing"));
      const shown = Number((await screen.findByText(/characters?$/)).textContent!.split(" ")[0]);

      expect(shown).toBe(hidden + 1);
    });

    it("says how many the font's gaps took out", async () => {
      machineMissing("\u2501");
      const { user } = renderUI(<CharacterPanel />);
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "box");

      const text = (await screen.findByText(/^\d+ characters? \(\d+ hidden\)$/)).textContent!;
      const [shown, hidden] = text.match(/\d+/g)!.map(Number);
      expect(hidden).toBe(1);
      const total = shown! + hidden!;

      // With nothing hidden there is nothing to mention.
      await user.click(screen.getByLabelText("Show Missing"));
      expect(await screen.findByText(`${total} characters`)).toBeInTheDocument();
    });

    it("offers nothing to toggle when coverage cannot be told", async () => {
      // The suite's canvas reports every character as the same blank, so
      // the probe refuses to guess and everything stays visible.
      renderUI(<CharacterPanel />);
      await whenLoaded();

      expect(screen.getByLabelText("Show Missing")).toBeDisabled();
    });
  });

  it("names the code point in each tooltip", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    await user.selectOptions(screen.getByLabelText("Category"), "box");

    const cell = await screen.findByTitle(/^Box Drawings Light Horizontal U\+2500$/);
    expect(cell.getAttribute("title")).toContain("U+2500");
  });
});
