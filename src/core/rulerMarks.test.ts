import { describe, expect, it } from "vitest";
import { deserializePlate, serializePlate } from "@/core/format";
import { commitRulerMarks, createHistory, redo, undo } from "@/core/history";
import { cropPlate, resizePlate } from "@/core/ops";
import { createPlate } from "@/core/plate";
import {
  describeRulerMark,
  edgeAt,
  fitRulerMarks,
  movedSpan,
  type RulerMark,
  type RulerSpan,
  readRulerMarks,
  resizedSpan,
  rulerMarkAt,
  shiftRulerMarks,
  spanMiddle,
  sweptSpan,
  withoutRepeats,
} from "@/core/rulerMarks";

const span = (start: number, end: number, axis: "x" | "y" = "x"): RulerSpan => ({
  kind: "span",
  axis,
  start,
  end,
});
const mark = (at: number, axis: "x" | "y" = "x"): RulerMark => ({ kind: "mark", axis, at });

/** A ruler with cell 0 at 20 pixels and cells 10 long, counting 40. */
const VIEW = { origin: 20, cellPx: 10, cells: 40 };

describe("describeRulerMark", () => {
  it("numbers a span by its first and last cells", () => {
    expect(describeRulerMark(span(8, 20))).toBe("Ruler span from 8 to 19");
    expect(describeRulerMark(span(3, 6, "y"))).toBe("Ruler span from 3 to 5");
  });

  it("puts a span one cell wide at that cell", () => {
    expect(describeRulerMark(span(4, 5))).toBe("Ruler span at 4");
  });

  it("gives a mark's place", () => {
    expect(describeRulerMark(mark(24))).toBe("Ruler mark at 24");
  });
});

describe("spanMiddle", () => {
  it("is an edge for an even span and a cell for an odd one", () => {
    expect(spanMiddle(span(6, 12))).toEqual({ kind: "edge", at: 9 });
    expect(spanMiddle(span(6, 11))).toEqual({ kind: "cell", at: 8 });
  });
});

describe("edgeAt", () => {
  it("snaps to the nearest edge, on the canvas", () => {
    expect(edgeAt(64, VIEW)).toBe(4);
    expect(edgeAt(66, VIEW)).toBe(5);
    expect(edgeAt(-100, VIEW)).toBe(0);
    expect(edgeAt(10_000, VIEW)).toBe(40);
  });
});

describe("rulerMarkAt", () => {
  const marks = [span(2, 10), mark(6), span(20, 24, "y")];

  it("takes a mark before the span it sits in", () => {
    expect(rulerMarkAt(marks, "x", 81, VIEW)).toEqual({ index: 1, part: "mark" });
  });

  it("takes a span by its ends and by its middle", () => {
    expect(rulerMarkAt(marks, "x", 41, VIEW)).toEqual({ index: 0, part: "start" });
    expect(rulerMarkAt(marks, "x", 119, VIEW)).toEqual({ index: 0, part: "end" });
    expect(rulerMarkAt(marks, "x", 55, VIEW)).toEqual({ index: 0, part: "body" });
  });

  it("only looks at the ruler asked about", () => {
    expect(rulerMarkAt(marks, "y", 55, VIEW)).toBeNull();
    expect(rulerMarkAt(marks, "x", 240, VIEW)).toBeNull();
  });
});

describe("sweptSpan", () => {
  it("runs from the pressed edge to the pointer's, either way", () => {
    expect(sweptSpan("x", 8, 20, false, 40)).toEqual(span(8, 20));
    expect(sweptSpan("x", 20, 8, false, 40)).toEqual(span(8, 20));
  });

  it("grows both ways with centred, and stays on the canvas", () => {
    expect(sweptSpan("x", 10, 13, true, 40)).toEqual(span(7, 13));
    expect(sweptSpan("x", 2, 6, true, 40)).toEqual(span(0, 6));
  });

  it("is nothing until it is a cell wide", () => {
    expect(sweptSpan("x", 8, 8, false, 40)).toBeNull();
  });
});

describe("resizedSpan", () => {
  it("moves one end and keeps the other", () => {
    expect(resizedSpan(span(8, 20), "end", 25, false, 40)).toEqual(span(8, 25));
    expect(resizedSpan(span(8, 20), "start", 3, false, 40)).toEqual(span(3, 20));
  });

  it("swaps ends when dragged past the other one", () => {
    expect(resizedSpan(span(8, 20), "end", 5, false, 40)).toEqual(span(5, 8));
  });

  it("never closes up", () => {
    expect(resizedSpan(span(8, 20), "end", 8, false, 40)).toEqual(span(8, 9));
  });

  it("moves both ends about the middle with centred, keeping its parity", () => {
    expect(resizedSpan(span(8, 12), "end", 14, true, 40)).toEqual(span(6, 14));
    expect(resizedSpan(span(8, 11), "end", 13, true, 40)).toEqual(span(6, 13));
  });
});

describe("movedSpan", () => {
  it("carries a span whole and keeps it on the canvas", () => {
    expect(movedSpan(span(8, 20), 5, 40)).toEqual(span(13, 25));
    expect(movedSpan(span(8, 20), 50, 40)).toEqual(span(28, 40));
    expect(movedSpan(span(8, 20), -50, 40)).toEqual(span(0, 12));
  });
});

describe("fitting and shifting", () => {
  it("drops what falls off and cuts spans to what is left", () => {
    const marks = [mark(5), mark(30), span(10, 30), span(25, 35), mark(4, "y")];
    expect(fitRulerMarks(marks, 20, 10)).toEqual([mark(5), span(10, 20), mark(4, "y")]);
  });

  it("moves each ruler's marks by its own axis", () => {
    expect(shiftRulerMarks([mark(5), span(2, 4, "y")], -3, 1)).toEqual([mark(2), span(3, 5, "y")]);
  });

  it("drops repeats", () => {
    expect(withoutRepeats([mark(5), span(1, 3), mark(5), mark(5, "y")])).toEqual([
      mark(5),
      span(1, 3),
      mark(5, "y"),
    ]);
  });
});

describe("in the document", () => {
  it("round-trips through a .plate", () => {
    const plate = { ...createPlate(40, 20), rulerMarks: [mark(10), span(2, 8, "y")] };
    expect(deserializePlate(serializePlate(plate)).rulerMarks).toEqual(plate.rulerMarks);
  });

  it("reads back only whole, sensible marks", () => {
    expect(
      readRulerMarks([
        { kind: "mark", axis: "x", at: 3 },
        { kind: "mark", axis: "z", at: 3 },
        { kind: "span", axis: "y", start: 5, end: 5 },
        { kind: "span", axis: "y", start: 1.5, end: 4 },
        "nonsense",
      ]),
    ).toEqual([mark(3)]);
  });

  it("goes with the art when the canvas is cropped", () => {
    const history = createHistory();
    const plate = { ...createPlate(40, 20), rulerMarks: [mark(10), span(2, 8), mark(3, "y")] };
    const cropped = cropPlate(history, plate, { x: 4, y: 0, width: 20, height: 20 });
    expect(cropped.rulerMarks).toEqual([mark(6), span(0, 4), mark(3, "y")]);
    expect(undo(history, cropped)!.rulerMarks).toEqual(plate.rulerMarks);
  });

  it("stays at the top-left when the canvas is resized", () => {
    const history = createHistory();
    const plate = { ...createPlate(40, 20), rulerMarks: [mark(10), span(20, 36)] };
    expect(resizePlate(history, plate, 30, 20).rulerMarks).toEqual([mark(10), span(20, 30)]);
  });

  it("is one undo step a change", () => {
    const history = createHistory();
    const plate = createPlate(40, 20);
    const after = [mark(4)];
    expect(commitRulerMarks(history, "Add mark", plate.rulerMarks, after)).toBe(true);
    expect(commitRulerMarks(history, "Add mark", after, [mark(4)])).toBe(false);
    const changed = { ...plate, rulerMarks: after };
    const back = undo(history, changed)!;
    expect(back.rulerMarks).toEqual([]);
    expect(redo(history, back)!.rulerMarks).toEqual(after);
  });
});
