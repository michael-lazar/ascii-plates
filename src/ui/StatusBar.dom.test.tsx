import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COLOR_INHERIT, directColor } from "@/core/colors";
import { ATTR_BLINK, ATTR_BOLD, ATTR_REVERSE, ATTR_UNDERLINE } from "@/core/grid";
import { plateTheme } from "@/core/plate";
import { rectSelection } from "@/core/selection";
import { BLINK_HALF_MS } from "@/render/blink";
import { PASTE_HINT, TOOLS } from "@/state/types";
import { installDesktopBridge, renderUI } from "@/test/utils";
import { MAGNIFIER_HELP } from "@/ui/CharacterMagnifier";
import { StatusBar } from "@/ui/StatusBar";
import { BUILT_IN_GLYPH } from "@/ui/useDrawingFont";

describe("StatusBar", () => {
  it("says how to place a paste until it is placed", () => {
    const { store } = renderUI(<StatusBar />);
    store.selectAll();
    store.copy();

    store.paste({ x: 0, y: 0 });
    expect(document.querySelector(".status-cell.grow")).toHaveTextContent(PASTE_HINT);

    store.dismissMessage();
    expect(document.querySelector(".status-cell.grow")).toHaveTextContent(PASTE_HINT);
  });

  it("announces a message, and not the hint that follows the pointer", () => {
    const { store } = renderUI(<StatusBar />);
    const status = screen.getByRole("status");

    store.selectAll();
    store.copy();
    store.paste({ x: 0, y: 0 });
    store.dismissMessage();
    expect(status).toHaveTextContent("");

    store.setMessage("Cleared cached data");
    expect(status).toHaveTextContent("Cleared cached data");
  });

  it("shows the canvas view, latched outside Standard, and picks one from its list", async () => {
    const { store, user } = renderUI(<StatusBar />);
    const button = () => screen.getByRole("button", { name: /^Canvas view/ });
    expect(button()).toHaveAccessibleName("Canvas view: Standard");
    expect(button()).toHaveAttribute(
      "title",
      expect.stringMatching(/^Canvas view: click to change \(/),
    );
    expect(button()).not.toHaveClass("status-latched");
    expect(button()).toHaveAttribute("aria-expanded", "false");

    await user.click(button());
    const menu = screen.getByRole("menu", { name: "Canvas view" });
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((item) => [item.textContent, item.getAttribute("aria-checked")]),
    ).toEqual([
      ["Standard", "true"],
      ["Grayscale", "false"],
      ["Plain Text", "false"],
    ]);

    await user.click(within(menu).getByRole("menuitemradio", { name: "Plain Text" }));
    expect(store.getState().prefs.canvasView).toBe("plaintext");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button()).toHaveAccessibleName("Canvas view: Plain Text");
    expect(button()).toHaveClass("status-latched");
  });

  it("closes the view list on Escape, and from the keyboard starts on the view shown", async () => {
    const { store, user } = renderUI(<StatusBar />);
    store.setCanvasView("grayscale");
    const button = screen.getByRole("button", { name: /^Canvas view/ });
    button.focus();

    await user.keyboard("{Enter}");
    expect(screen.getByRole("menuitemradio", { name: "Grayscale" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(store.getState().prefs.canvasView).toBe("grayscale");
  });

  it("orders its cells as canvas, view, brush and layer, then the message", () => {
    renderUI(<StatusBar />);
    const cells = [...document.querySelectorAll(".statusbar > *")];
    const at = (cell: Element | null) => cells.indexOf(cell!);
    const order = [
      screen.getByTitle("Cursor position"),
      screen.getByTitle(/^Canvas size/),
      screen.getByTitle(/^Zoom/),
      screen.getByRole("button", { name: /^Canvas view/ }),
      screen.getByTitle(/^Foreground/).parentElement,
      screen.getByLabelText(/^Current character/),
      screen.getByTitle(/^Attributes/),
      screen.getByTitle("Active layer"),
      document.querySelector(".status-cell.grow"),
    ].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.at(-1)).toBe(cells.length - 1);
  });

  it("shows the cursor position", () => {
    const { store } = renderUI(<StatusBar />);
    store.setCursor(7, 3);

    expect(screen.getByTitle("Cursor position")).toHaveTextContent("(7,3)");
  });

  it("holds its width as a coordinate gains a digit", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle("Cursor position");

    store.setCursor(7, 3);
    const narrow = cell().style.width;
    store.setCursor(40, 12);

    // A 50x16 plate reaches "(49,15)": the digits, a comma and two parentheses.
    expect(narrow).toBe("7ch");
    expect(cell().style.width).toBe(narrow);
  });

  it("widens the coordinate readout for a plate that needs more digits", () => {
    const { store } = renderUI(<StatusBar />);
    store.resize(400, 200);

    expect(screen.getByTitle("Cursor position").style.width).toBe("9ch");
  });

  it("pins every readout that changes, so nothing after it shifts", () => {
    renderUI(<StatusBar />);

    for (const title of ["Cursor position", /^Canvas size/, /^Zoom/]) {
      expect(screen.getByTitle(title).style.width).not.toBe("");
    }
    expect(screen.getByLabelText(/^Current character/).style.minWidth).not.toBe("");
  });

  it("prefers the hovered cell over the cursor", () => {
    const { store } = renderUI(<StatusBar />);
    store.setCursor(7, 3);
    store.setHover({ x: 12, y: 9 });

    expect(screen.getByTitle("Cursor position")).toHaveTextContent("(12,9)");

    // Leaving the canvas falls back to the cursor.
    store.setHover(null);
    expect(screen.getByTitle("Cursor position")).toHaveTextContent("(7,3)");
  });

  it("shows the canvas size and follows a resize", () => {
    const { store } = renderUI(<StatusBar />);
    const { width, height } = store.getState().plate;
    expect(screen.getByTitle(/^Canvas size/)).toHaveTextContent(`${width}×${height}`);

    store.resize(20, 10);
    expect(screen.getByTitle(/^Canvas size/)).toHaveTextContent("20×10");
  });

  it("opens Canvas Size from the size readout", async () => {
    const onCanvasSize = vi.fn();
    const { user } = renderUI(<StatusBar onCanvasSize={onCanvasSize} />);

    await user.click(screen.getByRole("button", { name: /×/ }));
    expect(onCanvasSize).toHaveBeenCalledOnce();
  });

  it("names the active layer and follows a rename", () => {
    const { store } = renderUI(<StatusBar />);
    const layer = store.getState().plate.layers[0]!;
    expect(screen.getByTitle("Active layer")).toHaveTextContent(layer.name);

    store.renameLayer(layer.id, "Ink");
    expect(screen.getByTitle("Active layer")).toHaveTextContent("Ink");
  });

  it("shows the brush colours as colours, not as slot names", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle(/^Foreground: /).parentElement as HTMLElement;

    // Two chips and no caption: "default/none" named the mechanism.
    expect(cell()).toHaveTextContent("");
    expect(cell().querySelectorAll("span")).toHaveLength(2);

    store.setBrushColor("fg", 3);
    expect(cell()).toHaveTextContent("");
  });

  it("names each brush colour, and what it comes out as, on hover", () => {
    const { store } = renderUI(<StatusBar />);
    const palette = plateTheme(store.getState().plate).palette;

    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", COLOR_INHERIT);
    expect(screen.getByTitle(`Foreground: Red (${palette[1]})`)).toBeInTheDocument();
    expect(screen.getByTitle("Background: Transparent")).toBeInTheDocument();
    // Each chip names itself; the cell around them has no tooltip of its own.
    expect(screen.getByTitle(`Foreground: Red (${palette[1]})`).parentElement).not.toHaveAttribute(
      "title",
    );

    store.setBrushColor("fg", 208);
    store.setBrushColor("bg", directColor(240, 120, 60));
    expect(screen.getByTitle("Foreground: ANSI 208 (#ff8700)")).toBeInTheDocument();
    expect(screen.getByTitle("Background: #f0783c")).toBeInTheDocument();
  });

  it("names the current character, once the catalogue is in", async () => {
    const { store } = renderUI(<StatusBar />);
    store.setBrushChar("─");

    expect(
      await screen.findByLabelText("Current character: Box Drawings Light Horizontal, U+2500"),
    ).toBeInTheDocument();
  });

  it("magnifies the current character, named and numbered, while it is hovered", async () => {
    const { store, user } = renderUI(<StatusBar />);
    store.setBrushChar("─");
    const cell = screen.getByLabelText(/^Current character/);
    expect(cell).not.toHaveAttribute("title");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.hover(cell);
    const magnifier = screen.getByRole("tooltip");
    expect(magnifier.querySelector("canvas")).toBeInTheDocument();
    expect(magnifier).toHaveTextContent("U+2500");
    expect(await within(magnifier).findByText("Box Drawings Light Horizontal")).toBeInTheDocument();

    await user.unhover(cell);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("says where the character is filed", async () => {
    const { store, user } = renderUI(<StatusBar />);
    store.setBrushChar("\u{1F8B0}");

    await user.hover(screen.getByLabelText(/^Current character/));
    const magnifier = screen.getByRole("tooltip");
    expect(
      await within(magnifier).findByText("Arrows › Supplemental Arrows-C"),
    ).toBeInTheDocument();
    // Nothing to click here: the panel's glyph is the one that jumps.
    expect(magnifier).not.toHaveTextContent(MAGNIFIER_HELP);
  });

  it("names the font the desktop says drew the character", async () => {
    installDesktopBridge({ renderedFonts: async () => ["Apple Symbols"] });
    const { store, user } = renderUI(<StatusBar />);
    store.setBrushChar("⌘");

    await user.hover(screen.getByLabelText(/^Current character/));
    const magnifier = screen.getByRole("tooltip");
    expect(await within(magnifier).findByText(/Apple Symbols$/)).toBeInTheDocument();
  });

  it("calls a block the app draws built in, and the font's own block the font's", async () => {
    installDesktopBridge({ renderedFonts: async () => ["Menlo"] });
    const { store, user } = renderUI(<StatusBar />);
    store.setBrushChar("▓");

    await user.hover(screen.getByLabelText(/^Current character/));
    const magnifier = screen.getByRole("tooltip");
    expect(within(magnifier).getByText(new RegExp(`${BUILT_IN_GLYPH}$`))).toBeInTheDocument();

    act(() => store.setFont({ blocks: "font" }));
    await waitFor(() => {
      expect(within(magnifier).getByText(/Menlo$/)).toBeInTheDocument();
    });
    expect(magnifier).not.toHaveTextContent(BUILT_IN_GLYPH);
  });

  it("calls a character the picker lacks Uncategorized", async () => {
    const { store, user } = renderUI(<StatusBar />);
    store.setBrushChar("\u{E000}");
    const cell = screen.getByLabelText(/^Current character/);

    await user.hover(cell);
    const magnifier = screen.getByRole("tooltip");
    expect(await within(magnifier).findByText("Uncategorized")).toBeInTheDocument();
  });

  it("magnifies nothing when there is no character", async () => {
    const { store, user } = renderUI(<StatusBar />);
    store.setBrushChar("");

    await user.hover(screen.getByLabelText("Current character: none"));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("sets the current character in the brush's style, and names it", () => {
    const { store } = renderUI(<StatusBar />);
    store.setBrushAttrs(ATTR_BOLD | ATTR_UNDERLINE);
    const cell = screen.getByLabelText(/^Current character: .*, bold and underline$/);
    expect(cell.style.getPropertyValue("--glyph-weight")).toBe("bold");
    expect(cell.style.getPropertyValue("--glyph-line")).toBe("underline");

    store.setBrushAttrs(0);
    expect(screen.getByLabelText(/^Current character: [^,]*$/)).toBeInTheDocument();
  });

  it("shows the current character in the brush's colours, and says so when there is none", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByLabelText(/^Current character/);
    const field = () => cell().querySelector<HTMLElement>(".status-char-field");
    const palette = plateTheme(store.getState().plate).palette;

    store.setBrushChar("@");
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", 4);
    expect(cell()).toHaveTextContent("@");
    expect(field()).toHaveStyle({ color: palette[1], background: palette[4] });

    // Transparent shows what is under it: the canvas default.
    store.setDefaultColor("bg", 3);
    store.setBrushColor("bg", COLOR_INHERIT);
    expect(field()).toHaveStyle({ background: palette[3] });

    // A dash rather than a word, which would not fit the two columns.
    store.setBrushChar("");
    expect(cell()).toHaveTextContent("–");
    expect(cell()).toHaveAttribute("aria-label", "Current character: none");
    expect(cell().querySelector(".status-char-field")).not.toBeInTheDocument();
  });

  it("exchanges the field's colours under reverse, as the canvas draws it", () => {
    const { store } = renderUI(<StatusBar />);
    const field = () =>
      screen.getByLabelText(/^Current character/).querySelector<HTMLElement>(".status-char-field");
    const palette = plateTheme(store.getState().plate).palette;
    store.setBrushChar("@");
    store.setBrushColor("fg", 1);
    store.setBrushColor("bg", 4);
    store.setBrushAttrs(ATTR_REVERSE);
    expect(field()).toHaveStyle({ color: palette[4], background: palette[1] });
  });

  it("blinks the character on the plate's clock, and holds it lit when blinking is off", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(0);
      const { store } = renderUI(<StatusBar />);
      const glyph = () =>
        screen.getByLabelText(/^Current character/).querySelector<HTMLElement>(".status-char")!;
      store.setBrushChar("@");
      store.setBrushAttrs(ATTR_BLINK);
      expect(glyph().style.visibility).toBe("");

      act(() => {
        vi.advanceTimersByTime(BLINK_HALF_MS);
      });
      expect(glyph().style.visibility).toBe("hidden");

      act(() => {
        store.toggleBlinkAnimation();
      });
      expect(glyph().style.visibility).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("names the brush's attributes, and a dash for none", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle(/^Attributes/);
    expect(cell()).toHaveTextContent("–");
    expect(cell()).toHaveAttribute("title", "Attributes: none");

    store.setBrushAttrs(ATTR_BOLD | ATTR_BLINK);
    expect(cell()).toHaveTextContent("Bold and blink");
    expect(cell()).toHaveAttribute("title", "Attributes: bold and blink");
  });

  it("paints the character's field one column wide, or two for a wide character", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByLabelText(/^Current character/);
    const field = () => cell().querySelector<HTMLElement>(".status-char-field");

    store.setBrushChar("@");
    expect(field()?.style.width).toBe("1ch");

    store.setBrushChar("漢");
    expect(field()?.style.width).toBe("2ch");
    // The cell keeps its pin either way, so the bar does not shift.
    expect(cell().style.minWidth).toBe("calc(2ch + 4px)");
  });

  it("leaves the selection's size and the crop area's to the canvas", () => {
    const { store } = renderUI(<StatusBar />);
    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 6, height: 4 }, width, height));
    store.chooseTool("crop");
    expect(screen.queryByText(/ × /)).not.toBeInTheDocument();
  });

  it("shows the zoom as a percentage", () => {
    const { store } = renderUI(<StatusBar />);
    store.setViewport({ zoom: 2.5, offsetX: 0, offsetY: 0 });

    expect(screen.getByTitle(/^Zoom/)).toHaveTextContent("250%");
  });

  it("fits the canvas in the window on a click of the zoom", async () => {
    const { store, user } = renderUI(<StatusBar />);
    const id = store.getState().viewRequest.id;

    await user.click(screen.getByRole("button", { name: /%$/ }));
    expect(store.getState().viewRequest).toMatchObject({ kind: "fit", id: id + 1 });
  });

  it("says a tool's hint once, when the tool is chosen", () => {
    const { store } = renderUI(<StatusBar />);
    const hint = (id: string) => TOOLS.find((t) => t.id === id)!.hint;
    expect(screen.queryByText(hint("type"))).not.toBeInTheDocument();

    store.chooseTool("fill");
    expect(screen.getByText(hint("fill"))).toBeInTheDocument();

    store.dismissMessage();
    expect(screen.queryByText(hint("fill"))).not.toBeInTheDocument();
  });

  it("keeps the crop's hint up while the crop waits", () => {
    const { store } = renderUI(<StatusBar />);
    const hint = TOOLS.find((t) => t.id === "crop")!.hint;

    store.chooseTool("crop");
    store.dismissMessage();
    expect(screen.getByText(hint)).toBeInTheDocument();

    store.setMessage("Saved plate.plate");
    expect(screen.getByText("Saved plate.plate")).toBeInTheDocument();
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });
});
