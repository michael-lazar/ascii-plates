import { act, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COLOR_INHERIT, directColor } from "@/core/colors";
import { ATTR_BLINK, ATTR_BOLD, ATTR_REVERSE, ATTR_UNDERLINE } from "@/core/grid";
import { plateTheme } from "@/core/plate";
import { rectSelection } from "@/core/selection";
import { BLINK_HALF_MS } from "@/render/blink";
import { type PointerInfo, pointerDown, pointerMove, pointerUp } from "@/state/interactions";
import { PASTE_HINT, TOOLS } from "@/state/types";
import { installDesktopBridge, renderUI } from "@/test/utils";
import { StatusBar } from "@/ui/StatusBar";

/** A pointer event over one cell, as the interaction layer wants it. */
function at(x: number, y: number): PointerInfo {
  return {
    cell: { x, y },
    px: x * 10,
    py: y * 10,
    button: 0,
    shiftKey: false,
    altKey: false,
    accelKey: false,
    spaceKey: false,
    metrics: {
      cellWidth: 10,
      cellHeight: 20,
      baseline: 16,
      fontSize: 20,
      fontString: "20px monospace",
      drawBlocks: false,
    },
  };
}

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

  it("shows Grayscale, held down, only while the canvas is gray", async () => {
    const { store, user } = renderUI(<StatusBar />);
    expect(screen.queryByRole("button", { name: "Grayscale" })).not.toBeInTheDocument();

    act(() => {
      store.toggleGrayscale();
    });
    const button = screen.getByRole("button", { name: "Grayscale" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAttribute("title", "Turn off grayscale");

    await user.click(button);
    expect(store.getState().prefs.grayscale).toBe(false);
    expect(screen.queryByRole("button", { name: "Grayscale" })).not.toBeInTheDocument();
  });

  it("shows the cursor position", () => {
    const { store } = renderUI(<StatusBar />);
    store.setCursor(7, 3);

    expect(screen.getByTitle("Cursor position")).toHaveTextContent("7, 3");
  });

  it("holds its width as a coordinate gains a digit", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle("Cursor position");

    store.setCursor(7, 3);
    const narrow = cell().style.minWidth;
    store.setCursor(40, 12);

    // A 50x16 plate reaches "49, 15": two digits, a comma and a space.
    expect(narrow).toBe("6ch");
    expect(cell().style.minWidth).toBe(narrow);
  });

  it("widens the coordinate readout for a plate that needs more digits", () => {
    const { store } = renderUI(<StatusBar />);
    store.resize(400, 200);

    expect(screen.getByTitle("Cursor position").style.minWidth).toBe("8ch");
  });

  it("pins every readout that changes, so nothing after it shifts", () => {
    renderUI(<StatusBar />);

    for (const title of ["Cursor position", /^Canvas size/, /^Current character/, /^Zoom/]) {
      expect(screen.getByTitle(title).style.minWidth).not.toBe("");
    }
  });

  it("prefers the hovered cell over the cursor", () => {
    const { store } = renderUI(<StatusBar />);
    store.setCursor(7, 3);
    store.setHover({ x: 12, y: 9 });

    expect(screen.getByTitle("Cursor position")).toHaveTextContent("12, 9");

    // Leaving the canvas falls back to the cursor.
    store.setHover(null);
    expect(screen.getByTitle("Cursor position")).toHaveTextContent("7, 3");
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

  it("names the current character on hover, once the catalogue is in", async () => {
    const { store } = renderUI(<StatusBar />);
    store.setBrushChar("─");

    expect(
      await screen.findByTitle("Current character: Box Drawings Light Horizontal (U+2500)"),
    ).toBeInTheDocument();
  });

  it("sets the current character in the brush's style, and names it", () => {
    const { store } = renderUI(<StatusBar />);
    store.setBrushAttrs(ATTR_BOLD | ATTR_UNDERLINE);
    const cell = screen.getByTitle(/^Current character: .*, bold and underline$/);
    expect(cell.style.getPropertyValue("--glyph-weight")).toBe("bold");
    expect(cell.style.getPropertyValue("--glyph-line")).toBe("underline");

    store.setBrushAttrs(0);
    expect(screen.getByTitle(/^Current character: [^,]*$/)).toBeInTheDocument();
  });

  it("shows the current character in the brush's colours, and says so when there is none", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle(/^Current character/);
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
    expect(cell()).toHaveAttribute("title", "Current character: none");
    expect(cell().querySelector(".status-char-field")).not.toBeInTheDocument();
  });

  it("exchanges the field's colours under reverse, as the canvas draws it", () => {
    const { store } = renderUI(<StatusBar />);
    const field = () =>
      screen.getByTitle(/^Current character/).querySelector<HTMLElement>(".status-char-field");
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
        screen.getByTitle(/^Current character/).querySelector<HTMLElement>(".status-char")!;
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
    const cell = () => screen.getByTitle(/^Current character/);
    const field = () => cell().querySelector<HTMLElement>(".status-char-field");

    store.setBrushChar("@");
    expect(field()?.style.width).toBe("1ch");

    store.setBrushChar("漢");
    expect(field()?.style.width).toBe("2ch");
    // The cell keeps its pin either way, so the bar does not shift.
    expect(cell().style.minWidth).toBe("calc(2ch + 6px)");
  });

  it("counts the marquee as it is dragged, before it is released", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle("Selection");
    store.setTool("select");

    pointerDown(store, at(2, 1));
    pointerMove(store, at(7, 4));

    // The one dimension readout for a gesture that is entirely about a
    // size, so it is worth most while the size is still being chosen.
    expect(cell()).toHaveTextContent("6 × 4");

    pointerUp(store, at(7, 4));
    expect(cell()).toHaveTextContent("6 × 4");
  });

  it("counts nothing for a click that has not dragged", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle("Selection");
    store.setTool("select");
    store.selectAll();

    // The press clears the selection, and is not yet one of its own.
    pointerDown(store, at(2, 1));
    expect(cell()).not.toHaveTextContent("1 × 1");
  });

  it("counts the lasso's box as it is drawn", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle("Selection");
    store.setTool("lasso");

    pointerDown(store, at(3, 2));
    pointerMove(store, at(5, 2));
    pointerMove(store, at(5, 6));

    expect(cell()).toHaveTextContent("3 × 5");
  });

  it("shows the bare size, and a dash when nothing is selected", () => {
    const { store } = renderUI(<StatusBar />);
    const cell = () => screen.getByTitle("Selection");

    expect(cell()).toHaveTextContent(/^–$/);

    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 6, height: 4 }, width, height));
    expect(cell()).toHaveTextContent("6 × 4");

    store.clearSelection();
    expect(cell()).toHaveTextContent(/^–$/);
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

  it("says so while Claude Code may control the app, and follows the switch", async () => {
    let tell: (on: boolean) => void = () => {};
    installDesktopBridge({
      agentBridge: async () => true,
      onAgentBridge: (handler) => {
        tell = handler;
        return () => {};
      },
    });
    renderUI(<StatusBar />);

    expect(await screen.findByText("Claude Code")).toBeInTheDocument();
    act(() => {
      tell(false);
    });
    expect(screen.queryByText("Claude Code")).not.toBeInTheDocument();
  });

  it("says nothing of Claude Code in the browser", () => {
    renderUI(<StatusBar />);
    expect(screen.queryByText("Claude Code")).not.toBeInTheDocument();
  });
});
