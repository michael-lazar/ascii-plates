/**
 * Regenerates src/data/characters.json from the Unicode Character Database.
 *
 * Run with: npm run generate:characters
 *
 * The output is committed, so building the app never needs the network.
 * Only blocks that are actually useful for this kind of artwork are
 * included by name; the very large ideograph blocks are listed as ranges
 * the picker enumerates on demand, because a per-character name like
 * "CJK UNIFIED IDEOGRAPH-4E00" is not worth shipping.
 */

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const UCD = "https://www.unicode.org/Public/UCD/latest/ucd";
const EMOJI = "https://unicode.org/Public/emoji/latest/emoji-test.txt";

type Range = [number, number];

interface NamedCategory {
  id: string;
  name: string;
  ranges: Range[];
}

/** Blocks worth browsing character by character, grouped for the picker. */
const CATEGORIES: NamedCategory[] = [
  { id: "box", name: "Box Drawing", ranges: [[0x2500, 0x257f]] },
  {
    id: "blocks",
    name: "Block Elements",
    ranges: [
      [0x2580, 0x259f],
      [0x1fb00, 0x1fbff],
      [0x1cc00, 0x1cebf],
    ],
  },
  {
    id: "shapes",
    name: "Geometric Shapes",
    ranges: [
      [0x25a0, 0x25ff],
      [0x1f780, 0x1f7ff],
    ],
  },
  {
    id: "arrows",
    name: "Arrows",
    ranges: [
      [0x2190, 0x21ff],
      [0x27f0, 0x27ff],
      [0x2900, 0x297f],
      [0x2b00, 0x2bff],
      [0x1f800, 0x1f8ff],
    ],
  },
  { id: "symbols", name: "Symbols", ranges: [[0x2600, 0x26ff]] },
  {
    id: "dingbats",
    name: "Dingbats",
    ranges: [
      [0x2700, 0x27bf],
      [0x1f650, 0x1f67f],
    ],
  },
  {
    id: "technical",
    name: "Technical",
    ranges: [
      [0x2300, 0x23ff],
      [0x2400, 0x245f],
    ],
  },
  { id: "braille", name: "Braille", ranges: [[0x2800, 0x28ff]] },
  {
    id: "math",
    name: "Math",
    ranges: [
      [0x2070, 0x209f],
      [0x2100, 0x218f],
      [0x2200, 0x22ff],
      [0x27c0, 0x27ef],
      [0x2980, 0x29ff],
      [0x2a00, 0x2aff],
    ],
  },
  {
    id: "punctuation",
    name: "Punctuation",
    ranges: [
      [0x2000, 0x206f],
      [0x2e00, 0x2e7f],
      [0x3000, 0x303f],
    ],
  },
  { id: "currency", name: "Currency", ranges: [[0x20a0, 0x20cf]] },
  {
    id: "latin",
    name: "Latin",
    ranges: [
      [0x0020, 0x007e],
      [0x00a0, 0x017f],
    ],
  },
  {
    id: "marks",
    name: "Modifiers & Marks",
    ranges: [
      [0x02b0, 0x02ff],
      [0x0300, 0x036f],
    ],
  },
  { id: "greek", name: "Greek", ranges: [[0x0370, 0x03ff]] },
  { id: "cyrillic", name: "Cyrillic", ranges: [[0x0400, 0x04ff]] },
  {
    id: "japanese",
    name: "Japanese",
    ranges: [
      [0x3040, 0x30ff],
      [0x3190, 0x319f],
      [0x31f0, 0x31ff],
    ],
  },
  { id: "korean", name: "Korean Jamo", ranges: [[0x3130, 0x318f]] },
  { id: "fullwidth", name: "Fullwidth & Halfwidth", ranges: [[0xff00, 0xffef]] },
  {
    id: "enclosed",
    name: "Enclosed",
    ranges: [
      [0x2460, 0x24ff],
      [0x3200, 0x33ff],
      [0x1f100, 0x1f2ff],
    ],
  },
  {
    id: "divination",
    name: "Divination",
    ranges: [
      [0x4dc0, 0x4dff],
      [0x1d300, 0x1d37f],
    ],
  },
  {
    id: "games",
    name: "Games",
    ranges: [
      [0x1f000, 0x1f0ff],
      [0x1fa00, 0x1fa6f],
    ],
  },
  { id: "music", name: "Music", ranges: [[0x1d100, 0x1d1ff]] },
  {
    id: "ancient",
    name: "Ancient",
    ranges: [
      [0x1680, 0x169f],
      [0x16a0, 0x16ff],
      [0x10190, 0x101cf],
      [0x1f700, 0x1f77f],
    ],
  },
];

/** Blocks too large to name individually; the picker walks these by code point. */
const RANGE_CATEGORIES = [
  { id: "cjk", name: "CJK Ideographs", ranges: [[0x4e00, 0x9fff]] as Range[] },
  { id: "cjk-ext-a", name: "CJK Extension A", ranges: [[0x3400, 0x4dbf]] as Range[] },
  { id: "hangul", name: "Hangul Syllables", ranges: [[0xac00, 0xd7a3]] as Range[] },
];

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.text();
}

/** cp -> name, skipping controls, surrogates, private use and range markers. */
function parseUnicodeData(text: string): Map<number, string> {
  const names = new Map<number, string>();
  for (const line of text.split("\n")) {
    if (line === "") continue;
    const fields = line.split(";");
    const cp = Number.parseInt(fields[0]!, 16);
    const name = fields[1]!;
    const category = fields[2]!;
    if (category === "Cs" || category === "Co" || category === "Cn") continue;
    if (name.startsWith("<")) {
      // Controls have no formal name; fall back to the Unicode 1.0 name.
      const legacy = fields[10];
      if (category === "Cc" && legacy) names.set(cp, legacy);
      continue;
    }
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
}

function parseEmoji(text: string): { entries: EmojiEntry[]; groups: string[] } {
  const entries: EmojiEntry[] = [];
  const groups: string[] = [];
  let group = "";

  for (const line of text.split("\n")) {
    const groupLine = /^# group: (.+)$/.exec(line);
    if (groupLine) {
      group = groupLine[1]!.trim();
      if (!groups.includes(group)) groups.push(group);
      continue;
    }
    if (line.startsWith("#") || line.trim() === "") continue;

    const match = /^([0-9A-F ]+);\s*fully-qualified\s*#\s*\S+\s+E[\d.]+\s+(.+)$/.exec(line);
    if (!match) continue;

    const char = match[1]!
      .trim()
      .split(/\s+/)
      .map((cp) => String.fromCodePoint(Number.parseInt(cp, 16)))
      .join("");
    entries.push({ char, name: match[2]!.trim(), group });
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

async function main(): Promise<void> {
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

  // [char, name, categoryId, keywords]
  const entries: Array<[string, string, string, string]> = [];

  for (const category of CATEGORIES) {
    for (const [start, end] of category.ranges) {
      for (let cp = start; cp <= end; cp++) {
        const name = names.get(cp);
        if (!name) continue;
        const extra = aliases.get(cp) ?? [];
        entries.push([String.fromCodePoint(cp), titleCase(name), category.id, extra.join("; ")]);
      }
    }
  }

  for (const entry of emoji.entries) {
    entries.push([entry.char, entry.name, `emoji:${entry.group}`, ""]);
  }

  const payload = {
    unicodeVersion,
    generatedFrom: [UCD, EMOJI],
    categories: [
      ...CATEGORIES.map((c) => ({ id: c.id, name: c.name, kind: "named" as const })),
      ...emoji.groups.map((g) => ({ id: `emoji:${g}`, name: g, kind: "emoji" as const })),
      ...RANGE_CATEGORIES.map((c) => ({
        id: c.id,
        name: c.name,
        kind: "range" as const,
        ranges: c.ranges,
      })),
    ],
    entries,
  };

  const out = fileURLToPath(new URL("../src/data/characters.json", import.meta.url));
  writeFileSync(out, `${JSON.stringify(payload)}\n`);

  const emojiCount = emoji.entries.length;
  console.log(
    `Unicode ${unicodeVersion}: ${entries.length} entries ` +
      `(${entries.length - emojiCount} named, ${emojiCount} emoji) -> ${out}`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
