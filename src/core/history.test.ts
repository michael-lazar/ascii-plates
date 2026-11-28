import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_INHERIT } from "@/core/colors";
import { ATTR_BOLD, EMPTY, getCell, setCell } from "@/core/grid";
import {
  beginGroup,
  canRedo,
  canUndo,
  commit,
  commitSnapshot,
  commitSplines,
  createHistory,
  endGroup,
  entryPatches,
  type History,
  type LayerPatch,
  redo,
  redoLabel,
  Transaction,
  undo,
  undoLabel,
} from "@/core/history";
import { createLayer, resetLayerIds } from "@/core/layer";
import { activeLayer, createPlate, type Plate } from "@/core/plate";
import { createSpline, resetSplineIds, splinePoint } from "@/core/spline";

function plateAndHistory(): { plate: Plate; history: History } {
  const plate = createPlate(6, 2);
  plate.frame.border = BORDER_NONE_ID;
  return { plate, history: createHistory() };
}

function cellOf(patch: LayerPatch, side: "before" | "after", i: number) {
  const cells = patch[side];
  return { char: cells.chars[i], fg: cells.fg[i], bg: cells.bg[i], attrs: cells.attrs[i] };
}

function charAt(plate: Plate, x: number, y: number): string {
  return getCell(activeLayer(plate).grid, x, y).char;
}

beforeEach(() => {
  resetLayerIds();
});

describe("Transaction", () => {
  it("starts empty", () => {
    const { plate } = plateAndHistory();
    expect(new Transaction(plate).isEmpty).toBe(true);
  });

  it("records a before/after pair for a changed cell", () => {
    const { plate } = plateAndHistory();
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 1, 0, { char: "a", fg: 1, bg: 2 });
    const [patch, ...others] = tx.patches();
    expect(others).toHaveLength(0);
    expect(Array.from(patch!.indices)).toEqual([1]);
    expect(cellOf(patch!, "before", 0)).toEqual({
      char: EMPTY,
      fg: COLOR_INHERIT,
      bg: COLOR_INHERIT,
      attrs: 0,
    });
    expect(cellOf(patch!, "after", 0)).toEqual({ char: "a", fg: 1, bg: 2, attrs: 0 });
  });

  it("drops cells that end up unchanged", () => {
    const { plate } = plateAndHistory();
    setCell(activeLayer(plate).grid, 1, 0, { char: "a", fg: 1, bg: 2 });
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 1, 0, { char: "a", fg: 1, bg: 2 });
    expect(tx.patches()).toHaveLength(0);
  });

  it("keeps the earliest before value when a cell is written twice", () => {
    const { plate } = plateAndHistory();
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 0, 0, { char: "a", fg: 1, bg: 2 });
    tx.setCell(plate.activeLayerId, 0, 0, { char: "b", fg: 3, bg: 4 });
    const [patch] = tx.patches();
    expect(patch!.indices).toHaveLength(1);
    expect(patch!.before.chars[0]).toBe(EMPTY);
    expect(patch!.after.chars[0]).toBe("b");
  });

  it("captures the cells a detached wide grapheme vacates", () => {
    const { plate } = plateAndHistory();
    setCell(activeLayer(plate).grid, 0, 0, { char: "漢", fg: 1, bg: 2 });
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 0, 0, { char: "x", fg: 3, bg: 4 });
    // Both the anchor and the vacated continuation cell are recorded.
    expect(Array.from(tx.patches()[0]!.indices)).toEqual([0, 1]);
  });

  it("refuses to write to a locked layer", () => {
    const { plate } = plateAndHistory();
    activeLayer(plate).locked = true;
    const tx = new Transaction(plate);
    expect(tx.setCell(plate.activeLayerId, 0, 0, { char: "a", fg: 1, bg: 2 })).toBe(false);
    expect(tx.isEmpty).toBe(true);
  });
});

describe("commit", () => {
  it("records an entry and reports success", () => {
    const { plate, history } = plateAndHistory();
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 0, 0, { char: "a", fg: 1, bg: 2 });
    expect(commit(history, tx, "Type")).toBe(true);
    expect(history.entries).toHaveLength(1);
    expect(undoLabel(history)).toBe("Type");
  });

  it("ignores a no-op edit", () => {
    const { plate, history } = plateAndHistory();
    expect(commit(history, new Transaction(plate), "Type")).toBe(false);
    expect(history.entries).toHaveLength(0);
  });
});

describe("undo / redo of cell edits", () => {
  it("restores and reapplies a cell", () => {
    const { plate, history } = plateAndHistory();
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 1, 0, { char: "a", fg: 1, bg: 2 });
    commit(history, tx, "Type");

    expect(charAt(plate, 1, 0)).toBe("a");
    undo(history, plate);
    expect(charAt(plate, 1, 0)).toBe(EMPTY);
    redo(history, plate);
    expect(charAt(plate, 1, 0)).toBe("a");
  });

  it("restores and reapplies a change of style alone", () => {
    const { plate, history } = plateAndHistory();
    const grid = activeLayer(plate).grid;
    setCell(grid, 1, 0, { char: "a", fg: 1, bg: 2 });

    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 1, 0, { char: "a", fg: 1, bg: 2, attrs: ATTR_BOLD });
    commit(history, tx, "Bold");

    expect(getCell(grid, 1, 0).attrs).toBe(ATTR_BOLD);
    undo(history, plate);
    expect(getCell(grid, 1, 0).attrs).toBeUndefined();
    redo(history, plate);
    expect(getCell(grid, 1, 0).attrs).toBe(ATTR_BOLD);
  });

  it("restores both halves of a detached wide grapheme", () => {
    const { plate, history } = plateAndHistory();
    setCell(activeLayer(plate).grid, 0, 0, { char: "漢", fg: 1, bg: 2 });

    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 0, 0, { char: "x", fg: 3, bg: 4 });
    commit(history, tx, "Type");
    expect(charAt(plate, 1, 0)).toBe(EMPTY);

    undo(history, plate);
    expect(charAt(plate, 0, 0)).toBe("漢");
    expect(getCell(activeLayer(plate).grid, 1, 0).char).not.toBe(EMPTY);
  });

  it("walks a multi-step stack in order", () => {
    const { plate, history } = plateAndHistory();
    for (const char of ["a", "b", "c"]) {
      const tx = new Transaction(plate);
      tx.setCell(plate.activeLayerId, 0, 0, { char, fg: 1, bg: 2 });
      commit(history, tx, `Type ${char}`);
    }
    expect(charAt(plate, 0, 0)).toBe("c");
    undo(history, plate);
    expect(charAt(plate, 0, 0)).toBe("b");
    undo(history, plate);
    expect(charAt(plate, 0, 0)).toBe("a");
    redo(history, plate);
    expect(charAt(plate, 0, 0)).toBe("b");
  });

  it("reports when there is nothing to undo or redo", () => {
    const { plate, history } = plateAndHistory();
    expect(canUndo(history)).toBe(false);
    expect(undo(history, plate)).toBeNull();
    expect(canRedo(history)).toBe(false);
    expect(redo(history, plate)).toBeNull();
    expect(undoLabel(history)).toBeNull();
    expect(redoLabel(history)).toBeNull();
  });

  it("discards the redo branch once a new edit lands", () => {
    const { plate, history } = plateAndHistory();
    for (const char of ["a", "b"]) {
      const tx = new Transaction(plate);
      tx.setCell(plate.activeLayerId, 0, 0, { char, fg: 1, bg: 2 });
      commit(history, tx, `Type ${char}`);
    }
    undo(history, plate);
    expect(canRedo(history)).toBe(true);

    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 1, 0, { char: "z", fg: 1, bg: 2 });
    commit(history, tx, "Type z");
    expect(canRedo(history)).toBe(false);
    expect(history.entries).toHaveLength(2);
  });

  it("trims the oldest entries past the limit", () => {
    const { plate } = plateAndHistory();
    const history = createHistory(3);
    for (const char of ["a", "b", "c", "d", "e"]) {
      const tx = new Transaction(plate);
      tx.setCell(plate.activeLayerId, 0, 0, { char, fg: 1, bg: 2 });
      commit(history, tx, `Type ${char}`);
    }
    expect(history.entries).toHaveLength(3);
    expect(history.entries[0]!.label).toBe("Type c");
    expect(history.position).toBe(3);
  });
});

describe("commitSnapshot", () => {
  it("returns the mutated plate and leaves the original alone", () => {
    const { plate, history } = plateAndHistory();
    const next = commitSnapshot(history, plate, "Resize", (draft) => {
      draft.width = 99;
    });
    expect(next.width).toBe(99);
    expect(plate.width).toBe(6);
  });

  it("undoes back to the pre-change plate", () => {
    const { plate, history } = plateAndHistory();
    const next = commitSnapshot(history, plate, "Add layer", (draft) => {
      draft.layers.push(createLayer(draft.width, draft.height, "Layer 2"));
    });
    expect(next.layers).toHaveLength(2);

    const undone = undo(history, next);
    expect(undone!.layers).toHaveLength(1);
    const redone = redo(history, undone!);
    expect(redone!.layers).toHaveLength(2);
  });

  it("isolates the snapshot from later mutation of the returned plate", () => {
    const { plate, history } = plateAndHistory();
    const next = commitSnapshot(history, plate, "Resize", (draft) => {
      draft.width = 10;
    });
    next.width = 777;
    expect(redoLabel(history)).toBeNull();
    undo(history, next);
    const redone = redo(history, next);
    expect(redone!.width).toBe(10);
  });
});

describe("commitSplines", () => {
  it("steps the guides back and forward again", () => {
    resetSplineIds();
    const history = createHistory();
    const plate = createPlate(8, 4);
    const before = plate.splines;
    const after = [createSpline([splinePoint(1, 1), splinePoint(6, 3)])];

    expect(commitSplines(history, "Draw spline", before, after)).toBe(true);
    plate.splines = after;

    const undone = undo(history, plate)!;
    expect(undone.splines).toEqual([]);
    const redone = redo(history, undone)!;
    expect(redone.splines[0]!.points).toHaveLength(2);
  });

  it("declines a step where nothing moved", () => {
    resetSplineIds();
    const history = createHistory();
    const spline = createSpline([splinePoint(1, 1), splinePoint(6, 3)]);
    const same = createSpline([splinePoint(1, 1), splinePoint(6, 3)]);
    // Same id, same points: a press that grabbed a point and put it back.
    same.id = spline.id;
    expect(commitSplines(history, "Move point", [spline], [same])).toBe(false);
    expect(history.entries).toHaveLength(0);
  });

  it("notices a point that moved by a fraction of a cell", () => {
    resetSplineIds();
    const history = createHistory();
    const spline = createSpline([splinePoint(1, 1), splinePoint(6, 3)]);
    const moved = { ...spline, points: [spline.points[0]!, splinePoint(6, 3.25)] };
    expect(commitSplines(history, "Move point", [spline], [moved])).toBe(true);
  });

  it("interleaves with cell edits in the one stack", () => {
    resetSplineIds();
    const history = createHistory();
    let plate = createPlate(8, 4);
    const layerId = activeLayer(plate).id;

    const tx = new Transaction(plate);
    tx.setCell(layerId, 1, 1, { char: "a", fg: 1, bg: COLOR_INHERIT });
    commit(history, tx, "Paint");

    const drawn = [createSpline([splinePoint(1, 1), splinePoint(6, 3)])];
    commitSplines(history, "Draw spline", plate.splines, drawn);
    plate.splines = drawn;

    // Back over the guide, then back over the cell.
    plate = undo(history, plate)!;
    expect(plate.splines).toEqual([]);
    expect(getCell(activeLayer(plate).grid, 1, 1).char).toBe("a");

    plate = undo(history, plate)!;
    expect(getCell(activeLayer(plate).grid, 1, 1).char).toBe(EMPTY);
  });
});

describe("groups", () => {
  it("takes back several steps of different kinds as one", () => {
    const { plate, history } = plateAndHistory();
    const mark = beginGroup(history);
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 0, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
    commit(history, tx, "Paint");
    const withLayer = commitSnapshot(history, plate, "Add layer", (draft) => {
      draft.layers.push(createLayer(draft.width, draft.height, "Second"));
    });
    expect(endGroup(history, mark, "Both")).toBe(true);

    expect(history.entries).toHaveLength(1);
    expect(undoLabel(history)).toBe("Both");

    const undone = undo(history, withLayer)!;
    expect(undone.layers).toHaveLength(1);
    expect(charAt(undone, 0, 0)).toBe(EMPTY);
    expect(canUndo(history)).toBe(false);

    const redone = redo(history, undone)!;
    expect(redone.layers).toHaveLength(2);
    expect(charAt(redone, 0, 0)).toBe("a");
  });

  it("keeps a single step as it is, under the group's label", () => {
    const { plate, history } = plateAndHistory();
    const mark = beginGroup(history);
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 0, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
    commit(history, tx, "Paint");
    endGroup(history, mark, "Renamed");

    expect(history.entries[0]!.kind).toBe("cells");
    expect(undoLabel(history)).toBe("Renamed");
  });

  it("leaves the history alone when nothing was done", () => {
    const { history } = plateAndHistory();
    expect(endGroup(history, beginGroup(history), "Nothing")).toBe(false);
    expect(history.entries).toHaveLength(0);
  });

  it("is not trimmed while it is open, and counts as one step once it is closed", () => {
    const { plate } = plateAndHistory();
    const history = createHistory(2);
    const paint = (char: string) => {
      const tx = new Transaction(plate);
      tx.setCell(plate.activeLayerId, 0, 0, { char, fg: 1, bg: COLOR_INHERIT });
      commit(history, tx, char);
    };
    paint("a");
    const mark = beginGroup(history);
    paint("b");
    paint("c");
    paint("d");
    endGroup(history, mark, "Three");

    expect(history.limit).toBe(2);
    expect(history.entries.map((entry) => entry.label)).toEqual(["a", "Three"]);
    undo(history, plate);
    expect(charAt(plate, 0, 0)).toBe("a");
  });

  it("gathers the cell patches of every step inside it", () => {
    const { plate, history } = plateAndHistory();
    const mark = beginGroup(history);
    for (const x of [0, 1]) {
      const tx = new Transaction(plate);
      tx.setCell(plate.activeLayerId, x, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
      commit(history, tx, "Paint");
    }
    endGroup(history, mark, "Two");
    expect(entryPatches(history.entries[0]!)).toHaveLength(2);
  });
});
