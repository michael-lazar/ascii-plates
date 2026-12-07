import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fontFile } from "@/test/fontFile";
import { fontPermission, installDesktopBridge, renderUI } from "@/test/utils";
import { FontsWindow } from "@/ui/FontsWindow";

interface Face {
  family: string;
  style: string;
  postscriptName: string;
  blob: () => Promise<Blob>;
}

/** Latin, so every face draws its own name. */
const LATIN: [number, number] = [0x20, 0x7e];
const BOX: [number, number] = [0x2500, 0x257f];

/** A face of a family, covering the runs given as well as Latin. */
function face(family: string, style = "Regular", runs: Array<[number, number]> = []): Face {
  const bytes = fontFile([LATIN, ...runs]);
  return {
    family,
    style,
    postscriptName: `${family}-${style}`.replace(/\s/g, ""),
    blob: async () => ({ arrayBuffer: async () => bytes }) as unknown as Blob,
  };
}

/** Stand in for the local font API, which jsdom does not have. */
function installFonts(query: () => Promise<Face[]>): void {
  Object.defineProperty(window, "queryLocalFonts", {
    configurable: true,
    writable: true,
    value: query,
  });
}

const fonts = () => screen.getByRole("dialog", { name: "Font Browser" });
const inFonts = () => within(fonts());
const row = (name: RegExp) => inFonts().getByRole("option", { name });
const findRow = (name: RegExp) => inFonts().findByRole("option", { name });
const button = (name: string) => inFonts().getByRole("button", { name });

describe("FontsWindow", () => {
  it("opens on the font the document uses, selected and marked in use", () => {
    renderUI(<FontsWindow onClose={() => {}} />);

    expect(row(/^Monospace/)).toHaveAttribute("aria-selected", "true");
    expect(row(/^Monospace/)).toHaveTextContent("Monospace (system) · in use");
    expect(row(/^Monospace/)).toHaveAccessibleName("Monospace (system), in use");
    expect(fonts()).toHaveTextContent("Font: Monospace (system)");
    expect(button("Apply Font")).toBeDisabled();
  });

  it("lists the installed fonts under the system's face", async () => {
    installFonts(async () => [face("Iosevka"), face("Berkeley Mono")]);
    renderUI(<FontsWindow onClose={() => {}} />);

    await findRow(/^Iosevka/);
    const names = inFonts()
      .getAllByRole("option")
      .map((option) => option.getAttribute("aria-label"));
    expect(names).toEqual(["Monospace (system), in use", "Berkeley Mono", "Iosevka"]);
  });

  it("lists a default font from Settings with the rest, not first", async () => {
    installFonts(async () => [face("Iosevka"), face("Berkeley Mono")]);
    const { store } = renderUI(<FontsWindow onClose={() => {}} />);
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

    await findRow(/^Iosevka/);
    const names = inFonts()
      .getAllByRole("option")
      .map((option) => option.getAttribute("aria-label"));
    expect(names).toEqual(["Monospace (system), in use", "Berkeley Mono", "Iosevka"]);
  });

  it("applies the selected font's family to the document, and nothing else", async () => {
    installFonts(async () => [face("Iosevka")]);
    const { user, store } = renderUI(<FontsWindow onClose={() => {}} />);
    const before = store.getState().plate.font;

    await user.click(await findRow(/^Iosevka/));
    expect(fonts()).toHaveTextContent("Font: Iosevka");
    await user.click(button("Apply Font"));

    // The size and spacing are the Document panel's.
    expect(store.getState().plate.font).toEqual({ ...before, family: "Iosevka" });
    expect(row(/^Iosevka/)).toHaveAccessibleName("Iosevka, in use");
    expect(button("Apply Font")).toBeDisabled();
  });

  it("applies a font on a double-click or Enter in the list", async () => {
    installFonts(async () => [face("Iosevka"), face("Berkeley Mono")]);
    const { user, store } = renderUI(<FontsWindow onClose={() => {}} />);

    await user.dblClick(await findRow(/^Iosevka/));
    expect(store.getState().plate.font.family).toBe("Iosevka");

    row(/^Berkeley Mono/).focus();
    await user.keyboard("{Enter}");
    expect(store.getState().plate.font.family).toBe("Berkeley Mono");
  });

  it("lists a document's font this machine does not have, and says so", async () => {
    installFonts(async () => [face("Iosevka")]);
    const { store } = renderUI(<FontsWindow onClose={() => {}} />);
    act(() => {
      store.setFont({ family: "IBM 3270" });
    });

    await findRow(/^Iosevka/);
    expect(row(/^IBM 3270/)).toHaveAccessibleName("IBM 3270, not installed, in use");
    expect(row(/^IBM 3270/)).toHaveTextContent("IBM 3270 · not installed · in use");
  });

  it("reads the list again on Refresh", async () => {
    const query = vi.fn().mockResolvedValue([face("Iosevka")]);
    installFonts(query);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await findRow(/^Iosevka/);

    query.mockResolvedValue([face("Iosevka"), face("Berkeley Mono")]);
    await user.click(button("Refresh"));

    expect(await findRow(/^Berkeley Mono/)).toBeInTheDocument();
  });

  it("offers to allow font access when the browser turned the list down", async () => {
    // What a browser does until it has been allowed to list fonts.
    const query = vi.fn().mockRejectedValueOnce(new Error("gesture required"));
    query.mockResolvedValue([face("Iosevka")]);
    installFonts(query);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    expect(
      await inFonts().findByText("Press Allow Font Access to list installed fonts"),
    ).toBeInTheDocument();

    await user.click(button("Allow Font Access"));
    expect(await findRow(/^Iosevka/)).toBeInTheDocument();
    expect(
      inFonts().queryByText("Press Allow Font Access to list installed fonts"),
    ).not.toBeInTheDocument();
    expect(button("Refresh")).toBeEnabled();
  });

  it("takes an empty list for a refusal, and says permission was denied", async () => {
    // What a browser answers once it has been told no: no fonts, and no error.
    installFonts(async () => []);
    const query = fontPermission("denied");
    renderUI(<FontsWindow onClose={() => {}} />);

    expect(
      await inFonts().findByText("Allow fonts in site settings, then press Refresh"),
    ).toBeInTheDocument();
    expect(query).toHaveBeenCalledWith({ name: "local-fonts" });
  });

  it("asks the browser for the fonts when it opens, since listing them is its point", async () => {
    const query = vi.fn().mockResolvedValue([face("Iosevka")]);
    installFonts(query);
    fontPermission("prompt");
    renderUI(<FontsWindow onClose={() => {}} />);

    expect(await findRow(/^Iosevka/)).toBeInTheDocument();
    expect(query).toHaveBeenCalledOnce();
  });

  it("says so where the browser cannot list fonts at all", () => {
    renderUI(<FontsWindow onClose={() => {}} />);

    expect(fonts()).toHaveTextContent("This browser does not allow font access");
    expect(button("Refresh")).toBeDisabled();
    expect(fonts()).not.toHaveTextContent("To add a font");
  });

  it("lists everything the font has under its name", async () => {
    // The box drawing block, and a Private Use glyph no category holds.
    installFonts(async () => [face("Iosevka", "Regular", [BOX, [0xe0a0, 0xe0a0]])]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await user.click(await findRow(/^Iosevka/));

    await user.click(inFonts().getByRole("tab", { name: "Characters" }));

    const category = inFonts().getByLabelText("Category");
    expect(category).toHaveValue("font");
    expect(within(category).getByRole("option", { name: "Iosevka" })).toBeInTheDocument();
    const grid = within(await inFonts().findByRole("group", { name: "Characters" }));
    expect(
      await grid.findByRole("button", { name: "Box Drawings Light Horizontal" }),
    ).not.toHaveClass("is-missing");
    expect(grid.getByRole("button", { name: /U\+E0A0/ })).toBeInTheDocument();
    expect(grid.queryByRole("button", { name: /^Full Block/ })).not.toBeInTheDocument();
  });

  it("says when a font's characters are not known", async () => {
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    // The default is only a keyword here, with no file to read.
    await waitFor(() => {
      expect(inFonts().getByRole("checkbox", { name: "Mark missing" })).toBeDisabled();
    });
    // With nothing to list under its name, the tab shows a category instead.
    await user.click(inFonts().getByRole("tab", { name: "Characters" }));
    expect(
      await within(inFonts().getByRole("group", { name: "Characters" })).findAllByRole("button"),
    ).not.toHaveLength(0);
    expect(inFonts().queryByText("Could not read this font's characters")).toBeNull();
  });

  it("keeps both lines of facts in place while a font's file is read", async () => {
    // A file that never arrives: the window as it is in the moment after a font is selected.
    const slow = { ...face("Iosevka"), blob: () => new Promise<Blob>(() => {}) };
    installFonts(async () => [slow]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await waitFor(() => {
      expect(inFonts().getByRole("checkbox", { name: "Mark missing" })).toBeDisabled();
    });

    await user.click(await findRow(/^Iosevka/));

    // Nothing has come and gone that would move the picture above.
    expect(fonts().querySelector(".fonts-facts")!.children).toHaveLength(2);
    expect(inFonts().getByRole("checkbox", { name: "Mark missing" })).toBeEnabled();
  });

  it("says a font could not be read even when its faces are known", async () => {
    // Listed, with a style, but a file the reader can make nothing of.
    const broken = { ...face("Iosevka"), blob: async () => new Blob([new Uint8Array(8)]) };
    installFonts(async () => [broken]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    await user.click(await findRow(/^Iosevka/));
    await user.click(inFonts().getByRole("tab", { name: "Characters" }));

    expect(await inFonts().findByText("Faces: Regular")).toBeInTheDocument();
    expect(await inFonts().findByText("Could not read this font's characters")).toBeInTheDocument();
  });

  it("names the faces a family really has", async () => {
    installFonts(async () => [face("Iosevka"), face("Iosevka", "Bold"), face("Mono One")]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    await user.click(await findRow(/^Iosevka/));
    expect(await inFonts().findByText("Faces: Regular, Bold")).toBeInTheDocument();

    await user.click(row(/^Mono One/));
    expect(await inFonts().findByText("Faces: Regular")).toBeInTheDocument();
  });

  it("shows a category with the characters the font lacks marked", async () => {
    installFonts(async () => [face("Iosevka", "Regular", [[0x2500, 0x2501]])]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await user.click(await findRow(/^Iosevka/));

    await user.click(inFonts().getByRole("tab", { name: "Characters" }));
    await user.selectOptions(inFonts().getByLabelText("Category"), "Box Drawing");

    const grid = within(await inFonts().findByRole("group", { name: "Characters" }));
    expect(
      await grid.findByRole("button", { name: "Box Drawings Light Horizontal" }),
    ).not.toHaveClass("is-missing");
    expect(
      grid.getByRole("button", { name: "Box Drawings Light Vertical (not in Iosevka)" }),
    ).toHaveClass("is-missing");
  });

  it("offers the picker's categories under their groups, less Recent and Used", async () => {
    // The default is only a keyword here: no list of its own, so the first category.
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await user.click(inFonts().getByRole("tab", { name: "Characters" }));

    const select = inFonts().getByLabelText("Category");
    await waitFor(() => {
      expect(select.querySelectorAll("optgroup").length).toBeGreaterThan(0);
    });
    const options = within(select)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options[0]).toBe(select.querySelector("optgroup option")!.textContent);
    expect(select).not.toHaveValue("font");
    expect(options).toContain("Block Elements");
    expect(options).not.toContain("Recent");
    expect(options).not.toContain("Used");
  });

  it("draws only the rows in view, and the arrows reach the rest", async () => {
    // Box drawing, blocks and shapes, and ASCII: over twenty rows of twenty.
    installFonts(async () => [face("Iosevka", "Regular", [[0x2500, 0x25ff]])]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await user.click(await findRow(/^Iosevka/));
    await user.click(inFonts().getByRole("tab", { name: "Characters" }));

    const group = await inFonts().findByRole("group", { name: "Characters" });
    const grid = within(group);
    await grid.findByRole("button", { name: "Box Drawings Light Horizontal" });
    const cells = () => [...group.querySelectorAll<HTMLElement>("[data-index]")];
    const total = 256 + 95;
    expect(cells().length).toBeLessThan(total);
    expect(group.querySelector(`[data-index="${total - 1}"]`)).toBeNull();

    cells()[0]!.focus();
    await user.keyboard("{End}");
    const last = group.querySelector<HTMLElement>(`[data-index="${total - 1}"]`);
    expect(last).toHaveFocus();
    expect(last).toHaveAttribute("aria-pressed", "true");
    expect(group.querySelector('[data-index="0"]')).toBeNull();

    await user.keyboard("{Home}");
    expect(group.querySelector('[data-index="0"]')).toHaveFocus();
  });

  it("names the selected character and the font that has it", async () => {
    installFonts(async () => [face("Iosevka", "Regular", [BOX])]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await user.click(await findRow(/^Iosevka/));
    await user.click(inFonts().getByRole("tab", { name: "Characters" }));

    await user.click(
      await inFonts().findByRole("button", { name: "Box Drawings Light Horizontal" }),
    );

    expect(await inFonts().findByText("U+2500 · Iosevka")).toBeInTheDocument();
  });

  it("fits the preview until it is zoomed or moved, and fits it again from the button", async () => {
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    const picture = inFonts().getByLabelText("Sample preview");

    expect(button("Fit to Window")).toBeDisabled();

    // Ctrl with the wheel, or a pinch, as on the canvas.
    fireEvent.wheel(picture, { deltaY: -100, ctrlKey: true });
    expect(button("Fit to Window")).toBeEnabled();
    await user.click(button("Fit to Window"));
    expect(button("Fit to Window")).toBeDisabled();

    // The wheel alone pans.
    fireEvent.wheel(picture, { deltaY: 40 });
    expect(button("Fit to Window")).toBeEnabled();
    await user.click(button("Fit to Window"));

    // And so does a drag, there being no tool in hand here.
    fireEvent.pointerDown(picture, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(picture, { clientX: 30, clientY: 25, pointerId: 1 });
    fireEvent.pointerUp(picture, { pointerId: 1 });
    expect(button("Fit to Window")).toBeEnabled();
  });

  it("leaves a fitted preview fitted after a press that does not travel", () => {
    renderUI(<FontsWindow onClose={() => {}} />);
    const picture = inFonts().getByLabelText("Sample preview");

    fireEvent.pointerDown(picture, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(picture, { pointerId: 1 });

    expect(button("Fit to Window")).toBeDisabled();
  });

  it("starts each of the two pictures fitted", async () => {
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    fireEvent.wheel(inFonts().getByLabelText("Sample preview"), { deltaY: -100, ctrlKey: true });
    await user.click(inFonts().getByRole("tab", { name: "Canvas" }));

    expect(button("Fit to Window")).toBeDisabled();
  });

  it("keeps what acts on a picture inside its tab", async () => {
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    expect(inFonts().getByRole("checkbox", { name: "Cell grid" })).toBeEnabled();
    expect(button("Bold")).toBeInTheDocument();

    await user.click(inFonts().getByRole("tab", { name: "Characters" }));
    for (const name of ["Fit to Window", "Bold", "Italic"]) {
      expect(inFonts().queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(inFonts().queryByRole("checkbox", { name: "Cell grid" })).not.toBeInTheDocument();
    expect(button("2×")).toBeInTheDocument();
  });

  it("orders the tabs Sample, Canvas, Characters", () => {
    renderUI(<FontsWindow onClose={() => {}} />);

    expect(
      inFonts()
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Sample", "Canvas", "Characters"]);
  });

  it("shows the characters at twice the size from 2×, as the picker does", async () => {
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    await user.click(inFonts().getByRole("tab", { name: "Characters" }));
    const grid = await inFonts().findByRole("group", { name: "Characters" });

    expect(grid.style.getPropertyValue("--fonts-char-cell")).toBe("22px");
    await user.click(button("2×"));
    expect(button("2×")).toHaveAttribute("aria-pressed", "true");
    expect(grid.style.getPropertyValue("--fonts-char-cell")).toBe("44px");
  });

  it("opens the system's font manager on the desktop, and has no button for it elsewhere", async () => {
    const { unmount } = renderUI(<FontsWindow onClose={() => {}} />);
    expect(inFonts().queryByRole("button", { name: /^Open / })).not.toBeInTheDocument();
    unmount();

    const openFontManager = vi.fn();
    installDesktopBridge({ openFontManager });
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);
    // jsdom names no platform, which is the folder's wording.
    await user.click(button("Open Fonts Folder"));

    expect(openFontManager).toHaveBeenCalledOnce();
  });

  it("closes from Close", async () => {
    const onClose = vi.fn();
    const { user } = renderUI(<FontsWindow onClose={onClose} />);

    await user.click(inFonts().getAllByRole("button", { name: "Close" }).at(-1)!);

    expect(onClose).toHaveBeenCalledOnce();
  });
});
