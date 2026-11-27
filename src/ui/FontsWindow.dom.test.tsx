import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fontFile } from "@/test/fontFile";
import { installDesktopBridge, renderUI } from "@/test/utils";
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

const fonts = () => screen.getByRole("dialog", { name: "Fonts" });
const inFonts = () => within(fonts());
const row = (name: RegExp) => inFonts().getByRole("option", { name });
const findRow = (name: RegExp) => inFonts().findByRole("option", { name });
const button = (name: string) => inFonts().getByRole("button", { name });

describe("FontsWindow", () => {
  it("opens on the font the document uses, selected and marked in use", () => {
    renderUI(<FontsWindow onClose={() => {}} />);

    expect(row(/^monospace/)).toHaveAttribute("aria-selected", "true");
    expect(row(/^monospace/)).toHaveTextContent("monospace · in use");
    expect(row(/^monospace/)).toHaveAccessibleName("monospace, in use");
    expect(fonts()).toHaveTextContent("Font: monospace");
    expect(button("Apply Font")).toBeDisabled();
  });

  it("lists the installed fonts under the default", async () => {
    installFonts(async () => [face("Iosevka"), face("Berkeley Mono")]);
    renderUI(<FontsWindow onClose={() => {}} />);

    await findRow(/^Iosevka/);
    const names = inFonts()
      .getAllByRole("option")
      .map((option) => option.getAttribute("aria-label"));
    expect(names).toEqual(["monospace, in use", "Berkeley Mono", "Iosevka"]);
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

  it("asks for a Refresh when the browser turned the list down", async () => {
    // What a browser does until it has been allowed to list fonts.
    const query = vi.fn().mockRejectedValueOnce(new Error("gesture required"));
    query.mockResolvedValue([face("Iosevka")]);
    installFonts(query);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    expect(
      await inFonts().findByText("Press Refresh to list the installed fonts"),
    ).toBeInTheDocument();

    await user.click(button("Refresh"));
    expect(await findRow(/^Iosevka/)).toBeInTheDocument();
    expect(
      inFonts().queryByText("Press Refresh to list the installed fonts"),
    ).not.toBeInTheDocument();
  });

  it("takes an empty list for a refusal, and says how to undo a block", async () => {
    // What a browser answers once it has been told no: no fonts, and no error.
    installFonts(async () => []);
    const query = vi.fn().mockResolvedValue({ state: "denied" });
    Object.defineProperty(navigator, "permissions", { configurable: true, value: { query } });
    try {
      renderUI(<FontsWindow onClose={() => {}} />);

      expect(
        await inFonts().findByText("Allow fonts for this site in the browser, then press Refresh"),
      ).toBeInTheDocument();
      expect(query).toHaveBeenCalledWith({ name: "local-fonts" });
    } finally {
      Reflect.deleteProperty(navigator, "permissions");
    }
  });

  it("says so where the browser cannot list fonts at all", () => {
    renderUI(<FontsWindow onClose={() => {}} />);

    expect(fonts()).toHaveTextContent("This browser cannot list fonts");
    expect(button("Refresh")).toBeDisabled();
    expect(fonts()).not.toHaveTextContent("To add a font");
  });

  it("counts what the font has of each drawing category", async () => {
    installFonts(async () => [face("Iosevka", "Regular", [BOX])]);
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    await user.click(await findRow(/^Iosevka/));

    await waitFor(() => {
      expect(fonts()).toHaveTextContent("128 of 128");
    });
    expect(fonts()).toHaveTextContent("0 of 32");
  });

  it("says when a font's characters are not known", async () => {
    renderUI(<FontsWindow onClose={() => {}} />);

    // The default is only a keyword here, with no file to read.
    expect(
      await inFonts().findByText("Which characters this font has is not known"),
    ).toBeInTheDocument();
    expect(inFonts().getByRole("checkbox", { name: "Mark missing" })).toBeDisabled();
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

    const grid = within(await inFonts().findByRole("group", { name: "Characters" }));
    expect(
      await grid.findByRole("button", { name: "Box Drawings Light Horizontal" }),
    ).not.toHaveClass("is-missing");
    expect(
      grid.getByRole("button", { name: "Box Drawings Light Vertical, not in Iosevka" }),
    ).toHaveClass("is-missing");
    expect(fonts()).toHaveTextContent("2 of 128");

    await user.selectOptions(inFonts().getByLabelText("Category"), "Block Elements");
    expect(fonts()).toHaveTextContent("0 of 32");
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

  it("zooms the preview one level at a time, and turns the two switches off for Characters", async () => {
    const { user } = renderUI(<FontsWindow onClose={() => {}} />);

    expect(button("100%")).toHaveAttribute("aria-pressed", "true");
    await user.click(button("400%"));
    expect(button("400%")).toHaveAttribute("aria-pressed", "true");
    expect(button("100%")).toHaveAttribute("aria-pressed", "false");

    const cellGrid = inFonts().getByRole("checkbox", { name: "Cell grid" });
    expect(cellGrid).toBeEnabled();
    await user.click(inFonts().getByRole("tab", { name: "Characters" }));
    expect(cellGrid).toBeDisabled();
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
