import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NIBS, type Nib } from "@/core/nib";
import { TOOLS, type ToolId } from "@/state/types";
import { renderUI } from "@/test/utils";
import { ToolOptions } from "@/ui/ToolOptions";

/** The segments on the bar, left to right, by the group each one labels. */
function segments(): string[] {
  return screen.getAllByRole("group").map((group) => group.getAttribute("aria-labelledby") ?? "");
}

const writes = () => within(screen.getByRole("group", { name: "Affects" }));
const nib = () => within(screen.getByRole("group", { name: "Nib" }));

/** What a rung is called on the bar: the counts, then the shape. */
const rungName = (rung: Nib) => {
  if (rung.width === 1 && rung.height === 1) return "1 cell";
  const across =
    rung.width === rung.height ? `${rung.width} cells` : `${rung.width} by ${rung.height} cells`;
  return `${across}, ${rung.shape}`;
};

describe("ToolOptions", () => {
  it("names the live tool, whether or not it has any options", () => {
    const { store } = renderUI(<ToolOptions />);

    store.setTool("brush");
    expect(screen.getByText("Brush")).toBeInTheDocument();

    // Pan has nothing to set, only its two commands, and still says what
    // it is: the bar is one height always, so the canvas below it never
    // moves.
    store.setTool("pan");
    expect(screen.getByText("Pan")).toBeInTheDocument();
    expect(segments()).toEqual(["commands-label"]);
  });

  describe("writes", () => {
    it("offers the channels the tool will actually consult", () => {
      const { store } = renderUI(<ToolOptions />);

      store.setTool("brush");
      expect(
        writes()
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Char", "Fg", "Bg"]);

      // Type writes whatever the keyboard sent, so the character is not a
      // choice -- only the two colours are.
      store.setTool("type");
      expect(
        writes()
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Fg", "Bg"]);

      // Erase clears a cell outright and never looks at the flags.
      for (const tool of ["erase", "stamp", "select", "dropper", "crop", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Affects" })).toBeNull();
      }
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

    it("draws the styles rather than naming them", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("box");

      for (const name of ["Shape outline", "Shape fill"]) {
        const button = screen.getByRole("button", { name });
        expect(button.querySelector("svg")).not.toBeNull();
        expect(button.textContent).toBe("");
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

    it("offers the ladder, and nothing to type into", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const buttons = nib().getAllByRole("button");
      expect(buttons).toHaveLength(NIBS.length);
      buttons.forEach((button, index) => {
        expect(button).toHaveAccessibleName(rungName(NIBS[index]!));
        // Drawn, not numbered: the mark is the whole of the button.
        expect(button.textContent).toBe("");
        expect(button.querySelector("svg")).not.toBeNull();
      });
      expect(screen.queryByRole("spinbutton")).toBeNull();
      expect(screen.queryByRole("textbox")).toBeNull();
    });

    it("sets the whole nib that was pressed, shape and all", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("brush");
      expect(store.getState().nib).toEqual({ width: 1, height: 1, shape: "square" });

      for (const rung of NIBS) {
        await user.click(nib().getByRole("button", { name: rungName(rung) }));
        expect(store.getState().nib).toEqual(rung);

        const pressed = nib()
          .getAllByRole("button")
          .filter((button) => button.getAttribute("aria-pressed") === "true");
        expect(pressed).toHaveLength(1);
        expect(pressed[0]).toHaveAccessibleName(rungName(rung));
      }
    });

    it("says what each rung is in the tooltip, with the keys that walk them", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      expect(nib().getByRole("button", { name: "1 cell" })).toHaveAttribute(
        "title",
        "1 cell. Press [ or ] to step through nibs.",
      );
      // A rung that is not as deep as it is wide says both counts.
      expect(nib().getByRole("button", { name: "7 by 4 cells, round" })).toHaveAttribute(
        "title",
        "7 by 4 cells, round. Press [ or ] to step through nibs.",
      );
      expect(nib().getByRole("button", { name: "6 by 4 cells, square" })).toHaveAttribute(
        "title",
        "6 by 4 cells, square. Press [ or ] to step through nibs.",
      );
    });

    /**
     * The point of the whole arrangement: a button is the nib it sets. No
     * two rungs cover the same cells, so no two may draw the same mark --
     * which is also what stops a rung being added that earns nothing.
     * That the cross at 3 differs from the block at 3 is `nibOffsets`'
     * business, and is tested there.
     */
    it("draws each rung as the nib it is, and no two alike", () => {
      const { store } = renderUI(<ToolOptions />);
      store.setTool("brush");

      const marks = NIBS.map((rung) =>
        nib()
          .getByRole("button", { name: rungName(rung) })
          .querySelector("path")
          ?.getAttribute("d"),
      );
      for (const d of marks) expect(d).toBeTruthy();
      expect(new Set(marks).size).toBe(NIBS.length);
    });
  });

  describe("cursor", () => {
    it("rides with the Type tool alone", () => {
      const { store } = renderUI(<ToolOptions />);

      store.setTool("type");
      expect(screen.getByRole("group", { name: "Cursor" })).toBeInTheDocument();

      for (const tool of ["brush", "stamp", "select", "pan"] as const) {
        store.setTool(tool);
        expect(screen.queryByRole("group", { name: "Cursor" })).toBeNull();
      }
    });

    it("sets the cursor's style, and shows which one is on", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("type");
      const cursor = () => within(screen.getByRole("group", { name: "Cursor" }));

      expect(cursor().getByRole("button", { name: "Steady underline" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await user.click(cursor().getByRole("button", { name: "Blinking underline" }));
      expect(store.getState().prefs.cursorStyle).toBe("blinking-underline");

      await user.click(cursor().getByRole("button", { name: "Blinking block" }));
      expect(store.getState().prefs.cursorStyle).toBe("block");
      expect(cursor().getByRole("button", { name: "Blinking block" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(cursor().getByRole("button", { name: "Steady underline" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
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
      expect(screen.getByRole("button", { name: "None" })).toBeDisabled();

      await user.click(screen.getByRole("button", { name: "All" }));
      expect(store.getState().selection).not.toBeNull();
      expect(screen.getByRole("button", { name: "None" })).toBeEnabled();

      await user.click(screen.getByRole("button", { name: "None" }));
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

      await user.click(screen.getByRole("button", { name: "Fit to window" }));
      expect(store.getState().viewRequest).toMatchObject({ kind: "fit" });

      await user.click(screen.getByRole("button", { name: "Center" }));
      expect(store.getState().viewRequest).toMatchObject({ kind: "center" });

      // Each press is its own request, even when it repeats the last one.
      const id = store.getState().viewRequest.id;
      await user.click(screen.getByRole("button", { name: "Center" }));
      expect(store.getState().viewRequest.id).toBe(id + 1);
    });

    it("zooms in and out a step from the pan tool", async () => {
      const { store, user } = renderUI(<ToolOptions />);
      store.setTool("pan");
      const zoom = store.getState().viewport.zoom;

      await user.click(screen.getByRole("button", { name: "Zoom in" }));
      expect(store.getState().viewport.zoom).toBeCloseTo(zoom * 1.25);

      await user.click(screen.getByRole("button", { name: "Zoom out" }));
      expect(store.getState().viewport.zoom).toBeCloseTo(zoom);

      store.zoomBy(2);
      await user.click(screen.getByRole("button", { name: "Actual size" }));
      expect(store.getState().viewport.zoom).toBe(1);
    });

    it("leaves the drawing tools without any", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of ["brush", "line", "box", "fill", "erase", "type", "dropper"] as const) {
        store.setTool(tool);
        for (const name of ["All", "None", "Apply", "Fit", "Center"]) {
          expect(screen.queryByRole("button", { name })).toBeNull();
        }
      }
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
      expect(segments()).toEqual(["affects-label", "style-label", "nib-label"]);

      // Filling the shape takes Size away, and takes nothing with it:
      // Writes and Style are where they were.
      store.setShapeStyle("fill");
      expect(segments()).toEqual(["affects-label", "style-label"]);

      // Nothing about a selection is conditional, so its segments never
      // move at all.
      store.setTool("select");
      expect(segments()).toEqual(["paste-label", "commands-label"]);
    });

    it("captions every segment, so no control is left unnamed", () => {
      const { store } = renderUI(<ToolOptions />);
      for (const tool of TOOLS.map((def) => def.id)) {
        store.setTool(tool);
        for (const group of screen.queryAllByRole("group")) {
          expect(group).toHaveAccessibleName();
        }
        // And every button on the bar sits in one of them.
        for (const button of screen.queryAllByRole("button")) {
          expect(button.closest("fieldset")).not.toBeNull();
        }
      }
    });

    it("captions each tool's commands with what they act on", () => {
      const { store } = renderUI(<ToolOptions />);
      const captions: Array<[ToolId, string]> = [
        ["select", "Selection"],
        ["lasso", "Selection"],
        ["crop", "Crop area"],
        ["pan", "Zoom"],
        ["spline", "Splines"],
        ["reference", "Image"],
      ];
      for (const [tool, caption] of captions) {
        store.setTool(tool);
        expect(screen.getByRole("group", { name: caption })).toBeInTheDocument();
      }
      for (const tool of ["spline", "reference"] as const) {
        store.setTool(tool);
        const view = within(screen.getByRole("group", { name: "Visible" }));
        expect(view.getAllByRole("button").map((b) => b.textContent)).toEqual(["Show", "Hide"]);
      }
    });
  });
});

describe("the spline bar", () => {
  it("offers the curve presets, and says which is live", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");

    const smooth = screen.getByRole("button", { name: "Smooth" });
    // Straight to begin with: most guides are the centre line or a third.
    expect(screen.getByRole("button", { name: "Straight" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(smooth);
    expect(smooth).toHaveAttribute("aria-pressed", "true");
    // Remembered for the next guide drawn, not only for the selected one.
    expect(store.getState().splineTension).toBe(1);
  });

  it("only offers to close a path with enough points to close", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");
    expect(screen.getByRole("button", { name: "Closed" })).toBeDisabled();

    store.startDraft({ x: 1, y: 1 });
    store.appendDraftPoint({ x: 5, y: 3 });
    store.appendDraftPoint({ x: 9, y: 1 });
    expect(screen.getByRole("button", { name: "Closed" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Closed" }));
    expect(store.getState().draft?.closed).toBe(true);
  });

  it("shows and hides every guide from the one switch", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setTool("spline");

    const show = screen.getByRole("button", { name: "Show" });
    const hide = screen.getByRole("button", { name: "Hide" });
    expect(show).toHaveAttribute("aria-pressed", "true");
    expect(hide).toHaveAttribute("aria-pressed", "false");

    await user.click(hide);
    expect(show).toHaveAttribute("aria-pressed", "false");
    expect(hide).toHaveAttribute("aria-pressed", "true");
    expect(store.getState().prefs.showSplines).toBe(false);

    // Hide again is not a toggle: it stays hidden.
    await user.click(hide);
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
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled();

    store.startDraft({ x: 1, y: 1 });
    store.appendDraftPoint({ x: 5, y: 3 });
    store.finishDraft();
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(store.getState().plate.splines).toHaveLength(0);
  });

  it("keeps its controls away from every other tool", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("brush");
    expect(screen.queryByRole("button", { name: "Show" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Straight" })).toBeNull();
  });
});

describe("the reference bar", () => {
  const SRC = "data:image/png;base64,AAAA";

  it("offers to load a picture before there is one, and nothing that needs one", () => {
    const { store } = renderUI(<ToolOptions />);
    store.setTool("reference");

    expect(screen.getByRole("button", { name: "Load…" })).toBeEnabled();
    for (const name of ["Reset", "Remove", "Show", "Hide"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(screen.getByRole("slider", { name: "Opacity" })).toBeDisabled();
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

  it("shows and hides the picture from the View switch", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    const show = screen.getByRole("button", { name: "Show" });
    const hide = screen.getByRole("button", { name: "Hide" });
    expect(show).toHaveAttribute("aria-pressed", "true");

    await user.click(hide);
    expect(hide).toHaveAttribute("aria-pressed", "true");
    expect(store.getState().prefs.showReference).toBe(false);

    await user.click(show);
    expect(store.getState().prefs.showReference).toBe(true);
  });

  it("takes the picture off the plate", async () => {
    const { store, user } = renderUI(<ToolOptions />);
    store.setReferenceImage(SRC, 100, 100, 0.5);

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(store.getState().plate.reference).toBeNull();
  });
});
