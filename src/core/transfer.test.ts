import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, directColor } from "@/core/colors";
import {
  createGrid,
  EMPTY,
  getCell,
  STYLE_BLINK,
  STYLE_BOLD,
  STYLE_ITALIC,
  STYLE_REVERSE,
  STYLE_STRIKE,
  STYLE_UNDERLINE,
  setCell,
  WIDE_CONT,
} from "@/core/grid";
import { resetLayerIds } from "@/core/layer";
import { activeLayer, createPlate } from "@/core/plate";
import { getTheme } from "@/core/themes";
import {
  ansiToGrid,
  gridToAnsi,
  gridToText,
  looksLikeText,
  plateToAnsi,
  plateToText,
  textToGrid,
} from "@/core/transfer";

const ESC = "\u001b";

beforeEach(() => {
  resetLayerIds();
});

describe("gridToText", () => {
  it("renders empty cells as spaces and trims trailing blanks", () => {
    const grid = createGrid(5, 2);
    setCell(grid, 1, 0, { char: "a", fg: 1, bg: 2 });
    expect(gridToText(grid)).toBe(" a\n");
  });

  it("keeps trailing blanks when asked", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    expect(gridToText(grid, { trimTrailing: false })).toBe("a  ");
  });

  it("writes a wide grapheme once, not padded to two characters", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, { char: "漢", fg: 1, bg: 2 });
    setCell(grid, 2, 0, { char: "x", fg: 1, bg: 2 });
    expect(gridToText(grid)).toBe("漢x");
  });

  it("includes the border and caption from a composited plate", () => {
    const plate = createPlate(8, 5);
    plate.frame.inset = { x: 1, y: 1 };
    plate.caption.text = "I";
    expect(plateToText(plate)).toBe("\n ┌────┐\n │    │\n └────┘\n   I");
  });
});

describe("textToGrid", () => {
  it("parses lines into a grid of the widest row", () => {
    const grid = textToGrid("ab\ncdef");
    expect(grid.width).toBe(4);
    expect(grid.height).toBe(2);
    expect(getCell(grid, 0, 0).char).toBe("a");
    expect(getCell(grid, 3, 1).char).toBe("f");
  });

  it("measures width in columns, not characters", () => {
    expect(textToGrid("漢字").width).toBe(4);
  });

  it("places a wide grapheme with its continuation cell", () => {
    const grid = textToGrid("a漢b");
    expect(getCell(grid, 1, 0).char).toBe("漢");
    expect(getCell(grid, 2, 0).char).toBe(WIDE_CONT);
    expect(getCell(grid, 3, 0).char).toBe("b");
  });

  it("leaves spaces transparent so pasted text does not punch holes", () => {
    const grid = textToGrid("a b");
    expect(getCell(grid, 1, 0)).toEqual({ char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT });
  });

  it("applies the requested colors to painted cells", () => {
    const grid = textToGrid("a", 3, 4);
    expect(getCell(grid, 0, 0)).toEqual({ char: "a", fg: 3, bg: 4 });
  });

  it("accepts CRLF and bare CR line endings", () => {
    expect(textToGrid("a\r\nb").height).toBe(2);
    expect(textToGrid("a\rb").height).toBe(2);
  });

  it("never produces a zero-sized grid", () => {
    const grid = textToGrid("");
    expect(grid.width).toBe(1);
    expect(grid.height).toBe(1);
  });

  it("round trips through text export", () => {
    const source = "┌──┐\n│漢│\n└──┘";
    expect(gridToText(textToGrid(source))).toBe(source);
  });
});

describe("gridToAnsi", () => {
  it("emits no escapes for a grid with no color", () => {
    const grid = createGrid(3, 1);
    expect(gridToAnsi(grid)).toBe("   ");
  });

  it("maps the low eight palette slots to 30-37 and 40-47", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    expect(gridToAnsi(grid)).toBe(`${ESC}[31;42ma${ESC}[0m`);
  });

  it("maps the bright palette slots to 90-97 and 100-107", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 9, bg: 15 });
    expect(gridToAnsi(grid)).toBe(`${ESC}[91;107ma${ESC}[0m`);
  });

  it("emits nothing for cells that use the terminal default", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(gridToAnsi(grid)).toBe("a");
  });

  it("returns to the terminal default mid-line", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(grid, 1, 0, { char: "b", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(gridToAnsi(grid)).toBe(`${ESC}[31;42ma${ESC}[39;49mb${ESC}[0m`);
  });

  it("emits a color change only when the color changes", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 0 });
    setCell(grid, 1, 0, { char: "b", fg: 1, bg: 0 });
    setCell(grid, 2, 0, { char: "c", fg: 2, bg: 0 });
    expect(gridToAnsi(grid)).toBe(`${ESC}[31;40mab${ESC}[32;40mc${ESC}[0m`);
  });

  it("resets at the end of every colored line", () => {
    const grid = createGrid(1, 2);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(grid, 0, 1, { char: "b", fg: 1, bg: 2 });
    expect(gridToAnsi(grid).split("\n")).toEqual([
      `${ESC}[31;42ma${ESC}[0m`,
      `${ESC}[31;42mb${ESC}[0m`,
    ]);
  });

  it("writes a wide grapheme once", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "漢", fg: 1, bg: 2 });
    expect(gridToAnsi(grid)).toBe(`${ESC}[31;42m漢${ESC}[0m`);
  });

  it("writes each style as its attribute, and turns off only what goes off", () => {
    const grid = createGrid(4, 1);
    const ink = { fg: COLOR_DEFAULT, bg: COLOR_DEFAULT };
    setCell(grid, 0, 0, { char: "a", ...ink, style: STYLE_BOLD | STYLE_UNDERLINE });
    setCell(grid, 1, 0, { char: "b", ...ink, style: STYLE_UNDERLINE | STYLE_ITALIC });
    setCell(grid, 2, 0, { char: "c", ...ink, style: STYLE_UNDERLINE | STYLE_ITALIC });
    setCell(grid, 3, 0, { char: "d", ...ink, style: STYLE_STRIKE });
    expect(gridToAnsi(grid)).toBe(
      `${ESC}[1;4;39;49ma${ESC}[22;3;39;49mbc${ESC}[23;24;9;39;49md${ESC}[0m`,
    );
  });

  it("carries an underline across a typed space", () => {
    const grid = createGrid(3, 1);
    for (const [x, char] of [
      [0, "a"],
      [1, " "],
      [2, "b"],
    ] as const) {
      setCell(grid, x, 0, { char, fg: COLOR_DEFAULT, bg: COLOR_DEFAULT, style: STYLE_UNDERLINE });
    }
    expect(gridToAnsi(grid)).toBe(`${ESC}[4;39;49ma b${ESC}[0m`);
  });

  it("exports an unstyled plate exactly as before there were styles", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(grid, 1, 0, { char: "b", fg: 1, bg: 2 });
    expect(gridToAnsi(grid)).toBe(`${ESC}[31;42mab${ESC}[0m`);
  });

  it("writes a fixed colour as its index and a direct colour as its RGB", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 208, bg: 17 });
    setCell(grid, 1, 0, { char: "b", fg: directColor(30, 40, 50), bg: directColor(255, 0, 9) });
    expect(gridToAnsi(grid)).toBe(
      `${ESC}[38;5;208;48;5;17ma${ESC}[38;2;30;40;50;48;2;255;0;9mb${ESC}[0m`,
    );
  });

  it("writes every colour as 24-bit when asked, Default included", () => {
    const theme = getTheme("vga");
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: COLOR_DEFAULT });
    setCell(grid, 1, 0, { char: "b", fg: COLOR_DEFAULT, bg: 208 });
    setCell(grid, 2, 0, { char: "c", fg: COLOR_DEFAULT, bg: 208 });
    // VGA red is #aa0000; its default colours are slot 7 (#aaaaaa) on slot 0.
    expect(gridToAnsi(grid, { truecolor: { theme, defaultColors: theme.defaultColors } })).toBe(
      `${ESC}[38;2;170;0;0;48;2;0;0;0ma${ESC}[38;2;170;170;170;48;2;255;135;0mbc${ESC}[0m`,
    );
  });

  it("spells out the paper of an unpainted line when baking colours", () => {
    const theme = getTheme("vga");
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(gridToAnsi(grid, { truecolor: { theme, defaultColors: theme.defaultColors } })).toBe(
      `${ESC}[38;2;170;170;170;48;2;0;0;0ma${ESC}[0m`,
    );
  });
});

describe("plate export", () => {
  it("exports the flattened art, not just the active layer", () => {
    const plate = createPlate(4, 1);
    plate.frame.border = BORDER_NONE_ID;
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    expect(plateToText(plate)).toBe("a");
  });

  it("bakes the plate's own palette, not the theme it started as", () => {
    const plate = createPlate(1, 1);
    plate.frame.border = BORDER_NONE_ID;
    plate.palette = plate.palette.map((color, slot) => (slot === 1 ? "#102030" : color));
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: 1, bg: 1 });
    expect(plateToAnsi(plate, { truecolor: true })).toBe(
      `${ESC}[38;2;16;32;48;48;2;16;32;48ma${ESC}[0m`,
    );
    expect(plateToAnsi(plate)).toBe(`${ESC}[31;41ma${ESC}[0m`);
  });
});

describe("ansiToGrid", () => {
  const E = "\u001b";

  it("reads plain text with no escapes", () => {
    expect(gridToText(ansiToGrid("ab\ncd"))).toBe("ab\ncd");
  });

  it("applies foreground and background colors", () => {
    expect(getCell(ansiToGrid(`${E}[31;42mX`), 0, 0)).toEqual({ char: "X", fg: 1, bg: 2 });
  });

  it("reads bold as weight, and leaves the colour as it is", () => {
    expect(getCell(ansiToGrid(`${E}[1;31mX`), 0, 0)).toEqual({
      char: "X",
      fg: 1,
      bg: COLOR_DEFAULT,
      style: STYLE_BOLD,
    });
  });

  it("reads a bright colour from its own code", () => {
    expect(getCell(ansiToGrid(`${E}[91;104mX`), 0, 0)).toEqual({ char: "X", fg: 9, bg: 12 });
  });

  it("reads italic, underline and strikethrough, and turns each off alone", () => {
    const grid = ansiToGrid(`${E}[3;4;9mA${E}[23mB${E}[24;29mC`);
    expect(getCell(grid, 0, 0).style).toBe(STYLE_ITALIC | STYLE_UNDERLINE | STYLE_STRIKE);
    expect(getCell(grid, 1, 0).style).toBe(STYLE_UNDERLINE | STYLE_STRIKE);
    expect(getCell(grid, 2, 0).style).toBeUndefined();
  });

  it("drops every style on a reset, bare or spelled out", () => {
    const grid = ansiToGrid(`${E}[1;31mA${E}[mB${E}[4mC${E}[0mD`);
    expect(getCell(grid, 1, 0)).toEqual({ char: "B", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(getCell(grid, 3, 0).style).toBeUndefined();
  });

  it("reads a 256-colour index: a slot below sixteen, a fixed colour above", () => {
    const grid = ansiToGrid(`${E}[38;5;1;48;5;208mX${E}[38;5;255mY`);
    expect(getCell(grid, 0, 0)).toEqual({ char: "X", fg: 1, bg: 208 });
    expect(getCell(grid, 1, 0).fg).toBe(255);
  });

  it("reads a 24-bit colour whole, not as the codes its channels spell", () => {
    // Read one number at a time, 30 and 40 here are black on black.
    const cell = getCell(ansiToGrid(`${E}[38;2;30;40;50mX`), 0, 0);
    expect(cell).toEqual({ char: "X", fg: directColor(30, 40, 50), bg: COLOR_DEFAULT });
  });

  it("carries on with the codes that follow an extended colour", () => {
    const cell = getCell(ansiToGrid(`${E}[38;2;1;2;3;44;1mX`), 0, 0);
    expect(cell).toEqual({ char: "X", fg: directColor(1, 2, 3), bg: 4, style: STYLE_BOLD });
  });

  it("reads the colon forms, with or without the colour-space slot", () => {
    const grid = ansiToGrid(`${E}[38:2::30:40:50mA${E}[48:2:1:2:3mB${E}[38:5:208mC`);
    expect(getCell(grid, 0, 0).fg).toBe(directColor(30, 40, 50));
    expect(getCell(grid, 1, 0).bg).toBe(directColor(1, 2, 3));
    expect(getCell(grid, 2, 0).fg).toBe(208);
  });

  it("ignores an extended colour it cannot read, without drawing it", () => {
    const grid = ansiToGrid(`${E}[38;5;999mA${E}[38mB`);
    expect(gridToText(grid)).toBe("AB");
    expect(getCell(grid, 0, 0).fg).toBe(COLOR_DEFAULT);
  });

  it("resets on SGR 0", () => {
    const grid = ansiToGrid(`${E}[31mA${E}[0mB`);
    expect(getCell(grid, 0, 0).fg).toBe(1);
    expect(getCell(grid, 1, 0).fg).toBe(COLOR_DEFAULT);
  });

  it("keeps reverse video as a style, with the colours as they were set", () => {
    expect(getCell(ansiToGrid(`${E}[31;42;7mX`), 0, 0)).toEqual({
      char: "X",
      fg: 1,
      bg: 2,
      style: STYLE_REVERSE,
    });
    expect(getCell(ansiToGrid(`${E}[7;27mX`), 0, 0).style).toBeUndefined();
  });

  it("keeps a reversed space as a space, since it is filled with its foreground", () => {
    expect(getCell(ansiToGrid(`${E}[7m `), 0, 0)).toEqual({
      char: " ",
      fg: COLOR_DEFAULT,
      bg: COLOR_DEFAULT,
      style: STYLE_REVERSE,
    });
  });

  it("reads 5 as blink and 25 as its end, and ignores rapid blink", () => {
    const grid = ansiToGrid(`${E}[5mA${E}[25mB${E}[6mC`);
    expect(getCell(grid, 0, 0).style).toBe(STYLE_BLINK);
    expect(getCell(grid, 1, 0).style).toBeUndefined();
    expect(getCell(grid, 2, 0).style).toBeUndefined();
  });

  it("keeps a background-filled space as a painted cell", () => {
    const cell = getCell(ansiToGrid(`${E}[41m `), 0, 0);
    expect(cell.bg).toBe(1);
    expect(cell.char).toBe(EMPTY);
  });

  it("leaves an uncolored space transparent", () => {
    expect(getCell(ansiToGrid("a b"), 1, 0)).toEqual({
      char: EMPTY,
      fg: COLOR_INHERIT,
      bg: COLOR_INHERIT,
    });
  });

  it("moves the cursor forward", () => {
    expect(gridToText(ansiToGrid(`A${E}[3CB`))).toBe("A   B");
  });

  it("positions the cursor absolutely", () => {
    expect(getCell(ansiToGrid(`${E}[3;2HX`), 1, 2).char).toBe("X");
  });

  it("ignores sequences it does not handle rather than drawing them", () => {
    expect(gridToText(ansiToGrid(`A${E}[2KB`))).toBe("AB");
  });

  it("stops at the DOS end-of-file marker, dropping SAUCE metadata", () => {
    expect(gridToText(ansiToGrid("art\u001aSAUCE00trailing junk"))).toBe("art");
  });

  it("handles CRLF line endings", () => {
    expect(gridToText(ansiToGrid("a\r\nb"))).toBe("a\nb");
  });

  it("sizes the grid to the widest row reached", () => {
    const grid = ansiToGrid("ab\nabcd");
    expect(grid.width).toBe(4);
    expect(grid.height).toBe(2);
  });

  it("measures wide characters as two columns", () => {
    expect(ansiToGrid("漢字").width).toBe(4);
  });

  it("never returns a zero-sized grid", () => {
    expect(ansiToGrid("").width).toBe(1);
  });

  it("round trips colored art through the ANSI exporter", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(grid, 1, 0, { char: "b", fg: 9, bg: 0 });
    const back = ansiToGrid(gridToAnsi(grid));
    expect(getCell(back, 0, 0)).toEqual({ char: "a", fg: 1, bg: 2 });
    expect(getCell(back, 1, 0)).toEqual({ char: "b", fg: 9, bg: 0 });
  });

  it("round trips extended colours and every style", () => {
    const grid = createGrid(4, 1);
    const cells = [
      { char: "a", fg: 208, bg: directColor(1, 2, 3), style: STYLE_BOLD | STYLE_ITALIC },
      { char: "b", fg: directColor(250, 214, 110), bg: 17, style: STYLE_UNDERLINE },
      { char: "c", fg: 3, bg: COLOR_DEFAULT, style: STYLE_STRIKE | STYLE_BOLD },
      { char: "d", fg: 4, bg: 5, style: STYLE_BLINK | STYLE_REVERSE },
    ];
    cells.forEach((cell, x) => {
      setCell(grid, x, 0, cell);
    });
    const back = ansiToGrid(gridToAnsi(grid));
    cells.forEach((cell, x) => {
      expect(getCell(back, x, 0)).toEqual(cell);
    });
  });
});

describe("looksLikeText", () => {
  it("takes text and ANSI, and turns away what has a NUL in it", () => {
    expect(looksLikeText("hello\n")).toBe(true);
    expect(looksLikeText(`${ESC}[31mred`)).toBe(true);
    expect(looksLikeText("PK\u0003\u0004\0\0")).toBe(false);
  });

  it("reads no further than the end-of-file marker, past which SAUCE pads with NULs", () => {
    expect(looksLikeText("art\u001aSAUCE00\0\0")).toBe(true);
  });
});
