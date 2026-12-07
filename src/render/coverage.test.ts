import { describe, expect, it } from "vitest";
import { FontParseError, parseCoverage } from "@/render/coverage";

/** Big-endian bytes, written field by field. */
class Bytes {
  private readonly out: number[] = [];
  u8(value: number): this {
    this.out.push(value & 0xff);
    return this;
  }
  u16(value: number): this {
    return this.u8(value >> 8).u8(value);
  }
  u32(value: number): this {
    return this.u16(value >>> 16).u16(value);
  }
  bytes(values: number[]): this {
    for (const value of values) this.u8(value);
    return this;
  }
  get length(): number {
    return this.out.length;
  }
  array(): number[] {
    return this.out;
  }
}

/** A format 4 subtable mapping each [start, end] run with delta glyph ids. */
function format4(runs: Array<[number, number]>): number[] {
  const segments = [...runs, [0xffff, 0xffff] as [number, number]];
  const n = segments.length;
  const b = new Bytes()
    .u16(4)
    .u16(16 + n * 8)
    .u16(0)
    .u16(n * 2)
    .u16(0)
    .u16(0)
    .u16(0);
  for (const [, end] of segments) b.u16(end);
  b.u16(0);
  for (const [start] of segments) b.u16(start);
  // Glyph = code point + delta, so every code point gets a non-zero glyph.
  for (const [start] of segments) b.u16(start === 0xffff ? 1 : (1 - start) & 0xffff);
  for (const _ of segments) b.u16(0);
  return b.array();
}

/** A format 12 subtable of [start, end, firstGlyph] groups. */
function format12(groups: Array<[number, number, number]>): number[] {
  const b = new Bytes()
    .u16(12)
    .u16(0)
    .u32(16 + groups.length * 12)
    .u32(0)
    .u32(groups.length);
  for (const [start, end, glyph] of groups) b.u32(start).u32(end).u32(glyph);
  return b.array();
}

/** A name table holding only a PostScript name, in UTF-16BE. */
function nameTable(postscript: string): number[] {
  const text = [...postscript].flatMap((c) => [0, c.charCodeAt(0)]);
  return new Bytes()
    .u16(0)
    .u16(1)
    .u16(6 + 12)
    .u16(3)
    .u16(1)
    .u16(0x409)
    .u16(6)
    .u16(text.length)
    .u16(0)
    .bytes(text)
    .array();
}

/** A cmap table with the given subtables, each tagged (platform, encoding). */
function cmapTable(subtables: Array<[number, number, number[]]>): number[] {
  const b = new Bytes().u16(0).u16(subtables.length);
  let offset = 4 + subtables.length * 8;
  for (const [platform, encoding, data] of subtables) {
    b.u16(platform).u16(encoding).u32(offset);
    offset += data.length;
  }
  for (const [, , data] of subtables) b.bytes(data);
  return b.array();
}

/** One face's table directory and tables, placed at `base` within the file. */
function face(tables: Array<[string, number[]]>, base: number): number[] {
  const b = new Bytes().u32(0x00010000).u16(tables.length).u16(0).u16(0).u16(0);
  let offset = base + 12 + tables.length * 16;
  for (const [tag, data] of tables) {
    b.bytes([...tag].map((c) => c.charCodeAt(0)))
      .u32(0)
      .u32(offset)
      .u32(data.length);
    offset += data.length;
  }
  for (const [, data] of tables) b.bytes(data);
  return b.array();
}

function buffer(bytes: number[]): ArrayBuffer {
  return new Uint8Array(bytes).buffer;
}

describe("parseCoverage", () => {
  it("reads a format 4 map", () => {
    const font = face(
      [
        [
          "cmap",
          cmapTable([
            [
              3,
              1,
              format4([
                [0x20, 0x7e],
                [0x2500, 0x257f],
              ]),
            ],
          ]),
        ],
      ],
      0,
    );
    const coverage = parseCoverage(buffer(font));
    expect(coverage.has(0x41)).toBe(true);
    expect(coverage.has(0x2500)).toBe(true);
    expect(coverage.has(0x2580)).toBe(false);
    expect(coverage.size).toBe(95 + 128);
  });

  it("prefers a format 12 map, which reaches past the first plane", () => {
    const font = face(
      [
        [
          "cmap",
          cmapTable([
            [3, 1, format4([[0x20, 0x7e]])],
            [
              3,
              10,
              format12([
                [0x20, 0x7e, 1],
                [0x1fb00, 0x1fb3b, 200],
              ]),
            ],
          ]),
        ],
      ],
      0,
    );
    const coverage = parseCoverage(buffer(font));
    expect(coverage.has(0x1fb00)).toBe(true);
    expect(coverage.has(0x1fb3c)).toBe(false);
  });

  it("lists every code point it maps, lowest first", () => {
    const font = face(
      [
        [
          "cmap",
          cmapTable([
            [
              3,
              10,
              format12([
                [0x41, 0x43, 1],
                [0x44, 0x44, 4],
                [0x2500, 0x2501, 5],
              ]),
            ],
          ]),
        ],
      ],
      0,
    );
    expect([...parseCoverage(buffer(font)).codePoints()]).toEqual([
      0x41, 0x42, 0x43, 0x44, 0x2500, 0x2501,
    ]);
  });

  it("does not count a code point mapped to the missing glyph", () => {
    const font = face([["cmap", cmapTable([[3, 10, format12([[0x40, 0x42, 0]])]])]], 0);
    const coverage = parseCoverage(buffer(font));
    expect(coverage.has(0x40)).toBe(false);
    expect(coverage.has(0x41)).toBe(true);
  });

  it("passes over a symbol-encoded map", () => {
    const font = face(
      [
        [
          "cmap",
          cmapTable([
            [3, 0, format4([[0xf020, 0xf07e]])],
            [3, 1, format4([[0x41, 0x41]])],
          ]),
        ],
      ],
      0,
    );
    const coverage = parseCoverage(buffer(font));
    expect(coverage.has(0xf041)).toBe(false);
    expect(coverage.size).toBe(1);
  });

  it("picks a face out of a collection by its PostScript name", () => {
    const tables = (postscript: string, last: number): Array<[string, number[]]> => [
      ["cmap", cmapTable([[3, 1, format4([[0x41, last]])]])],
      ["name", nameTable(postscript)],
    ];
    const header = new Bytes().u32(0x74746366).u32(0x00010000).u32(2);
    const headerLength = header.length + 8;
    const first = face(tables("Mono-Regular", 0x41), headerLength);
    const second = face(tables("Mono-Bold", 0x5a), headerLength + first.length);
    const file = header
      .u32(headerLength)
      .u32(headerLength + first.length)
      .bytes(first)
      .bytes(second);

    expect(parseCoverage(buffer(file.array()), "Mono-Bold").size).toBe(26);
    expect(parseCoverage(buffer(file.array()), "Mono-Regular").size).toBe(1);
    expect(parseCoverage(buffer(file.array())).size).toBe(1);
  });

  it("says so when the file is not a font it can read", () => {
    expect(() => parseCoverage(buffer([0, 1, 0, 0, 0, 0]))).toThrow(FontParseError);
    expect(() => parseCoverage(buffer(face([["head", [0, 0]]], 0)))).toThrow(FontParseError);
  });
});
