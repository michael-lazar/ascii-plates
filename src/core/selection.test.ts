import { describe, expect, it } from "vitest";
import {
  combineSelection,
  computeBounds,
  invertSelection,
  linePoints,
  placeSelection,
  polygonSelection,
  rectFromPoints,
  rectSelection,
  resizeSelection,
  selectAll,
  selectionContains,
  selectionFromMask,
  selectionShape,
} from "@/core/selection";

/** Render a selection as rows of "#" and "." for readable assertions. */
function dump(selection: { width: number; height: number; mask: Uint8Array } | null): string[] {
  if (!selection) return [];
  const rows: string[] = [];
  for (let y = 0; y < selection.height; y++) {
    let line = "";
    for (let x = 0; x < selection.width; x++) {
      line += selection.mask[y * selection.width + x] ? "#" : ".";
    }
    rows.push(line);
  }
  return rows;
}

describe("selectionContains", () => {
  it("treats a null selection as the whole canvas", () => {
    expect(selectionContains(null, 0, 0)).toBe(true);
    expect(selectionContains(null, 999, 999)).toBe(true);
  });

  it("rejects points outside the canvas", () => {
    const selection = selectAll(2, 2);
    expect(selectionContains(selection, -1, 0)).toBe(false);
    expect(selectionContains(selection, 2, 0)).toBe(false);
  });
});

describe("rectSelection", () => {
  it("fills the rectangle", () => {
    expect(dump(rectSelection({ x: 1, y: 0, width: 2, height: 2 }, 4, 3))).toEqual([
      ".##.",
      ".##.",
      "....",
    ]);
  });

  it("clamps to the canvas and reports clamped bounds", () => {
    const selection = rectSelection({ x: -2, y: -2, width: 5, height: 5 }, 3, 3);
    expect(selection!.bounds).toEqual({ x: 0, y: 0, width: 3, height: 3 });
  });

  it("returns null for a rectangle entirely outside", () => {
    expect(rectSelection({ x: 9, y: 9, width: 2, height: 2 }, 3, 3)).toBeNull();
  });
});

describe("rectFromPoints", () => {
  it("is inclusive of both corners regardless of drag direction", () => {
    expect(rectFromPoints(3, 4, 1, 2)).toEqual({ x: 1, y: 2, width: 3, height: 3 });
    expect(rectFromPoints(1, 2, 3, 4)).toEqual({ x: 1, y: 2, width: 3, height: 3 });
  });

  it("gives a single cell for a click", () => {
    expect(rectFromPoints(2, 2, 2, 2)).toEqual({ x: 2, y: 2, width: 1, height: 1 });
  });
});

describe("computeBounds", () => {
  it("finds the tight box", () => {
    const mask = new Uint8Array(12);
    mask[5] = 1; // (1,1)
    mask[6] = 1; // (2,1)
    expect(computeBounds(mask, 4, 3)).toEqual({ x: 1, y: 1, width: 2, height: 1 });
  });

  it("returns null when nothing is set", () => {
    expect(computeBounds(new Uint8Array(12), 4, 3)).toBeNull();
  });
});

describe("selectionFromMask", () => {
  it("returns null for an empty stencil", () => {
    expect(selectionFromMask(new Uint8Array(4), 2, 2)).toBeNull();
  });
});

describe("polygonSelection", () => {
  it("needs at least three points", () => {
    expect(
      polygonSelection(
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        4,
        4,
      ),
    ).toBeNull();
  });

  it("fills a traced triangle including its outline", () => {
    const selection = polygonSelection(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
        { x: 0, y: 3 },
      ],
      4,
      4,
    );
    expect(dump(selection)).toEqual(["####", "###.", "##..", "#..."]);
  });

  it("fills a traced square", () => {
    const selection = polygonSelection(
      [
        { x: 1, y: 1 },
        { x: 3, y: 1 },
        { x: 3, y: 3 },
        { x: 1, y: 3 },
      ],
      5,
      5,
    );
    expect(dump(selection)).toEqual([".....", ".###.", ".###.", ".###.", "....."]);
  });

  it("clips a polygon that runs off the canvas", () => {
    const selection = polygonSelection(
      [
        { x: -5, y: -5 },
        { x: 10, y: -5 },
        { x: 10, y: 10 },
        { x: -5, y: 10 },
      ],
      3,
      3,
    );
    expect(dump(selection)).toEqual(["###", "###", "###"]);
  });
});

describe("linePoints", () => {
  it("walks a horizontal run", () => {
    expect(linePoints(0, 0, 3, 0).map((p) => p.x)).toEqual([0, 1, 2, 3]);
  });

  it("walks a diagonal", () => {
    expect(linePoints(0, 0, 2, 2)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]);
  });

  it("handles a zero-length line", () => {
    expect(linePoints(1, 1, 1, 1)).toEqual([{ x: 1, y: 1 }]);
  });

  it("walks backwards", () => {
    expect(linePoints(3, 0, 0, 0).map((p) => p.x)).toEqual([3, 2, 1, 0]);
  });
});

describe("invertSelection", () => {
  it("takes the cells left out, and leaves the ones taken in", () => {
    const inverted = invertSelection(
      rectSelection({ x: 1, y: 1, width: 2, height: 1 }, 4, 3),
      4,
      3,
    );

    expect(inverted?.bounds).toEqual({ x: 0, y: 0, width: 4, height: 3 });
    expect(selectionContains(inverted, 1, 1)).toBe(false);
    expect(selectionContains(inverted, 3, 1)).toBe(true);
  });

  it("selects everything from nothing, and nothing from everything", () => {
    expect(invertSelection(null, 4, 3)?.bounds).toEqual({ x: 0, y: 0, width: 4, height: 3 });
    expect(invertSelection(selectAll(4, 3), 4, 3)).toBeNull();
  });
});

describe("combineSelection", () => {
  const left = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 4, 1);
  const right = rectSelection({ x: 2, y: 0, width: 2, height: 1 }, 4, 1);

  it("replaces outright", () => {
    expect(dump(combineSelection(left, right, "replace"))).toEqual(["..##"]);
  });

  it("unions on add", () => {
    expect(dump(combineSelection(left, right, "add"))).toEqual(["####"]);
  });

  it("removes on subtract", () => {
    const all = selectAll(4, 1);
    expect(dump(combineSelection(all, right, "subtract"))).toEqual(["##.."]);
  });

  it("returns null when subtract clears everything", () => {
    expect(combineSelection(left, left, "subtract")).toBeNull();
  });

  it("adds onto nothing", () => {
    expect(dump(combineSelection(null, right, "add"))).toEqual(["..##"]);
  });

  it("subtracts from nothing as nothing", () => {
    expect(combineSelection(null, right, "subtract")).toBeNull();
  });
});

describe("selectionShape", () => {
  it("cuts the stencil down to its bounds", () => {
    const selection = polygonSelection(
      [
        { x: 1, y: 1 },
        { x: 3, y: 1 },
        { x: 1, y: 3 },
      ],
      5,
      5,
    );
    const shape = selectionShape(selection!);
    expect(shape.bounds).toEqual({ x: 0, y: 0, width: 3, height: 3 });
    expect(dump(shape)).toEqual(
      dump(selection)
        .slice(1, 4)
        .map((line) => line.slice(1, 4)),
    );
  });
});

describe("placeSelection", () => {
  it("sets the shape down at a corner", () => {
    expect(dump(placeSelection(selectAll(2, 1), 1, 1, 4, 2))).toEqual(["....", ".##."]);
  });

  it("clips what lands off the canvas, on either side", () => {
    expect(dump(placeSelection(selectAll(2, 1), 3, 0, 4, 1))).toEqual(["...#"]);
    expect(dump(placeSelection(selectAll(3, 1), -2, 0, 4, 1))).toEqual(["#..."]);
  });

  it("returns null when none of it lands", () => {
    expect(placeSelection(selectAll(2, 1), 9, 0, 4, 1)).toBeNull();
  });
});

describe("resizeSelection", () => {
  it("keeps the stencil anchored at the top-left", () => {
    const selection = selectAll(2, 2);
    expect(dump(resizeSelection(selection, 3, 3))).toEqual(["##.", "##.", "..."]);
  });

  it("truncates when shrinking", () => {
    const selection = selectAll(4, 1);
    expect(dump(resizeSelection(selection, 2, 1))).toEqual(["##"]);
  });
});
