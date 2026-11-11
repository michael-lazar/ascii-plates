/**
 * A font file with nothing in it but a character map, for tests that need
 * the plate's font to have some characters and lack others.
 */

/** A minimal sfnt whose only table is a format 12 `cmap` of the given runs. */
export function fontFile(runs: Array<[number, number]>): ArrayBuffer {
  const subtable = 16 + runs.length * 12;
  const cmap = 4 + 8 + subtable;
  const total = 12 + 16 + cmap;
  const view = new DataView(new ArrayBuffer(total));
  let at = 0;
  const u16 = (value: number) => {
    view.setUint16(at, value);
    at += 2;
  };
  const u32 = (value: number) => {
    view.setUint32(at, value);
    at += 4;
  };

  u32(0x00010000);
  u16(1);
  u16(0);
  u16(0);
  u16(0);
  u32(0x636d6170); // "cmap"
  u32(0);
  u32(28);
  u32(cmap);

  u16(0);
  u16(1);
  u16(3);
  u16(10);
  u32(12);
  u16(12);
  u16(0);
  u32(subtable);
  u32(0);
  u32(runs.length);
  let glyph = 1;
  for (const [start, end] of runs) {
    u32(start);
    u32(end);
    u32(glyph);
    glyph += end - start + 1;
  }
  return view.buffer;
}

/** Install a local font API that reports one family, covering `runs`. */
export function installFontFile(family: string, runs: Array<[number, number]>): void {
  const bytes = fontFile(runs);
  const face = {
    family,
    style: "Regular",
    postscriptName: family.replace(/\s/g, ""),
    blob: async () => ({ arrayBuffer: async () => bytes }) as unknown as Blob,
  };
  Object.defineProperty(window, "queryLocalFonts", {
    configurable: true,
    writable: true,
    value: async () => [face],
  });
}
