import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MAX_NIB_SIZE, NIB_SHAPES } from "@/core/nib";
import { TOOLS, type ToolId } from "@/state/types";
import { renderUI } from "@/test/utils";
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
      expect(names()).toEqual(["Char", "Fg", "Bg"]);

      // Type writes whatever the keyboard sent, so the character is not a
      // choice -- only the two colours are.
      store.setTool("type");
      expect(names()).toEqual(["Fg", "Bg"]);

      // Erase clears whichever parts it is set to.
      store.setTool("erase");
      expect(names()).toEqual(["Char", "Fg", "Bg"]);

      for (const tool of ["stamp", "select", "dropper", "crop", "pan"] as const) {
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
      expect(store.getState().pickApply).toEqual({ char: false, fg: true, bg: true });
      expect(store.getState().apply.char).toBe(true);
      expect(picks.getByRole("button", { name: "Fg" })).toHaveAttribute(
        "title",
        "Pick up the foreground color",
      );
    });

    it("toggles a channel, and shows which ones are on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      expect(store.getState().apply).toEqual({ char: true, fg: true, bg: true });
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

    it("refuses to turn off the last channel, so a paint always writes something", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");

      await user.click(writes().getByRole("button", { name: "Char" }));
      await user.click(writes().getByRole("button", { name: "Fg" }));
      expect(store.getState().apply).toEqual({ char: false, fg: false, bg: true });

      // The guard in the store holds, and the button stays in step with it.
      await user.click(writes().getByRole("button", { name: "Bg" }));
      expect(store.getState().apply.bg).toBe(true);
      expect(writes().getByRole("button", { name: "Bg" })).toHaveAttribute("aria-pressed", "true");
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
      expect(outline).toHaveAttribute("aria-pressed", "true");

      await user.click(fill);
      expect(store.getState().shapeStyle).toBe("fill");
      expect(fill).toHaveAttribute("aria-pressed", "true");
      expect(outline).toHaveAttribute("aria-pressed", "false");
    });

    it("draws each style and names it, the caption left off the word", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("box");

      for (const [name, word] of [
        ["Shape outline", "Outline"],
        ["Shape fill", "Fill"],
      ] as const) {
        const button = screen.getByRole("button", { name });
        expect(button.querySelector("svg")).not.toBeNull();
        expect(button.textContent).toBe(word);
      }
    });
  });

  describe("size", () => {
    it("appears for the tools that draw a stroke, and not for the others", () => {
      const { store } = renderUI(<ToolOptions />);

      for (const tool of ["brush", "erase", "line", "box", "ellipse"] as const) {
        store.setTool(tool);
        expect(screen.getByRole("group", { name: "Nib" })).toBeInTheDocument();
      }

      for (const tool of ["type", "fill", "select", "dropper", "stamp", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Nib" })).toBeNull();
      }
    });

    it("goes away for a filled shape, which has no stroke to widen", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("ellipse");
      expect(screen.getByRole("group", { name: "Nib" })).toBeInTheDocument();

      store.setShapeStyle("fill");
      expect(screen.queryByRole("group", { name: "Nib" })).toBeNull();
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
      expect(sizeField()).toHaveAttribute("title", "5 by 3 cells");

      store.setBrushChar("漢");
      expect(sizeField()).toHaveAttribute("title", "3 by 3 glyphs");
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

      for (const tool of ["stamp", "select", "lasso"] as const) {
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
      store.setTool("stamp");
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

    it("puts the plate back in view from the pan tool", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("pan");

      await user.click(screen.getByRole("button", { name: "Reset" }));
      expect(store.getState().viewRequest).toMatchObject({ kind: "fit" });

      // Each press is its own request, even when it repeats the last one.
      const id = store.getState().viewRequest.id;
      await user.click(screen.getByRole("button", { name: "Reset" }));
      expect(store.getState().viewRequest.id).toBe(id + 1);

      // Fitting centres, so there is nothing for a Center to do.
      expect(screen.queryByRole("button", { name: "Center" })).toBeNull();
    });

    it("leaves the drawing tools without any", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of ["brush", "line", "box", "fill", "erase", "type", "dropper"] as const) {
        store.setTool(tool);
        for (const name of ["Select all", "Deselect", "Apply", "Reset", "Remove"]) {
          expect(screen.queryByRole("button", { name })).toBeNull();
        }
      }
    });

    it("marks Apply as the default, the one Enter does", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("crop");
      expect(screen.getByRole("button", { name: "Apply" })).toHaveClass("tool-options-default");
      expect(screen.getByRole("button", { name: "Reset" })).not.toHaveClass("tool-options-default");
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

    it("sets what counts as the same cell", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("fill");
      const match = screen.getByRole("combobox", { name: "Match" });
      expect(match).toHaveValue("cell");

      await user.selectOptions(match, "Foreground");
      expect(store.getState().fillMatch).toBe("fg");
    });

    it("keeps both away from every other tool", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");
      expect(screen.queryByRole("group", { name: "Reach" })).toBeNull();
      expect(screen.queryByRole("combobox", { name: "Match" })).toBeNull();
    });
  });

  describe("crop size", () => {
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
      expect(segments()).toEqual(["affects-label", "shape-label", "nib-label"]);

      // Filling the shape takes Nib away, and takes nothing with it:
      // Affects and Shape are where they were.
      store.setShapeStyle("fill");
      expect(segments()).toEqual(["affects-label", "shape-label"]);

      // Nothing about a selection is conditional, so its segments never
      // move at all.
      store.setTool("select");
      expect(segments()).toEqual(["paste-label", "Selection"]);
    });

    it("captions every segment, so no control is left unnamed", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of TOOLS.map((def) => def.id)) {
        store.setTool(tool);
        for (const group of screen.queryAllByRole("group")) {
          expect(group).toHaveAccessibleName();
        }
        // And every button on the bar sits in one of them, bar a number
        // field's own step buttons, which the field names.
        for (const button of screen.queryAllByRole("button")) {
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
        ["pan", "View"],
        ["spline", "Splines"],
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
        // Last but for the reference bar's hint, while it has no picture.
        const after = zone.nextElementSibling;
        if (after)
          expect(after.nextElementSibling?.firstElementChild).toHaveClass("tool-options-help");
      }
    });
  });
});

describe("the spline bar", () => {
  it("offers no curve choice, since every guide is straight", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("spline");
    expect(screen.queryByText("Curve")).toBeNull();
    expect(screen.queryByRole("button", { name: "Smooth" })).toBeNull();
  });

  it("only offers to close a path with enough points to close", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");
    expect(screen.getByRole("checkbox", { name: "Closed path" })).toBeDisabled();

    store.startDraft({ x: 1, y: 1 });
    store.appendDraftPoint({ x: 5, y: 3 });
    store.appendDraftPoint({ x: 9, y: 1 });
    expect(screen.getByRole("checkbox", { name: "Closed path" })).toBeEnabled();

    await user.click(screen.getByRole("checkbox", { name: "Closed path" }));
    expect(store.getState().draft?.closed).toBe(true);
    expect(screen.getByRole("checkbox", { name: "Closed path" })).toBeChecked();
  });

  it("shows and hides every guide from the one switch", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");

    const visible = screen.getByRole("checkbox", { name: "Visible" });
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

  it("keeps its controls away from every other tool", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("brush");
    expect(screen.queryByRole("checkbox", { name: "Visible" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Straight" })).toBeNull();
  });
});

describe("the reference bar", () => {
  const SRC = "data:image/png;base64,AAAA";

  it("greys every control before there is a picture, and says where to get one", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("reference");

    // Opening one is the File menu's, or a drop or paste.
    expect(screen.queryByRole("button", { name: "Open image…" })).toBeNull();
    for (const name of ["Reset", "Remove"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(screen.getByRole("slider", { name: "Opacity" })).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: /Reference opacity/ })).toBeDisabled();
    expect(screen.getByText(/No reference image/)).toBeInTheDocument();
  });

  it("keeps the controls and drops the hint once there is a picture", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    for (const name of ["Reset", "Remove"]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
    expect(screen.getByRole("slider", { name: "Opacity" })).toBeEnabled();
    expect(screen.queryByText(/No reference image/)).toBeNull();
  });

  it("puts the picture and its opacity back on Reset", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const loaded = store.getState().plate.reference!;
    store.moveReference({ x: 3, y: 1, width: 10, height: 20 });
    store.setReferenceOpacity(0.7);

    await user.click(screen.getByRole("button", { name: "Reset" }));
    const reset = store.getState().plate.reference!;
    expect([reset.x, reset.y, reset.width, reset.height]).toEqual([
      loaded.x,
      loaded.y,
      loaded.width,
      loaded.height,
    ]);
    expect(reset.opacity).toBe(0.4);
  });

  it("shows the picture's opacity, and sets it from the slider", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    const slider = screen.getByRole("slider", { name: "Opacity" });
    expect(slider).toHaveValue("40");
    expect(screen.getByRole("spinbutton", { name: /Reference opacity/ })).toHaveValue(40);

    fireEvent.change(slider, { target: { value: "65" } });
    expect(store.getState().plate.reference!.opacity).toBe(0.65);
  });

  it("leaves showing and hiding the picture to the toolbar and the View menu", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);
    expect(screen.queryByRole("checkbox", { name: "Visible" })).toBeNull();
  });

  it("takes the picture off the plate", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(store.getState().plate.reference).toBeNull();
  });
});
