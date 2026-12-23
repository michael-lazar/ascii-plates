import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import { EMPTY, getCell } from "@/core/grid";
import { MAX_NIB_SIZE, NIB_SHAPES } from "@/core/nib";
import { referenceBox, referenceScale } from "@/core/reference";
import { TOOLS, type ToolId } from "@/state/types";
import { renderUI } from "@/test/utils";
import { DELETE_CHORD } from "@/ui/dom";
import { cellAspect } from "@/ui/reference";
import { ToolOptions } from "@/ui/ToolOptions";

/**
 * The segments on the bar, left to right, by the caption each group is
 * labelled with -- or, for the commands, which carry no caption, by the
 * name a screen reader hears.
 */
function segments(): string[] {
  return screen
    .getAllByRole("group")
    .map(
      (group) => group.getAttribute("aria-labelledby") ?? group.getAttribute("aria-label") ?? "",
    );
}

const writes = () => within(screen.getByRole("group", { name: "Affects" }));
const nib = () => within(screen.getByRole("group", { name: "Nib" }));
const sizeField = () => screen.getByRole("spinbutton", { name: "Nib size" });
const SHAPE_NAMES = { square: "Square", cross: "Cross", circle: "Circle" } as const;

describe("ToolOptions", () => {
  it("names the live tool, whether or not it has any options", () => {
    const { store } = renderUI(<ToolOptions />);

    const shown = () => document.querySelector(".tool-options-name .is-current")?.textContent;

    store.setTool("brush");
    expect(shown()).toBe("Brush");

    // The dropper has nothing but what it picks up, and still says what
    // it is: the bar is one height always, so the canvas below it never
    // moves.
    store.setTool("dropper");
    expect(shown()).toBe("Dropper");
    expect(segments()).toEqual(["affects-label"]);
  });

  it("keeps the name's box one width, so nothing after it moves when the tool changes", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("pan");
    const names = document.querySelectorAll(".tool-options-name-text > span");
    // Every name is there to size the box; only the live one is read out.
    expect([...names].map((n) => n.textContent)).toEqual(TOOLS.map((def) => def.name));
    const heard = [...names].filter((n) => n.getAttribute("aria-hidden") !== "true");
    expect(heard.map((n) => n.textContent)).toEqual(["Pan"]);
  });

  describe("writes", () => {
    it("offers the channels the tool will actually consult", () => {
      const { store } = renderUI(<ToolOptions />);

      const names = () =>
        writes()
          .getAllByRole("button")
          .map((b) => b.textContent);

      store.setTool("brush");
      expect(names()).toEqual(["Char", "Fg", "Bg", "Attr"]);

      // Type writes whatever the keyboard sent, so the character is not a
      // choice -- only the two colours and the attributes are.
      store.setTool("type");
      expect(names()).toEqual(["Fg", "Bg", "Attr"]);

      // Erase clears whichever parts it is set to.
      store.setTool("erase");
      expect(names()).toEqual(["Char", "Fg", "Bg", "Attr"]);

      for (const tool of ["select", "dropper", "crop", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Affects" })).toBeNull();
      }
    });

    it("draws each part and names it, and says what it does in the tooltip", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");
      for (const button of writes().getAllByRole("button")) {
        expect(button.textContent).not.toBe("");
        expect(button.querySelector("svg")).not.toBeNull();
      }
      expect(writes().getByRole("button", { name: "Bg" })).toHaveAttribute(
        "title",
        "Change the background color",
      );

      store.setTool("erase");
      expect(writes().getByRole("button", { name: "Char" })).toHaveAttribute(
        "title",
        "Erase the character",
      );
      expect(writes().getByRole("button", { name: "Attr" })).toHaveAttribute(
        "title",
        "Erase the attributes",
      );
    });

    it("keeps the eraser's parts apart from the brush's", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("erase");

      await user.click(writes().getByRole("button", { name: "Char" }));
      expect(store.getState().eraseApply.char).toBe(false);
      expect(store.getState().apply.char).toBe(true);

      store.setTool("brush");
      expect(writes().getByRole("button", { name: "Char" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    it("offers the dropper what to pick up, under its own caption", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("dropper");
      const picks = within(screen.getByRole("group", { name: "Picks" }));

      await user.click(picks.getByRole("button", { name: "Char" }));
      expect(store.getState().pickApply).toEqual({ char: false, fg: true, bg: true, attr: true });
      expect(store.getState().apply.char).toBe(true);
      expect(picks.getByRole("button", { name: "Fg" })).toHaveAttribute(
        "title",
        "Pick up the foreground color",
      );
    });

    it("toggles a channel, and shows which ones are on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      expect(store.getState().apply).toEqual({ char: true, fg: true, bg: true, attr: true });
      for (const button of writes().getAllByRole("button")) {
        expect(button).toHaveAttribute("aria-pressed", "true");
      }

      await user.click(writes().getByRole("button", { name: "Char" }));
      expect(store.getState().apply.char).toBe(false);
      expect(writes().getByRole("button", { name: "Char" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      await user.click(writes().getByRole("button", { name: "Char" }));
      expect(store.getState().apply.char).toBe(true);
    });

    it("lets the last channel up, so no toggle sticks", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      for (const name of ["Char", "Fg", "Bg", "Attr"]) {
        await user.click(writes().getByRole("button", { name }));
      }
      expect(store.getState().apply).toEqual({ char: false, fg: false, bg: false, attr: false });
      expect(writes().getByRole("button", { name: "Attr" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    });
  });

  describe("shape style", () => {
    it("stays out of the way until a shape tool is picked", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");
      expect(screen.queryByRole("button", { name: "Shape outline" })).toBeNull();

      store.setTool("box");
      expect(screen.getByRole("button", { name: "Shape outline" })).toBeInTheDocument();

      store.setTool("ellipse");
      expect(screen.getByRole("button", { name: "Shape fill" })).toBeInTheDocument();

      store.setTool("brush");
      expect(screen.queryByRole("button", { name: "Shape outline" })).toBeNull();
    });

    it("switches the style, and shows which one is on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("box");

      const outline = screen.getByRole("button", { name: "Shape outline" });
      const fill = screen.getByRole("button", { name: "Shape fill" });
      expect(fill).toHaveAttribute("aria-pressed", "true");

      await user.click(outline);
      expect(store.getState().shapeStyle).toBe("outline");
      expect(outline).toHaveAttribute("aria-pressed", "true");
      expect(fill).toHaveAttribute("aria-pressed", "false");
    });

    it("names each style in a word, the caption left off it", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("box");

      for (const [name, word] of [
        ["Shape fill", "Fill"],
        ["Shape outline", "Outline"],
      ] as const) {
        const button = screen.getByRole("button", { name });
        // The word alone: the drawings went to give the bar the room.
        expect(button.querySelector("svg")).toBeNull();
        expect(button.textContent).toBe(word);
      }
    });
  });

  describe("size", () => {
    it("appears for the tools that draw a stroke, and not for the others", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setShapeStyle("outline");

      for (const tool of ["brush", "erase", "line", "box", "ellipse"] as const) {
        store.setTool(tool);
        expect(sizeField()).toBeEnabled();
      }

      for (const tool of ["type", "fill", "select", "dropper", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("spinbutton", { name: "Nib size" })).toBeNull();
      }
    });

    it("offers a choice of nib shape only to the freehand tools", () => {
      const { store } = renderUI(<ToolOptions />);

      for (const tool of ["brush", "erase", "line"] as const) {
        store.setTool(tool);
        expect(screen.getByRole("group", { name: "Nib" })).toBeInTheDocument();
      }

      // Each shape draws with its own nib, so only the size is a choice.
      for (const tool of ["box", "ellipse"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Nib" })).toBeNull();
      }
    });

    it("is greyed for a filled shape, which has no stroke to widen", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("ellipse");
      expect(sizeField()).toBeDisabled();

      store.setShapeStyle("outline");
      expect(sizeField()).toBeEnabled();
    });

    it("offers the three shapes, drawn, and a field for the size", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const buttons = nib().getAllByRole("button");
      expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual(
        NIB_SHAPES.map((shape) => SHAPE_NAMES[shape]),
      );
      for (const button of buttons) {
        // Drawn, not written: the mark is the whole of the button.
        expect(button.textContent).toBe("");
        expect(button.querySelector("svg")).not.toBeNull();
      }
      expect(sizeField()).toHaveValue(1);
    });

    it("sets the shape that was pressed and keeps the size", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");
      store.setNibSize(5);

      for (const shape of NIB_SHAPES) {
        await user.click(nib().getByRole("button", { name: SHAPE_NAMES[shape] }));
        expect(store.getState().nib).toEqual({ shape, size: 5 });

        const pressed = nib()
          .getAllByRole("button")
          .filter((button) => button.getAttribute("aria-pressed") === "true");
        expect(pressed).toHaveLength(1);
        expect(pressed[0]).toHaveAccessibleName(SHAPE_NAMES[shape]);
      }
    });

    it("takes a typed size, held to the range", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      await user.clear(sizeField());
      await user.type(sizeField(), "7{Enter}");
      expect(store.getState().nib.size).toBe(7);

      await user.clear(sizeField());
      await user.type(sizeField(), "40{Enter}");
      expect(store.getState().nib.size).toBe(MAX_NIB_SIZE);
    });

    it("steps the size at once with the arrow keys and the wheel", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      sizeField().focus();
      await user.keyboard("{ArrowUp}{ArrowUp}");
      // No Enter: a step is shown as it is taken.
      expect(store.getState().nib.size).toBe(3);
      await user.keyboard("{ArrowDown}");
      expect(store.getState().nib.size).toBe(2);

      fireEvent.wheel(sizeField(), { deltaY: -100 });
      expect(store.getState().nib.size).toBe(3);
      fireEvent.wheel(sizeField(), { deltaY: 100 });
      fireEvent.wheel(sizeField(), { deltaY: 100 });
      fireEvent.wheel(sizeField(), { deltaY: 100 });
      expect(store.getState().nib.size).toBe(1);
    });

    it("says what the size comes to, in cells or in glyphs", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNibSize(3);
      expect(sizeField()).toHaveAttribute("title", "5 × 3 cells ([ and ] to resize)");

      store.setBrushChar("漢");
      expect(sizeField()).toHaveAttribute("title", "3 × 3 glyphs ([ and ] to resize)");
    });

    it("draws each shape as itself, and no two alike", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const marks = nib()
        .getAllByRole("button")
        .map((button) => button.querySelector("path")?.getAttribute("d"));
      for (const d of marks) expect(d).toBeTruthy();
      expect(new Set(marks).size).toBe(NIB_SHAPES.length);
    });
  });

  describe("paste", () => {
    it("rides with the tools whose business is a block of cells", () => {
      const { store } = renderUI(<ToolOptions />);

      for (const tool of ["select", "lasso"] as const) {
        store.setTool(tool);
        expect(screen.getByRole("group", { name: "Paste" })).toBeInTheDocument();
      }

      // A stroke is not a block, so the drawing tools say nothing about it.
      for (const tool of ["brush", "line", "box", "erase", "type", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Paste" })).toBeNull();
      }
    });

    it("sets the mode the Edit menu sets, and shows which one is on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("select");
      const paste = () => within(screen.getByRole("group", { name: "Paste" }));

      expect(paste().getByRole("button", { name: "Paste transparent" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await user.click(paste().getByRole("button", { name: "Paste over" }));
      expect(store.getState().prefs.pasteMode).toBe("over");
      expect(paste().getByRole("button", { name: "Paste over" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(paste().getByRole("button", { name: "Paste transparent" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      // One preference, wherever it is set from.
      store.setPasteMode("under");
      expect(paste().getByRole("button", { name: "Paste under" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
  });

  describe("commands", () => {
    it("carries the selection commands on the selection tools", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("select");

      // Nothing selected, so there is nothing to drop -- but the button
      // holds its place, because a control that comes and goes is the
      // thing this bar exists to stop.
      expect(screen.getByRole("button", { name: "Deselect" })).toBeDisabled();

      await user.click(screen.getByRole("button", { name: "Select all" }));
      expect(store.getState().selection).not.toBeNull();
      expect(screen.getByRole("button", { name: "Deselect" })).toBeEnabled();

      await user.click(screen.getByRole("button", { name: "Deselect" }));
      expect(store.getState().selection).toBeNull();
    });

    it("clears the selected cells and deselects on Delete, as the key does", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.typeText("a");
      expect(getCell(store.composited(), 0, 0).char).toBe("a");
      store.setTool("lasso");
      expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();

      await user.click(screen.getByRole("button", { name: "Select all" }));
      await user.click(screen.getByRole("button", { name: "Delete" }));
      expect(store.getState().selection).toBeNull();
      expect(getCell(store.composited(), 0, 0).char).toBe(EMPTY);
    });

    it("offers Apply and Reset only while the crop frame says something", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("crop");
      // A fresh frame is the whole canvas, which is nothing to cut to.
      expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();

      store.set({ crop: { x: 1, y: 1, width: 4, height: 4 } });
      expect(screen.getByRole("button", { name: "Apply" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Reset" })).toBeEnabled();
    });

    it("puts the frame back around the canvas on Reset", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("crop");
      store.set({ crop: { x: 1, y: 1, width: 4, height: 4 } });

      await user.click(screen.getByRole("button", { name: "Reset" }));

      const { plate, crop } = store.getState();
      expect(crop).toEqual({ x: 0, y: 0, width: plate.width, height: plate.height });
    });

    it("fits the crop area to the content on Fit to content", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setFrameEnabled(false);
      store.setCursor(2, 1);
      store.typeText("ab");
      store.setTool("crop");

      await user.click(screen.getByRole("button", { name: "Fit to content" }));

      expect(store.getState().crop).toEqual({ x: 2, y: 1, width: 2, height: 1 });
      expect(screen.getByRole("button", { name: "Apply" })).toBeEnabled();
    });

    it("leaves the drawing tools without any", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of [
        "brush",
        "line",
        "box",
        "fill",
        "erase",
        "type",
        "dropper",
        "pan",
      ] as const) {
        store.setTool(tool);
        for (const name of ["Select all", "Deselect", "Apply", "Reset", "Remove"]) {
          expect(screen.queryByRole("button", { name })).toBeNull();
        }
      }
    });

    it("draws no default-button outline on the bar: it is a dialog's mark", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("crop");
      expect(screen.getByRole("button", { name: "Apply" })).not.toHaveClass("default-button");
      store.setTool("spline");
      expect(screen.getByRole("button", { name: "Finish" })).not.toHaveClass("default-button");
    });
  });

  describe("fill", () => {
    it("sets whether the fill spreads only through touching cells", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("fill");
      const reach = screen.getByRole("group", { name: "Reach" });
      expect(within(reach).getByRole("button", { name: "Touching" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await user.click(within(reach).getByRole("button", { name: "Layer" }));
      expect(store.getState().fillContiguous).toBe(false);
      await user.click(within(reach).getByRole("button", { name: "Touching" }));
      expect(store.getState().fillContiguous).toBe(true);
    });

    it("keeps Reach away from every other tool", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");
      expect(screen.queryByRole("group", { name: "Reach" })).toBeNull();
    });
  });

  describe("crop size", () => {
    it("goes no smaller than the plate's frame will fit", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setFrameEnabled(true);
      store.setTool("crop");
      const { inset } = store.getState().plate.frame;
      const width = screen.getByRole("spinbutton", { name: /Crop width/ });
      expect(Number(width.getAttribute("min"))).toBeGreaterThanOrEqual(inset.x * 2 + 2);

      store.setCropSize(1, 1);
      expect(store.getState().crop!.width).toBeGreaterThanOrEqual(inset.x * 2 + 2);
      expect(store.getState().crop!.height).toBeGreaterThanOrEqual(inset.y * 2 + 2);
    });

    it("shows the crop area's size, and follows it", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("crop");
      const { plate } = store.getState();
      expect(screen.getByRole("spinbutton", { name: /Crop width/ })).toHaveValue(plate.width);
      expect(screen.getByRole("spinbutton", { name: /Crop height/ })).toHaveValue(plate.height);

      store.set({ crop: { x: 1, y: 1, width: 4, height: 3 } });
      expect(screen.getByRole("spinbutton", { name: /Crop width/ })).toHaveValue(4);
      expect(screen.getByRole("spinbutton", { name: /Crop height/ })).toHaveValue(3);
    });

    it("resizes the area from its top-left corner when a size is typed", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setFrameEnabled(false);
      store.setTool("crop");
      store.set({ crop: { x: 2, y: 1, width: 4, height: 3 } });

      const width = screen.getByRole("spinbutton", { name: /Crop width/ });
      await user.clear(width);
      await user.type(width, "9{Enter}");
      expect(store.getState().crop).toEqual({ x: 2, y: 1, width: 9, height: 3 });
    });
  });

  describe("the order of the segments", () => {
    /**
     * The whole point of the bar: a control's place must not depend on
     * another control's value. The steady segments come first and the
     * conditional ones trail, so a vanishing segment has nothing after it
     * to drag along.
     */
    it("keeps the conditional segments at the end", () => {
      const { store } = renderUI(<ToolOptions />);

      store.setTool("brush");
      expect(segments()).toEqual(["affects-label", "nib-label"]);

      store.setTool("box");
      expect(segments()).toEqual(["affects-label", "Shape"]);

      // Filling the shape greys the size rather than taking it away, so
      // nothing on the bar moves.
      store.setShapeStyle("fill");
      expect(segments()).toEqual(["affects-label", "Shape"]);
      expect(sizeField()).toBeDisabled();

      // Nothing about a selection is conditional, so its segments never
      // move at all.
      store.setTool("select");
      expect(segments()).toEqual(["paste-label", "Selection", "Selected cells"]);
    });

    it("captions every segment, so no control is left unnamed", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of TOOLS.map((def) => def.id)) {
        store.setTool(tool);
        for (const group of screen.queryAllByRole("group")) {
          expect(group).toHaveAccessibleName();
        }
        // And every button among the options sits in one of them, bar a
        // number field's own step buttons, which the field names.
        const options = screen.getByRole("region", { name: "Tool options" });
        for (const button of within(options).queryAllByRole("button")) {
          if (button.closest(".stepper")) continue;
          expect(button.closest("fieldset")).not.toBeNull();
        }
      }
    });

    it("groups each tool's commands under what they act on, for a screen reader", () => {
      const { store } = renderUI(<ToolOptions />);
      const labels: Array<[ToolId, string]> = [
        ["select", "Selection"],
        ["lasso", "Selection"],
        ["crop", "Crop area"],
        ["spline", "Selected spline"],
        ["reference", "Reference image"],
      ];
      for (const [tool, label] of labels) {
        store.setTool(tool);
        const group = screen.getByRole("group", { name: label });
        // No caption on the bar: a zone of their own, last, says enough.
        expect(group).not.toHaveAttribute("aria-labelledby");
        const zone = group.parentElement!;
        expect(zone).toHaveClass("tool-options-zone");
        expect(zone.previousElementSibling).toHaveClass("tool-options-rule");
        if (tool === "reference") expect(zone.nextElementSibling).toBeNull();
        else expect(zone.nextElementSibling).toHaveClass("tool-options-rule");
      }
    });

    it("sets the command that changes the art behind a rule, last", () => {
      const { store } = renderUI(<ToolOptions />);
      const apart: Array<[ToolId, string, string, string]> = [
        ["select", "Selected cells", "Delete", "Selection"],
        ["lasso", "Selected cells", "Delete", "Selection"],
        ["crop", "Canvas", "Apply", "Crop area"],
      ];
      for (const [tool, label, name, before] of apart) {
        store.setTool(tool);
        const group = screen.getByRole("group", { name: label });
        expect(within(group).getByRole("button", { name })).toBeInTheDocument();
        const zone = group.parentElement!;
        expect(zone.previousElementSibling).toHaveClass("tool-options-rule");
        expect(zone.previousElementSibling!.previousElementSibling).toContainElement(
          screen.getByRole("group", { name: before }),
        );
        expect(zone.nextElementSibling).toBeNull();
      }
    });

    it("sets Delete spline, Cancel and Finish, and Clear all behind rules of their own, in that order", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("spline");
      const zoneOf = (name: string) => screen.getByRole("group", { name }).parentElement!;
      const selected = zoneOf("Selected spline");
      const drawing = zoneOf("Spline being drawn");
      const all = zoneOf("All splines");
      expect(
        within(selected)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Delete spline"]);
      expect(
        within(drawing)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Cancel", "Finish"]);
      expect(
        within(all)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Clear all"]);
      expect(selected.nextElementSibling).toHaveClass("tool-options-rule");
      expect(selected.nextElementSibling!.nextElementSibling).toBe(drawing);
      expect(drawing.nextElementSibling).toHaveClass("tool-options-rule");
      expect(drawing.nextElementSibling!.nextElementSibling).toBe(all);
      expect(all.nextElementSibling).toBeNull();
    });
  });
});

describe("the paint mode", () => {
  const mode = () => screen.queryByRole("combobox", { name: "Mode" });

  it("offers Paint and Replace on the tools that lay a stroke, and nowhere else", () => {
    const { store } = renderUI(<ToolOptions />);
    for (const tool of ["brush", "line", "box", "ellipse"] as const) {
      store.setTool(tool);
      expect(mode()).toHaveValue("paint");
      expect(mode()).toHaveAttribute("title", "Drawing mode");
    }
    for (const tool of ["fill", "type", "erase", "select"] as const) {
      store.setTool(tool);
      expect(mode()).toBeNull();
    }
  });

  it("names the Shape group without a caption on the bar", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("box");
    expect(screen.getByRole("group", { name: "Shape" })).toBeInTheDocument();
    expect(document.getElementById("shape-label")).toBeNull();
  });

  it("keeps only the colors in Affects while replacing, and shows what it replaces", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("brush");
    store.setBrushColor("fg", 11);
    store.setBrushColor("bg", 4);
    expect(screen.queryByRole("img", { name: /^Replace/ })).toBeNull();

    await user.selectOptions(mode()!, "replace");
    expect(store.getState().paintMode).toBe("replace");
    const toggles = writes().getAllByRole("button");
    expect(toggles.map((b) => b.textContent)).toEqual(["Fg", "Bg"]);
    expect(toggles.map((b) => b.getAttribute("title"))).toEqual([
      "Replace the foreground color",
      "Replace the background color",
    ]);
    const legend = screen.getByRole("img", { name: "Replace Blue with Bright Yellow" });
    expect(legend).toHaveAttribute("title", "Replace Blue with Bright Yellow (X to swap)");

    // Swap cannot run with a transparent background, so the legend does not offer it.
    store.setBrushColor("bg", COLOR_INHERIT);
    expect(screen.getByRole("img", { name: /^Replace Transparent/ })).not.toHaveAttribute(
      "title",
      expect.stringContaining("X to swap"),
    );

    // Char and Attr come back as they were.
    await user.selectOptions(mode()!, "paint");
    expect(
      writes()
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Char", "Fg", "Bg", "Attr"]);
  });
});

describe("the spline bar", () => {
  it("offers no curve choice, since every guide is straight", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("spline");
    expect(screen.queryByText("Curve")).toBeNull();
    expect(screen.queryByRole("button", { name: "Smooth" })).toBeNull();
  });

  it("shows and hides every guide from the one switch", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");

    const visible = screen.getByRole("checkbox", { name: "Show" });
    expect(visible).toBeChecked();

    await user.click(visible);
    expect(visible).not.toBeChecked();
    expect(store.getState().prefs.showSplines).toBe(false);

    // And picking the tool up again turns them back on, because a tool
    // that edits a thing shows the thing.
    store.setTool("brush");
    expect(store.getState().prefs.showSplines).toBe(false);
    store.setTool("spline");
    expect(store.getState().prefs.showSplines).toBe(true);
  });

  it("deletes the guide in hand, and clears the lot", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");
    expect(screen.getByRole("button", { name: "Delete spline" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled();

    store.startDraft({ x: 1, y: 1 });
    store.appendDraftPoint({ x: 5, y: 3 });
    store.finishDraft();
    expect(screen.getByRole("button", { name: "Delete spline" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Delete spline" }));
    expect(store.getState().plate.splines).toHaveLength(0);
  });

  it("takes the delete key on Delete spline only while the key deletes the spline", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("spline");
    const button = () => screen.getByRole("button", { name: "Delete spline" });
    store.startDraft({ x: 1, y: 1 });
    store.appendDraftPoint({ x: 5, y: 3 });
    // Mid-path the key takes back a point.
    expect(button()).not.toHaveAttribute("data-shortcut");
    store.finishDraft();
    expect(button()).toHaveAttribute("data-shortcut", DELETE_CHORD);
    // With a point selected the key deletes the point.
    const id = store.getState().activeSpline!.id;
    store.selectSpline(id, 0);
    expect(button()).not.toHaveAttribute("data-shortcut");
  });

  it("calls the Stamp's button Cancel, and says what it will do", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("stamp");
    const button = () => screen.getByTitle(/\(Esc\)$/);
    expect(button()).toHaveTextContent("Cancel");
    expect(button()).toBeDisabled();

    store.setStampPick("cut");
    store.edit("Write", (tx) => {
      tx.setCell(store.getState().plate.activeLayerId, 1, 1, { char: "x", fg: 1, bg: 2 });
    });
    store.grabStamp({ x: 1, y: 1, width: 1, height: 1 }, true, { x: 4, y: 2 });
    expect(button()).toHaveTextContent("Cancel");
    expect(button()).toHaveAttribute("title", "Put the cells back (Esc)");
    await user.click(button());
    expect(store.getState().floating).toBeNull();
    expect(store.cellAt(1, 1).char).toBe("x");

    store.grabStamp({ x: 1, y: 1, width: 1, height: 1 }, false, { x: 4, y: 2 });
    expect(button()).toHaveTextContent("Cancel");
    expect(button()).toHaveAttribute("title", "Clear the stamp (Esc)");
    await user.click(button());
    expect(store.getState().stamp).toBeNull();
  });

  it("finishes the spline in hand once it has a line, for a hand with no keyboard", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");
    const finish = () => screen.getByRole("button", { name: "Finish" });
    expect(finish()).toBeDisabled();
    expect(finish()).toHaveAttribute("title", "Finish the spline (Enter)");

    store.startDraft({ x: 1, y: 1 });
    expect(finish()).toBeDisabled();
    store.appendDraftPoint({ x: 5, y: 3 });
    await user.click(finish());

    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines).toHaveLength(1);
  });

  it("cancels the spline in hand, and deletes only a finished one", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");
    const cancel = () => screen.getByRole("button", { name: "Cancel" });
    const del = () => screen.getByRole("button", { name: "Delete spline" });
    expect(cancel()).toBeDisabled();
    expect(del()).toBeDisabled();

    store.startDraft({ x: 1, y: 1 });
    store.appendDraftPoint({ x: 5, y: 3 });
    expect(cancel()).toHaveAttribute("title", "Stop drawing and remove this spline (Esc)");
    expect(del()).toBeDisabled();
    await user.click(cancel());
    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines).toHaveLength(0);

    store.startDraft({ x: 1, y: 1 });
    store.appendDraftPoint({ x: 5, y: 3 });
    store.finishDraft();
    // A finished spline stays selected, so Delete takes it at once.
    expect(cancel()).toBeDisabled();
    await user.click(del());
    expect(store.getState().plate.splines).toHaveLength(0);
  });

  it("keeps its controls away from every other tool", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("brush");
    expect(screen.queryByRole("checkbox", { name: "Show" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Straight" })).toBeNull();
  });
});

describe("the reference bar", () => {
  const SRC = "data:image/png;base64,AAAA";

  it("greys every control but Open before there is a picture", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("reference");

    expect(screen.getByRole("button", { name: "Open…" })).toBeEnabled();
    for (const name of ["Reset", "Clear"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(screen.getByRole("spinbutton", { name: /Reference opacity/ })).toBeDisabled();
  });

  it("enables the controls once there is a picture", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    for (const name of ["Reset", "Clear"]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
    expect(screen.getByRole("spinbutton", { name: /Reference opacity/ })).toBeEnabled();
  });

  it("puts the picture and its opacity back on Reset", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const loaded = store.getState().plate.reference!;
    store.moveReference({ x: 3, y: 1, width: 10, height: 20 });
    store.setReferenceOpacity(0.7);

    const reset = screen.getByRole("button", { name: "Reset" });
    await user.click(reset);
    const after = store.getState().plate.reference!;
    expect([after.x, after.y, after.width, after.height]).toEqual([
      loaded.x,
      loaded.y,
      loaded.width,
      loaded.height,
    ]);
    expect(after.opacity).toBe(0.4);
  });

  it("shows the picture's opacity, with no slider, and steps it by 5%", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    expect(screen.queryByRole("slider", { name: "Opacity" })).toBeNull();
    const field = screen.getByRole("spinbutton", { name: /Reference opacity/ });
    expect(field).toHaveValue(40);

    await user.click(screen.getByRole("button", { name: /Increase reference opacity/ }));
    expect(store.getState().plate.reference!.opacity).toBe(0.45);
    await user.click(screen.getByRole("button", { name: /Decrease reference opacity/ }));
    await user.click(screen.getByRole("button", { name: /Decrease reference opacity/ }));
    expect(store.getState().plate.reference!.opacity).toBe(0.35);

    store.setReferenceOpacity(0.37);
    await user.click(screen.getByRole("button", { name: /Increase reference opacity/ }));
    expect(store.getState().plate.reference!.opacity).toBe(0.4);
  });

  it("reads 100% for a picture as loading fitted it", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 640, 100, 0.5);
    expect(screen.getByRole("spinbutton", { name: /Reference scale/ })).toHaveValue(100);
  });

  it("shows the picture's scale, and steps it about its middle", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const aspect = cellAspect(store.getState().plate.font);
    const box = referenceBox(store.getState().plate);
    store.setReferenceScale(53.4, aspect);
    const before = store.getState().plate.reference!;

    const field = screen.getByRole("spinbutton", { name: /Reference scale/ });
    expect(field).toHaveValue(53);

    await user.click(screen.getByRole("button", { name: /Increase reference scale/ }));
    const after = store.getState().plate.reference!;
    expect(referenceScale(after, box, aspect)).toBeCloseTo(55);
    expect(after.x + after.width / 2).toBeCloseTo(before.x + before.width / 2);
    expect(after.y + after.height / 2).toBeCloseTo(before.y + before.height / 2);
    expect(field).toHaveValue(55);
  });

  it("greys the scale before there is a picture", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("reference");
    expect(screen.getByRole("spinbutton", { name: /Reference scale/ })).toBeDisabled();
  });

  it("shows and hides the picture, as the Spline bar does its splines", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("reference");
    // Greyed with no picture, as the rest of the bar is.
    expect(screen.getByRole("checkbox", { name: "Show" })).toBeDisabled();

    store.setReferenceImage(SRC, 100, 100, 0.5);
    const show = await screen.findByRole("checkbox", { name: "Show" });
    expect(show).toBeChecked();
    await user.click(show);
    expect(store.getState().prefs.showReference).toBe(false);
    expect(show).not.toBeChecked();
  });

  it("takes the picture off the plate", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(store.getState().plate.reference).toBeNull();
  });
});
