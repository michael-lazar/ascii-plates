/**
 * Regenerates src/data/characters.json from the Unicode Character Database.
 *
 * Run with: npm run generate:characters
 *
 * The output is committed, so building the app never needs the network.
 * Only blocks that are actually useful for this kind of artwork are
 * included. The large ideograph and syllable blocks are not: thirty-eight
 * thousand characters named only by their code point are not something
 * anyone browses, and a code point search still reaches every one.
 */

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const UCD = "https://www.unicode.org/Public/UCD/latest/ucd";
const EMOJI = "https://unicode.org/Public/emoji/latest/emoji-test.txt";

/** A section of a category: a Unicode block, or a list in an order of its own. */
interface Section {
  /** Shown as a section label when a category has several. */
  name: string;
  codePoints: number[];
}

interface CategoryDef {
  id: string;
  name: string;
  /** The heading this category sits under in the picker's list. */
  group: "Drawing" | "Symbols" | "Text" | "Code Pages";
  sections: Section[];
  /**
   * A second filing of characters that have a block of their own: a code
   * page, or the set the app draws. Its entries come after every block's,
   * so a character's first filing stays its block; see `CharCategory.view`
   * for what the app does with the flag.
   */
  view?: true;
}

const range = (start: number, end: number): number[] =>
  Array.from({ length: end - start + 1 }, (_, i) => start + i);

const block = (name: string, start: number, end: number): Section => ({
  name,
  codePoints: range(start, end),
});

/**
 * What the picker browses.
 *
 * Every category is one Unicode block or a few related ones. A category of
 * one block takes that block's own name; one of several takes a plain name,
 * and its blocks become the sections it is laid out in. Only blocks worth
 * drawing or writing with in a grid are here -- search, and a code point
 * typed in full, still reach everything else. The views below file some
 * of the same characters a second time, in another order.
 */
const CATEGORIES: CategoryDef[] = [
  {
    id: "box",
    name: "Box Drawing",
    group: "Drawing",
    sections: [block("Box Drawing", 0x2500, 0x257f)],
  },
  {
    id: "blocks",
    name: "Block Elements",
    group: "Drawing",
    sections: [block("Block Elements", 0x2580, 0x259f)],
  },
  {
    id: "legacy",
    name: "Legacy Computing",
    group: "Drawing",
    sections: [
      block("Symbols for Legacy Computing", 0x1fb00, 0x1fbff),
      block("Symbols for Legacy Computing Supplement", 0x1cc00, 0x1cebf),
    ],
  },
  {
    id: "braille",
    name: "Braille Patterns",
    group: "Drawing",
    sections: [block("Braille Patterns", 0x2800, 0x28ff)],
  },
  {
    id: "shapes",
    name: "Geometric Shapes",
    group: "Drawing",
    sections: [
      block("Geometric Shapes", 0x25a0, 0x25ff),
      block("Geometric Shapes Extended", 0x1f780, 0x1f7ff),
    ],
  },
  {
    id: "arrows",
    name: "Arrows",
    group: "Symbols",
    sections: [
      block("Arrows", 0x2190, 0x21ff),
      block("Supplemental Arrows-A", 0x27f0, 0x27ff),
      block("Supplemental Arrows-B", 0x2900, 0x297f),
      block("Miscellaneous Symbols and Arrows", 0x2b00, 0x2bff),
      block("Supplemental Arrows-C", 0x1f800, 0x1f8ff),
    ],
  },
  {
    id: "misc",
    name: "Miscellaneous Symbols",
    group: "Symbols",
    sections: [block("Miscellaneous Symbols", 0x2600, 0x26ff)],
  },
  {
    id: "dingbats",
    name: "Dingbats",
    group: "Symbols",
    sections: [block("Dingbats", 0x2700, 0x27bf), block("Ornamental Dingbats", 0x1f650, 0x1f67f)],
  },
  {
    id: "technical",
    name: "Technical",
    group: "Symbols",
    sections: [
      block("Miscellaneous Technical", 0x2300, 0x23ff),
      block("Control Pictures", 0x2400, 0x243f),
      block("Optical Character Recognition", 0x2440, 0x245f),
    ],
  },
  {
    id: "math",
    name: "Math",
    group: "Symbols",
    sections: [
      block("Mathematical Operators", 0x2200, 0x22ff),
      block("Supplemental Mathematical Operators", 0x2a00, 0x2aff),
      block("Miscellaneous Mathematical Symbols-A", 0x27c0, 0x27ef),
      block("Miscellaneous Mathematical Symbols-B", 0x2980, 0x29ff),
    ],
  },
  {
    id: "letterlike",
    name: "Letterlike & Number Forms",
    group: "Symbols",
    sections: [block("Letterlike Symbols", 0x2100, 0x214f), block("Number Forms", 0x2150, 0x218f)],
  },
  {
    id: "math-alpha",
    name: "Mathematical Alphanumeric Symbols",
    group: "Symbols",
    sections: [block("Mathematical Alphanumeric Symbols", 0x1d400, 0x1d7ff)],
  },
  {
    id: "enclosed",
    name: "Enclosed Alphanumerics",
    group: "Symbols",
    sections: [
      block("Enclosed Alphanumerics", 0x2460, 0x24ff),
      block("Enclosed Alphanumeric Supplement", 0x1f100, 0x1f1ff),
    ],
  },
  {
    id: "currency",
    name: "Currency Symbols",
    group: "Symbols",
    sections: [block("Currency Symbols", 0x20a0, 0x20cf)],
  },
  {
    id: "games",
    name: "Games",
    group: "Symbols",
    sections: [
      block("Playing Cards", 0x1f0a0, 0x1f0ff),
      block("Chess Symbols", 0x1fa00, 0x1fa6f),
      block("Mahjong Tiles", 0x1f000, 0x1f02f),
      block("Domino Tiles", 0x1f030, 0x1f09f),
    ],
  },
  {
    id: "esoteric",
    name: "Runes, Hexagrams & Alchemy",
    group: "Symbols",
    sections: [
      block("Yijing Hexagram Symbols", 0x4dc0, 0x4dff),
      block("Tai Xuan Jing Symbols", 0x1d300, 0x1d35f),
      block("Alchemical Symbols", 0x1f700, 0x1f77f),
      block("Runic", 0x16a0, 0x16ff),
      block("Ogham", 0x1680, 0x169f),
    ],
  },
  {
    id: "latin",
    name: "Latin",
    group: "Text",
    sections: [
      block("Basic Latin", 0x0020, 0x007e),
      block("Latin-1 Supplement", 0x00a0, 0x00ff),
      block("Latin Extended-A", 0x0100, 0x017f),
      block("Latin Extended-B", 0x0180, 0x024f),
    ],
  },
  {
    id: "punctuation",
    name: "Punctuation",
    group: "Text",
    sections: [
      block("General Punctuation", 0x2000, 0x206f),
      block("Superscripts and Subscripts", 0x2070, 0x209f),
      block("Supplemental Punctuation", 0x2e00, 0x2e7f),
      block("Spacing Modifier Letters", 0x02b0, 0x02ff),
    ],
  },
  {
    id: "greek",
    name: "Greek and Coptic",
    group: "Text",
    sections: [block("Greek and Coptic", 0x0370, 0x03ff)],
  },
  {
    id: "cyrillic",
    name: "Cyrillic",
    group: "Text",
    sections: [block("Cyrillic", 0x0400, 0x04ff)],
  },
  {
    id: "kana",
    name: "Kana",
    group: "Text",
    sections: [
      block("Hiragana", 0x3040, 0x309f),
      block("Katakana", 0x30a0, 0x30ff),
      block("CJK Symbols and Punctuation", 0x3000, 0x303f),
    ],
  },
  {
    id: "fullwidth",
    name: "Halfwidth and Fullwidth Forms",
    group: "Text",
    sections: [block("Halfwidth and Fullwidth Forms", 0xff00, 0xffef)],
  },
];

/**
 * Every character the app draws itself (see src/render/drawn.ts), as the
 * renderer's own kinds, so what is drawn can be seen as one set. Checked
 * against the renderer when generated, so the two cannot drift.
 */
const BUILT_IN: CategoryDef = {
  id: "builtin",
  name: "Built-in Glyphs",
  group: "Drawing",
  view: true,
  sections: [
    block("Rules", 0x2500, 0x257f),
    block("Blocks and shades", 0x2580, 0x259f),
    block("Sextants", 0x1fb00, 0x1fb3b),
    block("Octants", 0x1cd00, 0x1cde5),
    block("Eighths and quarters", 0x1fb70, 0x1fb8b),
    {
      name: "Wedges and triangles",
      codePoints: [
        ...range(0x1fb3c, 0x1fb6f),
        ...range(0x25e2, 0x25e5),
        ...range(0x25f8, 0x25fa),
        0x25ff,
      ],
    },
    block("Braille", 0x2800, 0x28ff),
  ],
};

/**
 * Code page 437, the IBM PC's, in its own order: the character set of
 * ANSI art. A row of the chart per section. 0x00 is NUL and 0xFF a
 * no-break space, neither a character that stands in a cell, so those
 * two are passed over when the entries are made.
 */
// biome-ignore format: a row of the code chart per line
const CP437_ROWS = [
  "\0☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼",
  " !\"#$%&'()*+,-./0123456789:;<=>?",
  "@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_",
  "`abcdefghijklmnopqrstuvwxyz{|}~⌂",
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒ",
  "áíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐",
  "└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀",
  "αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0",
];

const CP437: CategoryDef = {
  id: "cp437",
  name: "CP437",
  group: "Code Pages",
  view: true,
  sections: CP437_ROWS.map((row, i) => {
    const codePoints = Array.from(row, (c) => c.codePointAt(0)!);
    if (codePoints.length !== 32) throw new Error(`CP437 row ${i} has ${codePoints.length} cells`);
    const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");
    return { name: `${hex(i * 32)}–${hex(i * 32 + 31)}`, codePoints };
  }),
};

/** The second filings, listed after every block's entries. */
const VIEWS: CategoryDef[] = [BUILT_IN, CP437];

/** Where the single Emoji category sits among the Symbols. */
const EMOJI_AFTER = "esoteric";

/** Emoji groups that are building blocks rather than emoji: skin tones and hair styles alone. */
const SKIPPED_EMOJI_GROUPS = new Set(["Component"]);

/** The five Fitzpatrick modifiers, lightest first. */
const SKIN_TONES = ["\u{1f3fb}", "\u{1f3fc}", "\u{1f3fd}", "\u{1f3fe}", "\u{1f3ff}"];

/**
 * General categories that cannot stand in a cell on their own: marks that
 * attach to their neighbour, invisible formatting, line and paragraph
 * separators, and spaces other than the plain one.
 */
const SKIPPED_GENERAL_CATEGORIES = new Set(["Mn", "Me", "Mc", "Cf", "Cc", "Zl", "Zp"]);

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.text();
}

/** cp -> name, for the characters that can stand in a cell by themselves. */
function parseUnicodeData(text: string): Map<number, string> {
  const names = new Map<number, string>();
  for (const line of text.split("\n")) {
    if (line === "") continue;
    const fields = line.split(";");
    const cp = Number.parseInt(fields[0]!, 16);
    const name = fields[1]!;
    const category = fields[2]!;
    if (category === "Cs" || category === "Co" || category === "Cn") continue;
    if (SKIPPED_GENERAL_CATEGORIES.has(category)) continue;
    // A space draws nothing, so only the plain one is worth a cell.
    if (category === "Zs" && cp !== 0x20) continue;
    if (name.startsWith("<")) continue;
    names.set(cp, name);
  }
  return names;
}

/** cp -> extra search keywords drawn from the names list's alias lines. */
function parseAliases(text: string): Map<number, string[]> {
  const aliases = new Map<number, string[]>();
  let current = -1;
  for (const line of text.split("\n")) {
    const header = /^([0-9A-F]{4,6})\t/.exec(line);
    if (header) {
      current = Number.parseInt(header[1]!, 16);
      continue;
    }
    if (current < 0) continue;
    const alias = /^\t[=*]\s+(.+)$/.exec(line);
    if (!alias) continue;
    const list = aliases.get(current) ?? [];
    list.push(alias[1]!.trim());
    aliases.set(current, list);
  }
  return aliases;
}

interface EmojiEntry {
  char: string;
  name: string;
  group: string;
  /** The same emoji in each skin tone, lightest first, when it takes one. */
  tones?: string[];
}

const TONE_PATTERN = /[\u{1f3fb}-\u{1f3ff}]/u;

/**
 * The fully-qualified emoji, one entry per emoji.
 *
 * A skin-toned emoji is not an entry of its own: it is found under the
 * untoned one, by taking the tones out of its sequence, and kept there as
 * one of five variants. Sequences that mix two tones (two people holding
 * hands, each their own) are left out; the picker offers one tone at a time.
 */
function parseEmoji(text: string): { entries: EmojiEntry[]; groups: string[] } {
  const entries: EmojiEntry[] = [];
  const groups: string[] = [];
  const byChar = new Map<string, EmojiEntry>();
  const toned: Array<{ char: string }> = [];
  let group = "";

  for (const line of text.split("\n")) {
    const groupLine = /^# group: (.+)$/.exec(line);
    if (groupLine) {
      group = groupLine[1]!.trim();
      if (!SKIPPED_EMOJI_GROUPS.has(group) && !groups.includes(group)) groups.push(group);
      continue;
    }
    if (line.startsWith("#") || line.trim() === "") continue;
    if (SKIPPED_EMOJI_GROUPS.has(group)) continue;

    const match = /^([0-9A-F ]+);\s*fully-qualified\s*#\s*\S+\s+E[\d.]+\s+(.+)$/.exec(line);
    if (!match) continue;

    const char = match[1]!
      .trim()
      .split(/\s+/)
      .map((cp) => String.fromCodePoint(Number.parseInt(cp, 16)))
      .join("");
    if (TONE_PATTERN.test(char)) {
      toned.push({ char });
      continue;
    }
    const entry: EmojiEntry = { char, name: match[2]!.trim(), group };
    entries.push(entry);
    byChar.set(char, entry);
  }

  // Each toned sequence, with its tones taken out, names its base -- with
  // one wrinkle: a VS16 after a base is dropped once the base takes a tone,
  // so the base is looked up with and without one.
  const variants = new Map<string, Map<number, string>>();
  for (const { char } of toned) {
    const tones = new Set(Array.from(char).filter((c) => TONE_PATTERN.test(c)));
    if (tones.size !== 1) continue;
    const tone = SKIN_TONES.indexOf([...tones][0]!);
    const stripped = char.replace(/[\u{1f3fb}-\u{1f3ff}]/gu, "");
    const base = byChar.has(stripped)
      ? stripped
      : [...byChar.keys()].find(
          (k) => k.replace(/\ufe0f/g, "") === stripped.replace(/\ufe0f/g, ""),
        );
    if (!base) continue;
    const found = variants.get(base) ?? new Map<number, string>();
    found.set(tone, char);
    variants.set(base, found);
  }
  for (const [base, found] of variants) {
    if (found.size !== SKIN_TONES.length) continue;
    byChar.get(base)!.tones = SKIN_TONES.map((_, i) => found.get(i)!);
  }

  return { entries, groups };
}

function titleCase(name: string): string {
  return name
    .toLowerCase()
    .split(" ")
    .map((word) => (word.length > 2 ? word[0]!.toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/**
 * Every character BUILT_IN lists is one the app draws, and every one the
 * app draws is listed once. The renderer is loaded through Vite, which
 * resolves the `@/` imports node cannot.
 */
async function checkBuiltIn(): Promise<void> {
  const server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    logLevel: "error",
    server: { middlewareMode: true },
    appType: "custom",
  });
  try {
    const drawn = (await server.ssrLoadModule(
      "/src/render/drawn.ts",
    )) as typeof import("../src/render/drawn.ts");
    const listed = new Map<number, string>();
    for (const section of BUILT_IN.sections) {
      for (const cp of section.codePoints) {
        const char = String.fromCodePoint(cp);
        const hex = `U+${cp.toString(16).toUpperCase()}`;
        if (!drawn.isDrawnByApp(char))
          throw new Error(`${hex} in "${section.name}" is not drawn by the app`);
        const before = listed.get(cp);
        if (before) throw new Error(`${hex} is in "${before}" and "${section.name}"`);
        listed.set(cp, section.name);
      }
    }
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      if (drawn.isDrawnByApp(String.fromCodePoint(cp)) && !listed.has(cp)) {
        throw new Error(
          `The app draws U+${cp.toString(16).toUpperCase()} but Built-in Glyphs leaves it out`,
        );
      }
    }
  } finally {
    await server.close();
  }
}

async function main(): Promise<void> {
  await checkBuiltIn();
  const [unicodeData, namesList, emojiTest] = await Promise.all([
    fetchText(`${UCD}/UnicodeData.txt`),
    fetchText(`${UCD}/NamesList.txt`),
    fetchText(EMOJI),
  ]);

  const names = parseUnicodeData(unicodeData);
  const aliases = parseAliases(namesList);
  const emoji = parseEmoji(emojiTest);

  const versionMatch = /@@@\t*The Unicode Standard ([\d.]+)/.exec(namesList);
  const unicodeVersion = versionMatch ? versionMatch[1]! : "unknown";

  // [char, name, categoryId, section, keywords, tones?]
  type Row =
    | [string, string, string, number, string]
    | [string, string, string, number, string, string[]];
  const entries: Row[] = [];
  const categories: Array<{
    id: string;
    name: string;
    group: string;
    sections: string[];
    view?: true;
  }> = [];

  const pushEmoji = (): void => {
    categories.push({ id: "emoji", name: "Emoji", group: "Symbols", sections: emoji.groups });
    for (const entry of emoji.entries) {
      const section = emoji.groups.indexOf(entry.group);
      entries.push(
        entry.tones
          ? [entry.char, entry.name, "emoji", section, "", entry.tones]
          : [entry.char, entry.name, "emoji", section, ""],
      );
    }
  };

  const addEntries = (category: CategoryDef): void => {
    category.sections.forEach((s, section) => {
      for (const cp of s.codePoints) {
        const name = names.get(cp);
        if (!name) continue;
        const extra = aliases.get(cp) ?? [];
        entries.push([
          String.fromCodePoint(cp),
          titleCase(name),
          category.id,
          section,
          extra.join("; "),
        ]);
      }
    });
  };
  const describe = (category: CategoryDef): void => {
    categories.push({
      id: category.id,
      name: category.name,
      group: category.group,
      sections: category.sections.map((s) => s.name),
      ...(category.view ? { view: true } : {}),
    });
  };

  // The picker lists Built-in Glyphs first among the Drawing categories
  // and the code pages last, but their entries go after every block's.
  describe(BUILT_IN);
  for (const category of CATEGORIES) {
    describe(category);
    addEntries(category);
    if (category.id === EMOJI_AFTER) pushEmoji();
  }
  describe(CP437);
  for (const view of VIEWS) addEntries(view);

  const payload = {
    unicodeVersion,
    generatedFrom: [UCD, EMOJI],
    categories,
    entries,
  };

  const out = fileURLToPath(new URL("../src/data/characters.json", import.meta.url));
  writeFileSync(out, `${JSON.stringify(payload)}\n`);

  const emojiCount = emoji.entries.length;
  const tonedCount = emoji.entries.filter((e) => e.tones).length;
  console.log(
    `Unicode ${unicodeVersion}: ${entries.length} entries ` +
      `(${entries.length - emojiCount} named, ${emojiCount} emoji, ${tonedCount} with skin tones) -> ${out}`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
