import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import { PALETTE_SLOT_NAMES, THEMES } from "@/core/themes";
import { drawAnywhere, installGlyphCanvas, layerCharAt, renderUI } from "@/test/utils";
import { CharacterPanel } from "@/ui/panels/CharacterPanel";

/** The catalogue loads asynchronously; wait for the count to replace "Loading". */
async function whenLoaded(): Promise<void> {
  await waitFor(() => {
    expect(screen.getByText(/shown$/)).toBeInTheDocument();
  });
}

/** The scrolling grid of character buttons. */
function grid(): ReturnType<typeof within> {
  const cell = screen.queryAllByRole("button").find((b) => b.className === "char-cell");
  return within((cell?.parentElement ?? document.body) as HTMLElement);
}

// Art is confined to the border interior; these tests are about
// other things, so they draw on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

describe("CharacterPanel", () => {
  it("says it is loading, then reports how many are shown", async () => {
    renderUI(<CharacterPanel />);
    await whenLoaded();

    expect(screen.getByText(/shown$/)).toBeInTheDocument();
  });

  it("opens on Recent, which is empty for a fresh profile", async () => {
    renderUI(<CharacterPanel />);
    await whenLoaded();

    expect(screen.getByLabelText("Category")).toHaveValue("recent");
    expect(screen.getByText("0 shown")).toBeInTheDocument();
  });

  it("lists a category's characters", async () => {
    const { user } = renderUI(<CharacterPanel />);
    await whenLoaded();

    await user.selectOptions(screen.getByLabelText("Category"), "box");

    await waitFor(() => {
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
      expect(screen.getByText("0 shown")).toBeInTheDocument();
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
      expect(screen.getByText("2 shown")).toBeInTheDocument();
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
      expect(screen.getByText("1 shown")).toBeInTheDocument();
    });
    // Testing Library collapses the newline in the attribute to a space.
    expect(screen.getByTitle("Black Star U+2605")).toBeInTheDocument();
  });

  it("names a character the catalogue has no name for only once", async () => {
    const { store, user } = renderUI(<CharacterPanel />);
    await whenLoaded();
    store.notePlaced("\u{E000}");

    await waitFor(() => {
      expect(screen.getByText("1 shown")).toBeInTheDocument();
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
      expect(screen.getByText("2 shown")).toBeInTheDocument();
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
      store.setBorder({ enabled: false });
      store.setCursor(0, 0);
      store.typeText("cab");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");

      await waitFor(() => {
        expect(screen.getByText("3 shown")).toBeInTheDocument();
      });
      const cells = grid().getAllByRole("button");
      expect(cells.map((c: HTMLElement) => c.textContent)).toEqual(["a", "b", "c"]);
    });

    it("counts each character once however often it appears", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorder({ enabled: false });
      store.setCursor(0, 0);
      store.typeText("aaaa");
      await whenLoaded();

      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");

      await waitFor(() => {
        expect(screen.getByText("1 shown")).toBeInTheDocument();
      });
    });

    it("includes the border, which is on the page too", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorder({ enabled: true, styleId: "single" });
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
      store.setBorder({ enabled: false });
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");
      await waitFor(() => {
        expect(screen.getByText("0 shown")).toBeInTheDocument();
      });

      store.setCursor(0, 0);
      store.typeText("z");

      await waitFor(() => {
        expect(screen.getByText("1 shown")).toBeInTheDocument();
      });
    });

    it("picks a character from the group as the brush", async () => {
      const { store, user } = renderUI(<CharacterPanel />);
      store.setBorder({ enabled: false });
      store.setCursor(0, 0);
      store.typeText("q");
      await whenLoaded();
      await user.selectOptions(screen.getByLabelText("Category"), "in-plate");
      await waitFor(() => {
        expect(screen.getByText("1 shown")).toBeInTheDocument();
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

  it("shows a transparent brush over the canvas default, as the plate would", async () => {
    const { store } = renderUI(<CharacterPanel />);
    await whenLoaded();
    const theme = THEMES[0]!;
    const yellow = PALETTE_SLOT_NAMES.indexOf("Yellow");

    store.setDefaultColor("bg", yellow);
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

      const hidden = Number((await screen.findByText(/shown$/)).textContent!.split(" ")[0]);
      await user.click(screen.getByLabelText("Show Missing"));
      const shown = Number((await screen.findByText(/shown$/)).textContent!.split(" ")[0]);

      expect(shown).toBe(hidden + 1);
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
