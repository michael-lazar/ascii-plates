import { describe, expect, it } from "vitest";
import { assembleApng, crc32, readChunks } from "@/render/png";

/** A PNG made of whatever chunks are given, CRCs and all; nothing decodes it. */
function png(chunks: Array<[type: string, data: number[]]>): Uint8Array {
  const parts: number[] = [137, 80, 78, 71, 13, 10, 26, 10];
  for (const [type, data] of chunks) {
    const body = new Uint8Array([...type].map((c) => c.charCodeAt(0)).concat(data));
    const crc = crc32(body);
    parts.push(...u32(data.length), ...body, ...u32(crc));
  }
  return new Uint8Array(parts);
}

function u32(n: number): number[] {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}

/** IHDR for a 3 by 2 RGBA image. */
const IHDR = [...u32(3), ...u32(2), 8, 6, 0, 0, 0];

function frame(...idats: number[][]): Uint8Array {
  return png([["IHDR", IHDR], ...idats.map((d): [string, number[]] => ["IDAT", d]), ["IEND", []]]);
}

function u32At(data: Uint8Array, at: number): number {
  return new DataView(data.buffer, data.byteOffset).getUint32(at);
}

describe("crc32", () => {
  it("matches the PNG specification's check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("assembleApng", () => {
  const apng = assembleApng([frame([1, 2], [3]), frame([4, 5, 6])], 530);
  const chunks = readChunks(apng);

  it("puts the frames in APNG order, the first keeping its IDAT", () => {
    expect(chunks.map((c) => c.type)).toEqual([
      "IHDR",
      "acTL",
      "fcTL",
      "IDAT",
      "IDAT",
      "fcTL",
      "fdAT",
      "IEND",
    ]);
  });

  it("counts two frames that loop for ever", () => {
    const actl = chunks[1]!.data;
    expect(u32At(actl, 0)).toBe(2);
    expect(u32At(actl, 4)).toBe(0);
  });

  it("numbers the frame controls and frame data in one sequence", () => {
    expect(u32At(chunks[2]!.data, 0)).toBe(0);
    expect(u32At(chunks[5]!.data, 0)).toBe(1);
    expect(u32At(chunks[6]!.data, 0)).toBe(2);
    expect([...chunks[6]!.data.subarray(4)]).toEqual([4, 5, 6]);
  });

  it("shows each frame for the delay, whole, replacing the one before", () => {
    const fctl = chunks[5]!.data;
    expect(u32At(fctl, 4)).toBe(3);
    expect(u32At(fctl, 8)).toBe(2);
    const view = new DataView(fctl.buffer, fctl.byteOffset);
    expect(view.getUint16(20)).toBe(530);
    expect(view.getUint16(22)).toBe(1000);
    // Dispose none, blend source.
    expect([fctl[24], fctl[25]]).toEqual([0, 0]);
  });

  it("writes a correct CRC on every chunk", () => {
    let at = 8;
    while (at < apng.length) {
      const length = u32At(apng, at);
      const crc = u32At(apng, at + 8 + length);
      expect(crc).toBe(crc32(apng.subarray(at + 4, at + 8 + length)));
      at += 12 + length;
    }
  });

  it("refuses frames of different sizes", () => {
    const other = png([
      ["IHDR", [...u32(4), ...u32(2), 8, 6, 0, 0, 0]],
      ["IDAT", [1]],
      ["IEND", []],
    ]);
    expect(() => assembleApng([frame([1]), other], 530)).toThrow();
  });
});
