/**
 * Clear Cached Data: every cache, in every window, and nothing else.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installGlyphCanvas } from "@/test/utils";
import { clearCachedData, followCacheClears } from "@/ui/caches";
import { drawableGlyphs } from "@/ui/drawableGlyphs";
import { lookupIndex } from "@/ui/lookupIndex";

describe("clearCachedData", () => {
  let clearIndex: ReturnType<typeof vi.spyOn>;
  let clearDrawable: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    clearIndex = vi.spyOn(lookupIndex, "clear").mockResolvedValue();
    clearDrawable = vi.spyOn(drawableGlyphs, "clear").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("clears every cache, and what was kept under the old names", async () => {
    localStorage.setItem("ascii-plates.undrawable.v1", "{}");
    localStorage.setItem("ascii-plates.preferences.v1", "{}");
    await clearCachedData();
    expect(clearIndex).toHaveBeenCalledOnce();
    expect(clearDrawable).toHaveBeenCalledOnce();
    expect(localStorage.getItem("ascii-plates.undrawable.v1")).toBeNull();
    expect(localStorage.getItem("ascii-plates.preferences.v1")).toBe("{}");
  });

  it("is followed by the other windows", async () => {
    const stop = followCacheClears();
    try {
      // Another window's clear, as it arrives here.
      const other = new BroadcastChannel("ascii-plates.cache");
      other.postMessage("clear");
      other.close();
      await vi.waitFor(() => {
        expect(clearIndex).toHaveBeenCalledOnce();
      });
      expect(clearDrawable).toHaveBeenCalledOnce();
    } finally {
      stop();
    }
  });
});

describe("drawableGlyphs.clear", () => {
  it("forgets what was kept and measures the same characters again", async () => {
    installGlyphCanvas({ missing: ["B"] });
    drawableGlyphs.measure("fonts", ["A", "B"]);
    await vi.waitFor(() => {
      expect(drawableGlyphs.ready).toBe(true);
    });
    expect(localStorage.getItem("ascii-plates.cache.undrawable.v1")).not.toBeNull();

    drawableGlyphs.clear();
    expect(localStorage.getItem("ascii-plates.cache.undrawable.v1")).toBeNull();
    expect(drawableGlyphs.ready).toBe(false);
    await vi.waitFor(() => {
      expect(drawableGlyphs.ready).toBe(true);
    });
    expect(drawableGlyphs.draws("A")).toBe(true);
    expect(drawableGlyphs.draws("B")).toBe(false);
  });
});
