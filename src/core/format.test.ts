import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT, directColor, directFromHex } from "@/core/colors";
import {
  deserializePlate,
  FORMAT_VERSION,
  PlateFormatError,
  serializePlate,
  serializePlateInSteps,
} from "@/core/format";
import {
  ATTR_BLINK,
  ATTR_BOLD,
  ATTR_ITALIC,
  ATTR_REVERSE,
  ATTR_STRIKE,
  ATTR_UNDERLINE,
  EMPTY,
  getCell,
  setCell,
} from "@/core/grid";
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
  plate.defaultColors = { fg: directFromHex("#aaaaaa")!, bg: directFromHex("#282a36")! };
  plate.backgroundVisible = false;
  plate.frame = { enabled: false, masked: true, border: "double", inset: { x: 2, y: 1 } };
  plate.title = { text: "The Fall of Troy" };
  plate.caption = { text: "Plate I" };
  plate.font = {
    family: "IBM Plex Mono",
    size: 18,
    letterSpacing: 0.5,
    lineHeight: 1.4,
    ambiguousWidth: 1,
    blocks: "font",
  };

  setCell(activeLayer(plate).grid, 1, 1, { char: "漢", fg: 5, bg: 6 });
  setCell(activeLayer(plate).grid, 4, 2, { char: "\u{1f30a}", fg: 2, bg: COLOR_INHERIT });

  const upper = createLayer(8, 4, "Figures");
  upper.visible = false;
  upper.locked = true;
  upper.mask = new Uint8Array(32);
  upper.mask[3] = 1;
  setCell(upper.grid, 0, 0, { char: "x", fg: 1, bg: 2, attrs: ATTR_ITALIC | ATTR_STRIKE });
  plate.layers.push(upper);

  return plate;
}

beforeEach(() => {
  resetLayerIds();
});

describe("serializePlate", () => {
  it("writes versioned JSON on one line, ending in a newline", () => {
    const text = serializePlate(createPlate(4, 2));
    expect(text.endsWith("\n")).toBe(true);
    // Indented, a large plate's file was seven times the size, and past
    // the longest string the engine can build.
    expect(text.trimEnd()).not.toContain("\n");
    const doc = JSON.parse(text);
    expect(doc.format).toBe("ascii-plates");
    expect(doc.version).toBe(11);
    expect(doc.width).toBe(4);
  });

  it("writes a large plate in steps, to the same text as in one go", () => {
    const plate = createPlate(300, 200);
    for (let i = 0; i < 300 * 200; i += 7) activeLayer(plate).grid.chars[i] = "#";
    const steps = serializePlateInSteps(plate);
    let paused = 0;
    let step = steps.next();
    while (!step.done) {
      paused++;
      step = steps.next();
    }
    expect(paused).toBeGreaterThan(4);
    expect(step.value).toBe(serializePlate(plate));
  });

  it("run-length encodes an empty canvas compactly", () => {
    const doc = JSON.parse(serializePlate(createPlate(100, 100)));
    expect(doc.layers[0].cells.chars).toEqual([["", 10000]]);
  });
});

describe("colours", () => {
  it("round trips fixed and direct colours in cells", () => {
    const plate = createPlate(4, 1);
    const cell = { char: "x", fg: directColor(240, 120, 60), bg: 208 };
    setCell(activeLayer(plate).grid, 2, 0, cell);
    expect(getCell(activeLayer(roundTrip(plate)).grid, 2, 0)).toEqual(cell);
  });

  it("writes a direct colour as the hex it is", () => {
    const plate = createPlate(2, 1);
    setCell(activeLayer(plate).grid, 0, 0, { char: "x", fg: directColor(240, 120, 60), bg: 1 });
    const doc = JSON.parse(serializePlate(plate));
    expect(doc.layers[0].cells.fg[0]).toEqual(["#f0783c", 1]);
    expect(doc.layers[0].cells.bg[0]).toEqual([1, 1]);
  });

  it("carries the plate's own palette, edited or not", () => {
    const plate = createPlate(2, 1);
    plate.palette = plate.palette.map((color, slot) => (slot === 4 ? "#123456" : color));
    const out = roundTrip(plate);
    expect(out.palette).toEqual(plate.palette);
    expect(out.themeId).toBe(plate.themeId);
  });

  it("gives a file from before palettes the colours of the theme it names", () => {
    const doc = JSON.parse(serializePlate(createPlate(2, 1)));
    doc.version = 5;
    doc.themeId = "vga";
    delete doc.palette;
    expect(deserializePlate(JSON.stringify(doc)).palette).toEqual(getTheme("vga").palette);
  });

  it("falls back to the theme for a palette that is not sixteen colours", () => {
    const doc = JSON.parse(serializePlate(createPlate(2, 1)));
    doc.palette = ["#000000", "red"];
    expect(deserializePlate(JSON.stringify(doc)).palette).toEqual(getTheme("ink").palette);
  });

  it("keeps the name of a theme this machine does not have", () => {
    const plate = createPlate(2, 1);
    plate.themeId = "user:Dusk";
    expect(roundTrip(plate).themeId).toBe("user:Dusk");
  });

  it("round trips the swatches, dropping anything that is not one", () => {
    const plate = createPlate(2, 1);
    plate.swatches = [directColor(1, 2, 3), 208];
    expect(roundTrip(plate).swatches).toEqual([directColor(1, 2, 3), 208]);

    const doc = JSON.parse(serializePlate(plate));
    doc.swatches = ["#010203", 4, "nope", 208, 208];
    expect(deserializePlate(JSON.stringify(doc)).swatches).toEqual([directColor(1, 2, 3), 208]);
  });

  it("reads the swatches of a file from when they were recent colours", () => {
    const doc = JSON.parse(serializePlate(createPlate(2, 1)));
    delete doc.swatches;
    doc.recentColors = [208, "#010203"];
    expect(deserializePlate(JSON.stringify(doc)).swatches).toEqual([208, directColor(1, 2, 3)]);
  });

  it("reads a colour it does not know as transparent", () => {
    const doc = JSON.parse(serializePlate(createPlate(2, 1)));
    doc.layers[0].cells.fg = [
      [99999999, 1],
      ["#zzz", 1],
    ];
    const grid = activeLayer(deserializePlate(JSON.stringify(doc))).grid;
    expect(Array.from(grid.fg)).toEqual([COLOR_INHERIT, COLOR_INHERIT]);
  });
});

describe("round trip", () => {
  it("preserves canvas size and theme", () => {
    const out = roundTrip(richPlate());
    expect(out.width).toBe(8);
    expect(out.height).toBe(4);
    expect(out.themeId).toBe("vga");
  });

  it("preserves the default colours and the Background's eye", () => {
    const plate = roundTrip(richPlate());
    expect(plate.defaultColors).toEqual({
      fg: directFromHex("#aaaaaa"),
      bg: directFromHex("#282a36"),
    });
    expect(plate.backgroundVisible).toBe(false);
  });

  it("preserves default colours outside the palette, a direct one as hex", () => {
    const plate = richPlate();
    plate.defaultColors = { fg: 208, bg: directColor(0x27, 0x28, 0x22) };
    const doc = JSON.parse(serializePlate(plate));
    expect(doc.defaultColors).toEqual({ fg: 208, bg: "#272822" });
    expect(deserializePlate(serializePlate(plate)).defaultColors).toEqual(plate.defaultColors);
  });

  it("preserves the frame", () => {
    expect(roundTrip(richPlate()).frame).toEqual(richPlate().frame);
  });

  it("reads the frame from a file written before it had the name", () => {
    const plate = deserializePlate(
      JSON.stringify({
        format: "ascii-plates",
        version: 8,
        border: { styleId: "double", inset: { x: 3, y: 1 } },
      }),
    );

    expect(plate.frame).toEqual({
      enabled: true,
      masked: false,
      border: "double",
      inset: { x: 3, y: 1 },
    });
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

  it("preserves styles", () => {
    const out = roundTrip(richPlate());
    expect(getCell(out.layers[1]!.grid, 0, 0).attrs).toBe(ATTR_ITALIC | ATTR_STRIKE);
    expect(getCell(out.layers[0]!.grid, 1, 1).attrs).toBeUndefined();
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

  it("reads a default colour saved as a slot as the colour the slot held", () => {
    const doc = JSON.parse(serializePlate(richPlate())) as Record<string, unknown>;
    doc.defaultColors = { fg: 7, bg: 0 };
    const plate = deserializePlate(JSON.stringify(doc));
    expect(plate.defaultColors).toEqual({
      fg: directFromHex(plate.palette[7]!),
      bg: directFromHex(plate.palette[0]!),
    });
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
    expect(() => deserializePlate('{"format":"something-else"}')).toThrow(
      /Not an Ascii Plates file/,
    );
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
    expect(out.defaultColors).toEqual(getTheme("ink").defaultColors);
    expect(out.backgroundVisible).toBe(true);
  });

  it("clamps an absurd canvas size", () => {
    const out = deserializePlate('{"format":"ascii-plates","version":1,"width":999999,"height":0}');
    expect(out.width).toBe(1000);
    expect(out.height).toBe(1);
  });

  it("cuts a canvas of more than a million cells down to its rows", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":1,"width":1000,"height":5000}',
    );
    expect(out).toMatchObject({ width: 1000, height: 1000 });
    expect(out.layers[0]!.grid.height).toBe(1000);
  });

  it("replaces a default colour that is not a colour with the theme's", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":2,"defaultColors":{"fg":-1,"bg":-9}}',
    );
    expect(out.defaultColors).toMatchObject(getTheme("ink").defaultColors);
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

  it("reads a file from before styles as all plain", () => {
    const out = deserializePlate(
      JSON.stringify({
        format: "ascii-plates",
        version: 3,
        width: 2,
        height: 1,
        layers: [{ cells: { chars: [["a", 2]] } }],
      }),
    );
    expect(Array.from(out.layers[0]!.grid.attrs)).toEqual([0, 0]);
  });

  it("drops style bits that are not a style, or sit on an empty cell", () => {
    const out = deserializePlate(
      JSON.stringify({
        format: "ascii-plates",
        version: 4,
        width: 3,
        height: 1,
        layers: [
          {
            cells: {
              chars: [
                ["a", 2],
                ["", 1],
              ],
              attrs: [[0xc2, 3]],
            },
          },
        ],
      }),
    );
    expect(Array.from(out.layers[0]!.grid.attrs)).toEqual([ATTR_ITALIC, ATTR_ITALIC, 0]);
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

describe("a saved font", () => {
  it("keeps who draws the blocks and shades, and has the app draw them when it does not say", () => {
    const read = (font: string) =>
      deserializePlate(`{"format":"ascii-plates","version":10,"font":${font}}`).font.blocks;
    expect(read('{"blocks":"font"}')).toBe("font");
    expect(read('{"blocks":"app"}')).toBe("app");
    expect(read("{}")).toBe("app");
  });

  it("is clamped to its limits", () => {
    const out = deserializePlate(
      '{"format":"ascii-plates","version":3,"font":{"family":"Menlo","size":9999,"letterSpacing":-99,"lineHeight":0}}',
    );
    expect(out.font).toEqual({
      family: "Menlo",
      size: 96,
      letterSpacing: -4,
      lineHeight: 0.6,
      ambiguousWidth: 1,
      blocks: "app",
    });
  });

  it("keeps its ambiguous width, and reads a file from before it as narrow", () => {
    const wide = { ...createPlate(4, 2) };
    wide.font = { ...wide.font, ambiguousWidth: 2 };
    expect(deserializePlate(serializePlate(wide)).font.ambiguousWidth).toBe(2);
    expect(
      deserializePlate('{"format":"ascii-plates","version":6,"font":{"family":"Menlo"}}').font
        .ambiguousWidth,
    ).toBe(1);
  });

  it("takes the built-in font where the file has none", () => {
    expect(deserializePlate('{"format":"ascii-plates","version":3}').font).toEqual(DEFAULT_FONT);
  });
});

describe("margin", () => {
  it("round-trips the current two-axis inset", () => {
    const plate = createPlate(20, 10);
    plate.frame.inset = { x: 3, y: 2 };

    expect(deserializePlate(serializePlate(plate)).frame.inset).toEqual({ x: 3, y: 2 });
  });

  it("falls back to the default when the inset is missing", () => {
    const document = JSON.parse(serializePlate(createPlate())) as Record<string, unknown>;
    (document.frame as Record<string, unknown>).inset = undefined;

    const plate = deserializePlate(JSON.stringify(document));

    expect(plate.frame.inset).toEqual(createPlate().frame.inset);
  });

  it("keeps a margin too wide for the plate within it, as a resize does", () => {
    const plate = createPlate(20, 10);
    plate.frame.inset = { x: 50, y: 50 };

    expect(deserializePlate(serializePlate(plate)).frame.inset).toEqual({ x: 9, y: 4 });
  });
});

describe("splines", () => {
  it("round-trips a guide", () => {
    const plate = createPlate(20, 10);
    plate.splines = [
      createSpline([splinePoint(2, 3), splinePoint(9.25, 6.5), splinePoint(17, 2)]),
      createSpline([splinePoint(1, 1), splinePoint(5, 5)]),
    ];
    const back = deserializePlate(serializePlate(plate));

    expect(back.splines).toHaveLength(2);
    expect(back.splines[0]!.points).toEqual(plate.splines[0]!.points);
    expect(back.splines[1]!.points).toEqual(plate.splines[1]!.points);
  });

  it("writes points as pairs", () => {
    const plate = createPlate(8, 4);
    plate.splines = [createSpline([splinePoint(1, 1), splinePoint(6, 3)])];
    const doc = JSON.parse(serializePlate(plate));
    expect(doc.splines[0]).toEqual({
      points: [
        [1, 1],
        [6, 3],
      ],
    });
  });

  it("opens a guide saved when guides could curve, straight", () => {
    const plate = createPlate(8, 4);
    const doc = JSON.parse(serializePlate(plate));
    doc.splines = [
      {
        points: [
          [1, 1, 0],
          [4, 3, 1],
          [6, 1, 0],
        ],
        closed: false,
        tension: 1,
      },
    ];
    const back = deserializePlate(JSON.stringify(doc));
    expect(back.splines[0]!.points).toEqual([
      { x: 1, y: 1 },
      { x: 4, y: 3 },
      { x: 6, y: 1 },
    ]);
    expect(back.splines[0]).not.toHaveProperty("tension");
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
          [0, 0],
          [1e9, -1e9],
        ],
      },
    ];
    const point = deserializePlate(JSON.stringify(doc)).splines[0]!.points[1]!;
    expect(point).toEqual({ x: SPLINE_REACH, y: -SPLINE_REACH });
  });
});

describe("the reference image", () => {
  const ref = {
    src: "data:image/png;base64,AAAA",
    naturalWidth: 640,
    naturalHeight: 480,
    x: 1.5,
    y: -2,
    width: 30.25,
    height: 11,
    opacity: 0.4,
  };

  it("is saved with the plate, whole", () => {
    const plate = createPlate(8, 4);
    plate.reference = { ...ref };
    expect(roundTrip(plate).reference).toEqual(ref);
  });

  it("is saved by name when the desktop app keeps it", () => {
    const plate = createPlate(8, 4);
    const kept = { ...ref, src: `sha256-${"ab".repeat(32)}.png` };
    plate.reference = kept;
    expect(JSON.parse(serializePlate(plate)).reference.src).toBe(kept.src);
    expect(roundTrip(plate).reference).toEqual(kept);
  });

  it("is absent from a plate that has none, and from an older file", () => {
    expect(roundTrip(createPlate(8, 4)).reference).toBeNull();
    expect(deserializePlate('{"format":"ascii-plates","version":4}').reference).toBeNull();
  });

  it("is dropped rather than failing the plate when it is malformed", () => {
    const doc = JSON.parse(serializePlate(createPlate(8, 4)));
    doc.reference = { ...ref, src: "not a picture" };
    const plate = deserializePlate(JSON.stringify(doc));
    expect(plate.reference).toBeNull();
    expect(plate.width).toBe(8);
  });
});

describe("files from earlier versions", () => {
  const dir = new URL("./fixtures/", import.meta.url);
  const versions = readdirSync(dir)
    .map((name) => /^v(\d+)\.plate$/.exec(name)?.[1])
    .filter((v): v is string => v !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
  const read = (version: number) => readFileSync(new URL(`v${version}.plate`, dir), "utf8");

  it("has a fixture for the version the app writes", () => {
    expect(versions).toContain(FORMAT_VERSION);
  });

  it("writes the newest fixture as it was written", () => {
    expect(serializePlate(deserializePlate(read(FORMAT_VERSION)))).toBe(read(FORMAT_VERSION));
  });

  it.each(versions)("opens version %i whole", (version) => {
    const plate = deserializePlate(read(version));
    expect(plate.width).toBe(12);
    expect(plate.height).toBe(6);
    expect(plate.palette[1]).toBe("#c04040");
    expect(plate.swatches).toEqual([208, directFromHex("#f0783c")]);
    expect(plate.defaultColors).toEqual({
      fg: directFromHex("#aaaaaa"),
      bg: directFromHex("#101820"),
    });
    expect(plate.backgroundVisible).toBe(false);
    expect(plate.frame).toEqual({
      enabled: true,
      masked: true,
      border: "double",
      inset: { x: 2, y: 1 },
    });
    expect(plate.title.text).toBe("Fixture");
    expect(plate.caption.text).toBe("Plate I");
    expect(plate.font).toEqual({
      family: "IBM Plex Mono",
      size: 18,
      letterSpacing: 0.5,
      lineHeight: 1.25,
      ambiguousWidth: 2,
      blocks: "font",
    });

    const [ground, figures] = plate.layers;
    expect(plate.layers.map((l) => l.name)).toEqual(["Ground", "Figures"]);
    expect(plate.activeLayerId).toBe(figures!.id);
    expect(getCell(ground!.grid, 1, 1)).toMatchObject({ char: "H", fg: 1, attrs: ATTR_BOLD });
    expect(getCell(ground!.grid, 1, 2)).toMatchObject({
      char: "漢",
      fg: 208,
      bg: directFromHex("#202a36"),
      attrs: ATTR_UNDERLINE,
    });
    expect(getCell(ground!.grid, 4, 2)).toMatchObject({
      char: "\u{1f30a}",
      fg: COLOR_DEFAULT,
      bg: 4,
    });
    expect(getCell(ground!.grid, 7, 3)).toMatchObject({
      char: "█",
      fg: directFromHex("#f0783c"),
      attrs: ATTR_BLINK | ATTR_REVERSE,
    });
    expect(figures).toMatchObject({ visible: false, locked: true, maskEnabled: false });
    expect([...figures!.mask!].filter(Boolean)).toHaveLength(12);
    expect(getCell(figures!.grid, 0, 0)).toMatchObject({ char: "x", fg: 2, bg: 3 });

    expect(plate.splines.map((s) => s.points)).toEqual([
      [
        { x: 0.5, y: 0.5 },
        { x: 11.25, y: 5.75 },
      ],
    ]);
    expect(plate.reference).toMatchObject({ x: 1, y: 0.5, width: 10, height: 5, opacity: 0.4 });
    expect(plate.rulerMarks).toEqual(
      version < 11
        ? []
        : [
            { kind: "mark", axis: "x", at: 6 },
            { kind: "span", axis: "y", start: 1, end: 5 },
          ],
    );
  });
});
