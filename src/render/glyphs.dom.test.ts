import { describe, expect, it } from "vitest";
import { createGlyphProbe } from "@/render/glyphs";
import { installGlyphCanvas } from "@/test/utils";

describe("createGlyphProbe", () => {
  it("tells a drawn character from the empty box", () => {
    installGlyphCanvas({ missing: ["\u2588"] });
    const probe = createGlyphProbe("Menlo");

    expect(probe).not.toBeNull();
    expect(probe!.draws("A")).toBe(true);
    expect(probe!.draws("\u2588")).toBe(false);
  });

  it("answers the same character the same way twice", () => {
    installGlyphCanvas({ missing: ["\u2588"] });
    const probe = createGlyphProbe("Menlo")!;

    expect(probe.draws("A")).toBe(probe.draws("A"));
    expect(probe.draws("\u2588")).toBe(probe.draws("\u2588"));
  });

  it("gives up when every character looks alike", () => {
    // The suite's own stub: a canvas that reports nothing it drew.
    expect(createGlyphProbe("Menlo")).toBeNull();
  });

  it("gives up when missing characters do not look alike", () => {
    // A platform that draws a different box per Unicode block has no one
    // box to compare against, so a match says nothing.
    installGlyphCanvas({ everythingDrawn: true });
    expect(createGlyphProbe("Menlo")).toBeNull();
  });
});
