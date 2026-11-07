import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { rectSelection } from "@/core/selection";
import { TOOLS } from "@/state/types";
import { renderUI } from "@/test/utils";
import { StatusBar } from "@/ui/StatusBar";

describe("StatusBar", () => {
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

    for (const title of ["Cursor position", "Canvas size", "Current character", "Zoom"]) {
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
    expect(screen.getByTitle("Canvas size")).toHaveTextContent(`${width} × ${height}`);

    store.resize(20, 10);
    expect(screen.getByTitle("Canvas size")).toHaveTextContent("20 × 10");
  });

  it("names the active layer and follows a rename", () => {
    const { store } = renderUI(<StatusBar />);
    const layer = store.getState().plate.layers[0]!;
    expect(screen.getByTitle("Active layer")).toHaveTextContent(layer.name);

    store.renameLayer(layer.id, "Ink");
    expect(screen.getByTitle("Active layer")).toHaveTextContent("Ink");
  });

  it("describes the brush colours", () => {
    const { store } = renderUI(<StatusBar />);
    // A fresh brush is the theme default over nothing.
    expect(screen.getByTitle("Foreground and background")).toHaveTextContent("default/none");

    store.setBrushColor("fg", 3);
    store.setBrushColor("bg", 5);
    expect(screen.getByTitle("Foreground and background")).toHaveTextContent("3/5");
  });

  it("shows the current character, and says so when there is none", () => {
    const { store } = renderUI(<StatusBar />);
    store.setBrushChar("@");
    expect(screen.getByTitle("Current character")).toHaveTextContent("@");

    store.setBrushChar("");
    expect(screen.getByTitle("Current character")).toHaveTextContent("none");
  });

  it("reports the selection size, and its absence", () => {
    const { store } = renderUI(<StatusBar />);
    expect(screen.getByTitle("Selection")).toHaveTextContent("no selection");

    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 6, height: 4 }, width, height));
    expect(screen.getByTitle("Selection")).toHaveTextContent("sel 6 × 4");

    store.clearSelection();
    expect(screen.getByTitle("Selection")).toHaveTextContent("no selection");
  });

  it("shows the zoom as a percentage", () => {
    const { store } = renderUI(<StatusBar />);
    store.setViewport({ zoom: 2.5, offsetX: 0, offsetY: 0 });

    expect(screen.getByTitle("Zoom")).toHaveTextContent("250%");
  });

  it("falls back to the tool hint when there is no message", () => {
    const { store } = renderUI(<StatusBar />);
    const typeHint = TOOLS.find((t) => t.id === "type")!.hint;
    expect(screen.getByText(typeHint)).toBeInTheDocument();

    store.setTool("fill");
    expect(screen.getByText(TOOLS.find((t) => t.id === "fill")!.hint)).toBeInTheDocument();
  });

  it("shows a message in place of the hint", () => {
    const { store } = renderUI(<StatusBar />);
    store.setMessage("Saved plate.plate");

    expect(screen.getByText("Saved plate.plate")).toBeInTheDocument();
    expect(screen.queryByText(TOOLS[0]!.hint)).not.toBeInTheDocument();
  });
});
