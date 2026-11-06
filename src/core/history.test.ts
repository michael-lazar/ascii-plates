import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import { EMPTY, getCell, setCell } from "@/core/grid";
import {
  canRedo,
  canUndo,
  commit,
  commitSnapshot,
  createHistory,
  type History,
  redo,
  redoLabel,
  Transaction,
  undo,
  undoLabel,
} from "@/core/history";
import { createLayer, resetLayerIds } from "@/core/layer";
import { activeLayer, createPlate, type Plate } from "@/core/plate";

function plateAndHistory(): { plate: Plate; history: History } {
  const plate = createPlate(6, 2);
  plate.border.enabled = false;
  return { plate, history: createHistory() };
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
    const patches = tx.patches();
    expect(patches).toHaveLength(1);
    expect(patches[0]!.before).toEqual({ char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT });
    expect(patches[0]!.after).toEqual({ char: "a", fg: 1, bg: 2 });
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
    const patches = tx.patches();
    expect(patches).toHaveLength(1);
    expect(patches[0]!.before.char).toBe(EMPTY);
    expect(patches[0]!.after.char).toBe("b");
  });

  it("captures the cells a detached wide grapheme vacates", () => {
    const { plate } = plateAndHistory();
    setCell(activeLayer(plate).grid, 0, 0, { char: "漢", fg: 1, bg: 2 });
    const tx = new Transaction(plate);
    tx.setCell(plate.activeLayerId, 0, 0, { char: "x", fg: 3, bg: 4 });
    // Both the anchor and the vacated continuation cell are recorded.
    expect(
      tx
        .patches()
        .map((p) => p.index)
        .sort(),
    ).toEqual([0, 1]);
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
