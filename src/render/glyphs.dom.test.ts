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

  it("says which characters it has already answered for", () => {
    installGlyphCanvas({ missing: ["\u2588"] });
    const probe = createGlyphProbe("Menlo")!;

    expect(probe.known("A")).toBe(false);
    probe.draws("A");
    expect(probe.known("A")).toBe(true);
    expect(probe.known("B")).toBe(false);
  });

  it("answers the same character the same way twice", () => {
    installGlyphCanvas({ missing: ["\u2588"] });
    const probe = createGlyphProbe("Menlo")!;

    expect(probe.draws("A")).toBe(probe.draws("A"));
    expect(probe.draws("\u2588")).toBe(probe.draws("\u2588"));
  });

  describe("with a canvas that measures bounding boxes", () => {
    it("answers from the metrics without reading pixels", () => {
      const canvas = installGlyphCanvas({ missing: ["\u2588"], metrics: true });
      const probe = createGlyphProbe("Menlo")!;
      const setup = canvas.reads();

      expect(probe.draws("A")).toBe(true);
      expect(probe.draws("漢")).toBe(true);
      // Two drawn characters, neither of them read back.
      expect(canvas.reads()).toBe(setup);
    });

    it("still reads the pixels of a character that measures like the box", () => {
      // A full block is exactly the tofu's size and shape by metrics alone,
      // so metrics cannot clear it; the pixels can, and do.
      const canvas = installGlyphCanvas({
        missing: ["\u2581"],
        metrics: true,
        boxSized: ["\u2588"],
      });
      const probe = createGlyphProbe("Menlo")!;
      const setup = canvas.reads();

      expect(probe.draws("\u2588")).toBe(true);
      expect(probe.draws("\u2581")).toBe(false);
      expect(canvas.reads()).toBe(setup + 2);
    });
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
