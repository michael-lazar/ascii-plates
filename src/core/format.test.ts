import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_INHERIT } from "@/core/colors";
import { deserializePlate, PlateFormatError, serializePlate } from "@/core/format";
import { EMPTY, getCell, setCell } from "@/core/grid";
import { createLayer, resetLayerIds } from "@/core/layer";
import { activeLayer, createPlate, type Plate } from "@/core/plate";
import { createSpline, SPLINE_REACH, splinePoint } from "@/core/spline";
import { getTheme } from "@/core/themes";
import { DEFAULT_FONT } from "@/render/metrics";

function roundTrip(plate: Plate): Plate {
  return deserializePlate(serializePlate(plate));
}

function richPlate(): Plate {
  const plate = createPlate(8, 4);
  plate.themeId = "vga";
  plate.ground = { fg: 7, bg: 0, visible: false };
  plate.border = { styleId: "double", inset: { x: 2, y: 1 } };
  plate.title = { text: "The Fall of Troy" };
  plate.caption = { text: "Plate I" };
  plate.font = { family: "IBM Plex Mono", size: 18, letterSpacing: 0.5, lineHeight: 1.4 };

  setCell(activeLayer(plate).grid, 1, 1, { char: "漢", fg: 5, bg: 6 });
  setCell(activeLayer(plate).grid, 4, 2, { char: "\u{1f30a}", fg: 2, bg: COLOR_INHERIT });

  const upper = createLayer(8, 4, "Figures");
  upper.visible = false;
  upper.locked = true;
  upper.mask = new Uint8Array(32);
  upper.mask[3] = 1;
  setCell(upper.grid, 0, 0, { char: "x", fg: 1, bg: 2 });
  plate.layers.push(upper);

  return plate;
}

beforeEach(() => {
  resetLayerIds();
});

describe("serializePlate", () => {
  it("writes versioned, formatted JSON ending in a newline", () => {
    const text = serializePlate(createPlate(4, 2));
    expect(text.endsWith("\n")).toBe(true);
    const doc = JSON.parse(text);
    expect(doc.format).toBe("ascii-plates");
    expect(doc.version).toBe(3);
    expect(doc.width).toBe(4);
  });

  it("run-length encodes an empty canvas compactly", () => {
    const doc = JSON.parse(serializePlate(createPlate(100, 100)));
    expect(doc.layers[0].cells.chars).toEqual([["", 10000]]);
  });
});

describe("round trip", () => {
  it("preserves canvas size and theme", () => {
    const out = roundTrip(richPlate());
    expect(out.width).toBe(8);
    expect(out.height).toBe(4);
    expect(out.themeId).toBe("vga");
  });

  it("preserves the ground, its eye included", () => {
    expect(roundTrip(richPlate()).ground).toEqual({ fg: 7, bg: 0, visible: false });
  });

  it("preserves the border spec", () => {
    expect(roundTrip(richPlate()).border).toEqual(richPlate().border);
  });

  it("preserves the font", () => {
    expect(roundTrip(richPlate()).font).toEqual(richPlate().font);
  });

  it("preserves the title and caption text", () => {
    const out = roundTrip(richPlate());
    expect(out.title).toEqual({ text: "The Fall of Troy" });
    expect(out.caption).toEqual({ text: "Plate I" });
  });

  it("preserves title and caption", () => {
    const out = roundTrip(richPlate());
    expect(out.title).toEqual(richPlate().title);
    expect(out.caption).toEqual(richPlate().caption);
  });

  it("preserves cells including wide graphemes and emoji", () => {
    const out = roundTrip(richPlate());
    const grid = out.layers[0]!.grid;
    expect(getCell(grid, 1, 1)).toEqual({ char: "漢", fg: 5, bg: 6 });
    // The continuation cell comes back with it.
    expect(getCell(grid, 2, 1).char).not.toBe(EMPTY);
    expect(getCell(grid, 4, 2).char).toBe("\u{1f30a}");
  });

  it("preserves layer flags, names and masks", () => {
    const out = roundTrip(richPlate());
    expect(out.layers).toHaveLength(2);
    expect(out.layers[1]!.name).toBe("Figures");
    expect(out.layers[1]!.visible).toBe(false);
    expect(out.layers[1]!.locked).toBe(true);
    expect(out.layers[1]!.mask![3]).toBe(1);
    expect(out.layers[1]!.mask![0]).toBe(0);
    expect(out.layers[0]!.mask).toBeNull();
  });

  it("restores the active layer by position", () => {
    const plate = richPlate();
    plate.activeLayerId = plate.layers[1]!.id;
    const out = roundTrip(plate);
    expect(out.activeLayerId).toBe(out.layers[1]!.id);
  });

  it("issues fresh layer ids so a loaded file cannot collide with new layers", () => {
    const out = roundTrip(richPlate());
    const fresh = createLayer(1, 1, "new");
    expect(out.layers.map((l) => l.id)).not.toContain(fresh.id);
    expect(new Set(out.layers.map((l) => l.id)).size).toBe(2);
  });

  it("survives a second round trip unchanged", () => {
    const once = serializePlate(richPlate());
    expect(serializePlate(deserializePlate(once))).toBe(once);
  });
});

describe("deserializePlate error handling", () => {
  it("rejects non-JSON", () => {
    expect(() => deserializePlate("not json")).toThrow(PlateFormatError);
  });

  it("rejects a JSON array", () => {
    expect(() => deserializePlate("[]")).toThrow(/object/);
  });

  it("rejects a foreign format", () => {
    expect(() => deserializePlate('{"format":"something-else"}')).toThrow(/Ascii Plates/);
  });

  it("rejects a newer format version", () => {
    expect(() => deserializePlate('{"format":"ascii-plates","version":99}')).toThrow(/version 99/);
  });
});

describe("deserializePlate tolerance", () => {
  it("fills in defaults for a minimal document", () => {
    const out = deserializePlate('{"format":"ascii-plates","version":1}');
    expect(out.width).toBe(50);
    expect(out.height).toBe(16);
    expect(out.layers).toHaveLength(1);
    expect(out.ground).toEqual({ ...getTheme("ink").ground, visible: true });
  });

  it("clamps an absurd canvas size", () => {
    const out = deserializePlate('{"format":"ascii-plates","version":1,"width":999999,"height":0}');
    expect(out.width).toBe(1000);
    expect(out.height).toBe(1);
  });

  it("replaces an out-of-range ground colour with the theme's", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":2,"ground":{"fg":42,"bg":-9}}',
    );
    expect(out.ground).toMatchObject(getTheme("ink").ground);
  });

  it("pads a short run list to the full canvas", () => {
    const out = deserializePlate(
      JSON.stringify({
        format: "ascii-plates",
        version: 1,
        width: 2,
        height: 2,
        layers: [{ cells: { chars: [["a", 1]] } }],
      }),
    );
    expect(getCell(out.layers[0]!.grid, 0, 0).char).toBe("a");
    expect(getCell(out.layers[0]!.grid, 1, 1).char).toBe(EMPTY);
  });

  it("truncates a run list that overruns the canvas", () => {
    const out = deserializePlate(
      JSON.stringify({
        format: "ascii-plates",
        version: 1,
        width: 2,
        height: 1,
        layers: [{ cells: { chars: [["a", 500]] } }],
      }),
    );
    expect(out.layers[0]!.grid.chars).toHaveLength(2);
  });

  it("clamps an out-of-range active layer index", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":1,"activeLayer":99,"layers":[{},{}]}',
    );
    expect(out.activeLayerId).toBe(out.layers[1]!.id);
  });

  it("supplies a layer when the file has none", () => {
    const out = deserializePlate('{"format":"ascii-plates","version":1,"layers":[]}');
    expect(out.layers).toHaveLength(1);
    expect(out.layers[0]!.name).toBe("Layer 1");
  });

  it("accepts an older format version", () => {
    expect(() => deserializePlate('{"format":"ascii-plates","version":0}')).not.toThrow();
  });
});

/**
 * Version 2 had no font in the file: the plate was shown in whatever the
 * preference said. A reader hands that preference in, and the plate opens
 * as it was being seen.
 */
describe("reading a file from before the font was saved", () => {
  const PREFERRED = { family: "Iosevka", size: 14, letterSpacing: 0, lineHeight: 1.3 };

  it("opens in the font the reader was given", () => {
    const out = deserializePlate('{"format":"ascii-plates","version":2}', { font: PREFERRED });
    expect(out.font).toEqual(PREFERRED);
  });

  it("falls back to the built-in font when the reader gives none", () => {
    const out = deserializePlate('{"format":"ascii-plates","version":2}');
    expect(out.font).toEqual(DEFAULT_FONT);
  });

  it("clamps a saved font to its limits", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":3,"font":{"family":"Menlo","size":9999,"letterSpacing":-99,"lineHeight":0}}',
    );
    expect(out.font).toEqual({ family: "Menlo", size: 96, letterSpacing: -4, lineHeight: 0.6 });
  });
});

/**
 * Version 1 had canvas defaults that could defer to the theme, a border
 * with a Show flag and colours, and lettering with alignments and colours.
 * All of it still opens, as the plate it was showing.
 */
describe("reading a version 1 file", () => {
  it("takes the canvas defaults as the ground", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":1,"themeId":"vga","defaultFg":3,"defaultBg":5}',
    );
    expect(out.ground).toEqual({ fg: 3, bg: 5, visible: true });
  });

  it("stands the theme's ground in for a default that deferred to the theme", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":1,"themeId":"vga","defaultFg":-1,"defaultBg":-1}',
    );
    expect(out.ground).toMatchObject(getTheme("vga").ground);
  });

  it("reads a border that was switched off as a border of none", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":1,"border":{"enabled":false,"styleId":"double"}}',
    );
    expect(out.border.styleId).toBe(BORDER_NONE_ID);
  });

  it("keeps the style of a border that was on, and drops its colours", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":1,"border":{"enabled":true,"styleId":"double","color":4,"background":1}}',
    );
    expect(out.border).toEqual({ styleId: "double", inset: { x: 4, y: 2 } });
  });

  it("keeps the lettering's text and drops its alignment and colours", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":1,"title":{"text":"T","align":"left","color":3,"background":-2}}',
    );
    expect(out.title).toEqual({ text: "T" });
  });
});

describe("border inset compatibility", () => {
  it("reads a file written with four-sided insets", () => {
    // The inset used to carry top/right/bottom/left. The border is centred
    // now, so each axis takes the smaller of the old pair -- the one that
    // still fits inside the canvas.
    const document = JSON.parse(serializePlate(createPlate(20, 10))) as Record<string, unknown>;
    (document.border as Record<string, unknown>).inset = {
      top: 3,
      right: 2,
      bottom: 1,
      left: 4,
    };

    const plate = deserializePlate(JSON.stringify(document));

    expect(plate.border.inset).toEqual({ x: 2, y: 1 });
  });

  it("round-trips the current two-axis inset", () => {
    const plate = createPlate(20, 10);
    plate.border.inset = { x: 3, y: 2 };

    expect(deserializePlate(serializePlate(plate)).border.inset).toEqual({ x: 3, y: 2 });
  });

  it("falls back to the default when the inset is missing", () => {
    const document = JSON.parse(serializePlate(createPlate())) as Record<string, unknown>;
    (document.border as Record<string, unknown>).inset = undefined;

    const plate = deserializePlate(JSON.stringify(document));

    expect(plate.border.inset).toEqual(createPlate().border.inset);
  });
});

describe("splines", () => {
  it("round-trips a guide, corner flags and all", () => {
    const plate = createPlate(20, 10);
    plate.splines = [
      createSpline([splinePoint(2, 3), splinePoint(9.25, 6.5, true), splinePoint(17, 2)], false, 1),
      createSpline([splinePoint(1, 1), splinePoint(5, 5)], true, 0),
    ];
    const back = deserializePlate(serializePlate(plate));

    expect(back.splines).toHaveLength(2);
    expect(back.splines[0]!.points).toEqual(plate.splines[0]!.points);
    expect(back.splines[1]!.closed).toBe(true);
    expect(back.splines[1]!.tension).toBe(0);
  });

  it("keeps a tension that is not a whole number", () => {
    const plate = createPlate(8, 4);
    plate.splines = [createSpline([splinePoint(1, 1), splinePoint(6, 3)], false, 0.5)];
    expect(deserializePlate(serializePlate(plate)).splines[0]!.tension).toBe(0.5);
  });

  it("opens a file written before there were any", () => {
    const plate = createPlate(8, 4);
    const doc = JSON.parse(serializePlate(plate));
    doc.splines = undefined;
    expect(deserializePlate(JSON.stringify(doc)).splines).toEqual([]);
  });

  it("drops a guide that is not a line, and keeps the rest", () => {
    const plate = createPlate(8, 4);
    const doc = JSON.parse(serializePlate(plate));
    doc.splines = [
      { points: [[1, 1, 0]] }, // one point is not a line
      { points: "nonsense" },
      {
        points: [
          [1, 1, 0],
          ["x", 2, 0],
          [5, 3, 1],
        ],
      }, // the bad point goes
    ];
    const back = deserializePlate(JSON.stringify(doc));
    expect(back.splines).toHaveLength(1);
    expect(back.splines[0]!.points.map((point) => point.x)).toEqual([1, 5]);
  });

  it("clamps a point from a file that puts one in the next county", () => {
    const plate = createPlate(8, 4);
    const doc = JSON.parse(serializePlate(plate));
    doc.splines = [
      {
        points: [
          [0, 0, 0],
          [1e9, -1e9, 0],
        ],
      },
    ];
    const point = deserializePlate(JSON.stringify(doc)).splines[0]!.points[1]!;
    expect(point).toEqual({ x: SPLINE_REACH, y: -SPLINE_REACH, corner: false });
  });
});
