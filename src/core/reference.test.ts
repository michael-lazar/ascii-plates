import { describe, expect, it } from "vitest";
import {
  clampOpacity,
  createReference,
  DEFAULT_REFERENCE_OPACITY,
  dragReference,
  fitRect,
  MIN_REFERENCE_OPACITY,
  MIN_REFERENCE_SIDE,
  naturalCellRatio,
  type ReferenceImage,
  readReference,
  translateReference,
} from "@/core/reference";

const SRC = "data:image/png;base64,AAAA";

/** A cell half as wide as it is tall, which is about what every monospace font measures. */
const ASPECT = 0.5;

/** A 200x100 picture: twice as wide as it is tall, so four times as many cells across. */
function picture(overrides: Partial<ReferenceImage> = {}): ReferenceImage {
  return {
    src: SRC,
    naturalWidth: 200,
    naturalHeight: 100,
    x: 0,
    y: 0,
    width: 40,
    height: 10,
    opacity: DEFAULT_REFERENCE_OPACITY,
    ...overrides,
  };
}

const ROOMY = { keepRatio: false, fromCentre: false };

describe("the reference image's shape", () => {
  it("is measured in cells, which are half as wide as they are tall", () => {
    expect(naturalCellRatio(picture(), ASPECT)).toBe(4);
  });

  it("fits a box across its width when the box is taller than the picture", () => {
    const rect = fitRect(picture(), { x: 0, y: 0, width: 40, height: 40 }, ASPECT);
    expect(rect).toEqual({ x: 0, y: 15, width: 40, height: 10 });
  });

  it("fits a box down its height when the box is wider than the picture", () => {
    const rect = fitRect(picture(), { x: 2, y: 2, width: 100, height: 10 }, ASPECT);
    expect(rect).toEqual({ x: 32, y: 2, width: 40, height: 10 });
  });

  it("starts at the default opacity, centred in the box it was fitted to", () => {
    const ref = createReference(SRC, 200, 100, { x: 0, y: 0, width: 40, height: 40 }, ASPECT);
    expect(ref.opacity).toBe(0.4);
    expect([ref.x, ref.y, ref.width, ref.height]).toEqual([0, 15, 40, 10]);
  });

  it("moves by whole or fractional cells", () => {
    const moved = translateReference(picture(), -1.5, 2);
    expect([moved.x, moved.y]).toEqual([-1.5, 2]);
  });

  it("keeps its opacity between the faintest allowed and fully opaque", () => {
    expect(clampOpacity(0)).toBe(MIN_REFERENCE_OPACITY);
    expect(clampOpacity(2)).toBe(1);
    expect(clampOpacity(Number.NaN)).toBe(DEFAULT_REFERENCE_OPACITY);
  });
});

describe("dragging the reference image", () => {
  const origin = { x: 10, y: 10, width: 20, height: 10 };

  it("moves the whole picture from inside it", () => {
    expect(dragReference(origin, "move", 3, -2, ROOMY)).toEqual({
      x: 13,
      y: 8,
      width: 20,
      height: 10,
    });
  });

  it("resizes freely from a corner, leaving the opposite corner where it was", () => {
    expect(dragReference(origin, "se", 10, 2, ROOMY)).toEqual({
      x: 10,
      y: 10,
      width: 30,
      height: 12,
    });
    expect(dragReference(origin, "nw", -10, 2, ROOMY)).toEqual({
      x: 0,
      y: 12,
      width: 30,
      height: 8,
    });
  });

  it("keeps the shape from a corner while Shift is held", () => {
    const rect = dragReference(origin, "se", 10, 2, { keepRatio: true, fromCentre: false });
    expect(rect).toEqual({ x: 10, y: 10, width: 30, height: 15 });
  });

  it("keeps the shape from an edge while Shift is held, growing the other axis about its middle", () => {
    expect(dragReference(origin, "e", 10, 7, { keepRatio: true, fromCentre: false })).toEqual({
      x: 10,
      y: 7.5,
      width: 30,
      height: 15,
    });
    expect(dragReference(origin, "n", 0, -5, { keepRatio: true, fromCentre: false })).toEqual({
      x: 0,
      y: 5,
      width: 40,
      height: 15,
    });
    expect(dragReference(origin, "w", 10, 0, { keepRatio: true, fromCentre: true })).toEqual({
      x: 20,
      y: 12.5,
      width: 0 + 0,
      height: 5,
    });
  });

  it("stretches one way from an edge", () => {
    expect(dragReference(origin, "e", 5, 7, ROOMY)).toEqual({
      x: 10,
      y: 10,
      width: 25,
      height: 10,
    });
    expect(dragReference(origin, "n", 5, -4, ROOMY)).toEqual({
      x: 10,
      y: 6,
      width: 20,
      height: 14,
    });
  });

  it("grows about its middle while Alt is held", () => {
    expect(dragReference(origin, "e", 5, 0, { keepRatio: false, fromCentre: true })).toEqual({
      x: 5,
      y: 10,
      width: 30,
      height: 10,
    });
  });

  it("stops at the smallest size rather than turning inside out", () => {
    const rect = dragReference(origin, "e", -50, 0, ROOMY);
    expect(rect.width).toBe(MIN_REFERENCE_SIDE);
    expect(rect.x).toBe(10);
  });
});

describe("reading a reference image from a file", () => {
  it("reads one back as it was written", () => {
    expect(readReference(picture({ x: 1.25, opacity: 0.6 }))).toEqual(
      picture({ x: 1.25, opacity: 0.6 }),
    );
  });

  it("reads nothing where there is nothing", () => {
    expect(readReference(null)).toBeNull();
    expect(readReference(undefined)).toBeNull();
  });

  it("drops a picture that is neither an image data URL nor a kept name", () => {
    expect(readReference(picture({ src: "https://example.com/a.png" }))).toBeNull();
    expect(readReference({ ...picture(), src: 4 })).toBeNull();
  });

  it("reads a picture kept by the desktop app, by its name", () => {
    const name = `sha256-${"0f".repeat(32)}.jpg`;
    expect(readReference(picture({ src: name }))?.src).toBe(name);
  });

  it("drops a name that is not the shape of a kept picture's", () => {
    for (const src of [
      "../secrets.png",
      `sha256-${"0f".repeat(32)}.png/../../x`,
      `sha256-${"0F".repeat(32)}.png`,
      `sha256-${"0f".repeat(31)}.png`,
      "/Users/someone/picture.png",
    ]) {
      expect(readReference(picture({ src }))).toBeNull();
    }
  });

  it("drops a picture with no usable size or place", () => {
    expect(readReference(picture({ naturalWidth: 0 }))).toBeNull();
    expect(readReference({ ...picture(), x: "left" })).toBeNull();
  });

  it("clamps a place and an opacity that are out of range", () => {
    const ref = readReference(picture({ width: -3, opacity: 9 }));
    expect(ref?.width).toBe(MIN_REFERENCE_SIDE);
    expect(ref?.opacity).toBe(1);
  });
});
