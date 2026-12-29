import { describe, expect, it } from "vitest";
import type { RulerMark } from "@/core/rulerMarks";
import { beginRulerDrag, endRulerDrag, moveRulerDrag } from "@/state/rulerGesture";

/** A ruler with cell 0 at 20 pixels and cells 10 long, counting 40, 17 deep. */
const VIEW = { origin: 20, cellPx: 10, cells: 40 };
const DEPTH = 17;

/** Press at `along`, move through `moves`, let go: what is left, and the step's label. */
function gesture(
  marks: readonly RulerMark[],
  along: number,
  moves: Array<[along: number, across: number, centred?: boolean]>,
  across = 8,
) {
  const drag = beginRulerDrag(marks, "x", along, across, DEPTH, VIEW);
  let edit = null;
  for (const [a, c, centred = false] of moves) edit = moveRulerDrag(drag, a, c, centred, VIEW);
  return endRulerDrag(drag, edit, VIEW);
}

describe("a ruler gesture", () => {
  it("adds a mark at the nearest edge on a click", () => {
    expect(gesture([], 84, [])).toEqual({
      change: { label: "Add mark", marks: [{ kind: "mark", axis: "x", at: 6 }] },
      selected: 0,
    });
  });

  it("treats a small wobble as a click", () => {
    expect(gesture([], 84, [[85, 9]])?.change?.label).toBe("Add mark");
  });

  it("sweeps a span along the ruler", () => {
    expect(
      gesture([], 100, [
        [160, 8],
        [220, 9],
      ]),
    ).toEqual({
      change: { label: "Add span", marks: [{ kind: "span", axis: "x", start: 8, end: 20 }] },
      selected: 0,
    });
  });

  it("grows a span from its centre with Alt", () => {
    expect(gesture([], 120, [[150, 8, true]])?.change?.marks).toEqual([
      { kind: "span", axis: "x", start: 7, end: 13 },
    ]);
  });

  it("pulls a mark out onto the canvas", () => {
    expect(
      gesture([], 100, [
        [102, 40],
        [131, 120],
      ]),
    ).toEqual({
      change: { label: "Add mark", marks: [{ kind: "mark", axis: "x", at: 11 }] },
      selected: 0,
    });
  });

  it("keeps a span a span when it wanders onto the canvas", () => {
    expect(
      gesture([], 100, [
        [140, 10],
        [160, 80],
      ])?.change?.label,
    ).toBe("Add span");
  });

  it("makes nothing of a sweep that ends where it began", () => {
    expect(
      gesture([], 100, [
        [160, 8],
        [100, 8],
      ]),
    ).toBeNull();
  });

  it("moves a mark", () => {
    const marks: RulerMark[] = [{ kind: "mark", axis: "x", at: 6 }];
    expect(gesture(marks, 80, [[150, 8]])).toEqual({
      change: { label: "Move mark", marks: [{ kind: "mark", axis: "x", at: 13 }] },
      selected: 0,
    });
  });

  it("resizes a span by an end and moves it by its middle", () => {
    const marks: RulerMark[] = [{ kind: "span", axis: "x", start: 2, end: 10 }];
    expect(gesture(marks, 120, [[160, 8]])?.change).toEqual({
      label: "Resize span",
      marks: [{ kind: "span", axis: "x", start: 2, end: 14 }],
    });
    expect(gesture(marks, 60, [[90, 8]])?.change).toEqual({
      label: "Move span",
      marks: [{ kind: "span", axis: "x", start: 5, end: 13 }],
    });
  });

  it("selects a span on a click inside it or on an end, and adds nothing", () => {
    const marks: RulerMark[] = [
      { kind: "mark", axis: "x", at: 30 },
      { kind: "span", axis: "x", start: 2, end: 10 },
    ];
    expect(gesture(marks, 60, [])).toEqual({ change: null, selected: 1 });
    expect(gesture(marks, 120, [])).toEqual({ change: null, selected: 1 });
  });

  it("selects a mark on a click on it", () => {
    expect(gesture([{ kind: "mark", axis: "x", at: 6 }], 80, [])).toEqual({
      change: null,
      selected: 0,
    });
  });

  it("leaves a mark made beside others selected", () => {
    const marks: RulerMark[] = [{ kind: "mark", axis: "x", at: 30 }];
    expect(gesture(marks, 84, [])?.selected).toBe(1);
  });

  it("deletes what is dragged off the ruler's outer side", () => {
    const marks: RulerMark[] = [
      { kind: "mark", axis: "x", at: 6 },
      { kind: "span", axis: "x", start: 20, end: 30 },
    ];
    expect(gesture(marks, 80, [[80, -20]])).toEqual({
      change: { label: "Delete mark", marks: [{ kind: "span", axis: "x", start: 20, end: 30 }] },
      selected: null,
    });
  });

  it("makes nothing of a new one dragged off the outer side", () => {
    expect(
      gesture([], 100, [
        [160, 8],
        [160, -20],
      ]),
    ).toBeNull();
  });

  it("shows the drag before it is let go, and says when it would delete", () => {
    const drag = beginRulerDrag([], "x", 100, 8, DEPTH, VIEW);
    expect(moveRulerDrag(drag, 101, 8, false, VIEW)).toBeNull();
    expect(moveRulerDrag(drag, 160, 8, false, VIEW)).toEqual({
      marks: [{ kind: "span", axis: "x", start: 8, end: 14 }],
      active: 0,
      deleting: false,
    });
    expect(moveRulerDrag(drag, 160, -20, false, VIEW)?.deleting).toBe(true);
  });
});
