import { describe, expect, it } from "vitest";
import { choosesNibShape, toolNib } from "@/state/types";

describe("toolNib", () => {
  it("draws the shapes with a square nib of the chosen size", () => {
    for (const tool of ["box", "ellipse"] as const) {
      expect(choosesNibShape(tool)).toBe(false);
      expect(toolNib(tool, { shape: "circle", size: 4 })).toEqual({ shape: "square", size: 4 });
    }
  });

  it("leaves the freehand tools the nib they were given", () => {
    for (const tool of ["brush", "erase", "line"] as const) {
      expect(choosesNibShape(tool)).toBe(true);
      expect(toolNib(tool, { shape: "cross", size: 3 })).toEqual({ shape: "cross", size: 3 });
    }
  });
});
