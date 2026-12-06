import { beforeAll, describe, expect, it } from "vitest";
import {
  blockNames,
  blockShelf,
  type CharacterCatalog,
  categoryShelf,
  characterPlace,
  codePointLabel,
  loadCatalog,
  MAX_RECENT_CHARS,
  parseCodePointQuery,
  pushRecent,
  retone,
  SKIN_TONES,
  searchCatalog,
  withSkinTone,
} from "@/core/characters";

let catalog: CharacterCatalog;

beforeAll(async () => {
  catalog = await loadCatalog();
});

function chars(query: string, categoryId?: string): string[] {
  return searchCatalog(catalog, query, { categoryId, limit: 50 }).map((e) => e.char);
}

describe("loadCatalog", () => {
  it("loads a populated catalogue", () => {
    expect(catalog.entries.length).toBeGreaterThan(5000);
    expect(catalog.unicodeVersion).toMatch(/^\d+\.\d+/);
  });

  it("returns the same instance on a second call", async () => {
    expect(await loadCatalog()).toBe(catalog);
  });

  it("records the column width of every entry", () => {
    const wide = catalog.entries.find((e) => e.char === "\u{1f30a}");
    expect(wide!.width).toBe(2);
    expect(catalog.entries.find((e) => e.char === "─")!.width).toBe(1);
  });

  it("includes the art-relevant categories, and emoji as one category", () => {
    const ids = catalog.categories.map((c) => c.id);
    expect(ids).toContain("box");
    expect(ids).toContain("blocks");
    expect(ids).toContain("braille");
    expect(ids).toContain("emoji");
    expect(ids.filter((id) => id.startsWith("emoji"))).toEqual(["emoji"]);
  });

  it("gives every category a group and at least one section", () => {
    for (const category of catalog.categories) {
      expect(["Drawing", "Symbols", "Text", "Code Pages"]).toContain(category.group);
      expect(category.sections.length).toBeGreaterThan(0);
    }
  });

  it("names every category uniquely", () => {
    const names = catalog.categories.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("points every entry at a section its category has", () => {
    const sections = new Map(catalog.categories.map((c) => [c.id, c.sections.length]));
    for (const entry of catalog.entries) {
      expect(entry.section).toBeLessThan(sections.get(entry.categoryId)!);
    }
  });

  it("lays a multi-block category out by block", () => {
    const arrows = catalog.categories.find((c) => c.id === "arrows")!;
    expect(arrows.sections[0]).toBe("Arrows");
    const leftwards = catalog.entries.find((e) => e.char === "←")!;
    expect(arrows.sections[leftwards.section]).toBe("Arrows");
  });

  it("leaves out the ideographs, the combining marks and the emoji components", () => {
    expect(catalog.entries.find((e) => e.char === "一")).toBeUndefined();
    expect(catalog.entries.find((e) => e.char === "\u0301")).toBeUndefined();
    expect(catalog.entries.find((e) => e.char === "\u{1f3fd}")).toBeUndefined();
  });

  it("lists an emoji once, with its skin tones as variants", () => {
    const waves = catalog.entries.filter((e) => e.name === "waving hand");
    expect(waves).toHaveLength(1);
    expect(waves[0]!.tones).toEqual(["👋🏻", "👋🏼", "👋🏽", "👋🏾", "👋🏿"]);
    expect(catalog.entries.some((e) => /[\u{1f3fb}-\u{1f3ff}]/u.test(e.char))).toBe(false);
  });

  it("finds the toned form of a sequence whose base carries a VS16", () => {
    const victory = catalog.entries.find((e) => e.char === "✌️")!;
    expect(victory.tones![2]).toBe("✌🏽");
  });
});

describe("searchCatalog", () => {
  it("finds box drawing characters by name", () => {
    expect(chars("box drawings light horizontal")).toContain("─");
  });

  it("finds emoji by their CLDR name", () => {
    expect(chars("water wave")).toContain("\u{1f30a}");
  });

  it("requires every term to match", () => {
    const results = searchCatalog(catalog, "heavy vertical", { limit: 500 });
    expect(results.length).toBeGreaterThan(0);
    for (const entry of results) {
      const text = entry.name.toLowerCase();
      // Terms may come from aliases, so check at least the common case.
      if (!text.includes("heavy")) continue;
      expect(text).toContain("vertical");
    }
  });

  it("ranks word-start matches above mid-word ones", () => {
    // Built by hand so the ordering rule is tested on its own, rather than
    // on whichever names a given Unicode release happens to ship.
    const synthetic: CharacterCatalog = {
      unicodeVersion: "test",
      categories: [],
      entries: [
        { char: "1", name: "Deep Seawave", categoryId: "x", section: 0, width: 1 },
        { char: "2", name: "Wave Arrow", categoryId: "x", section: 0, width: 1 },
        { char: "3", name: "Leftwards Wave", categoryId: "x", section: 0, width: 1 },
      ],
      haystack: ["deep seawave", "wave arrow", "leftwards wave"],
    };
    expect(searchCatalog(synthetic, "wave").map((e) => e.char)).toEqual(["2", "3", "1"]);
  });

  it("finds characters by their category and section", () => {
    const emoji = searchCatalog(catalog, "emoji", { limit: 5000 }).map((e) => e.char);
    for (const entry of catalog.entries) {
      if (entry.categoryId === "emoji") expect(emoji).toContain(entry.char);
    }

    const people = searchCatalog(catalog, "people", { limit: 5000 });
    expect(people.map((e) => e.char)).toContain("\u{1F44B}");
  });

  it("puts name matches before matches on where a character is shelved", () => {
    const synthetic: CharacterCatalog = {
      unicodeVersion: "test",
      categories: [{ id: "x", name: "Arrows", group: "Symbols", sections: ["Arrows"] }],
      entries: [
        { char: "1", name: "Black Square", categoryId: "x", section: 0, width: 1 },
        { char: "2", name: "Leftwards Arrow", categoryId: "x", section: 0, width: 1 },
      ],
      haystack: ["black square", "leftwards arrow"],
    };
    expect(searchCatalog(synthetic, "arrow").map((e) => e.char)).toEqual(["2", "1"]);
  });

  it("leaves a view's second filing out unless the view is named", () => {
    const full = searchCatalog(catalog, "full block", { limit: 500 }).filter((e) => e.char === "█");
    expect(full.map((e) => e.categoryId)).toEqual(["blocks"]);

    const cp437 = searchCatalog(catalog, "cp437", { limit: 500 });
    expect(cp437).toHaveLength(254);
    expect(cp437.every((e) => e.categoryId === "cp437")).toBe(true);
    expect(cp437[0]!.char).toBe("☺");

    // A term met by the name and one by the view: the view's own filing.
    const named = searchCatalog(catalog, "cp437 full block", { limit: 500 });
    expect(named.map((e) => [e.char, e.categoryId])).toEqual([["█", "cp437"]]);
  });

  it("searches within a view when asked for it alone", () => {
    const found = searchCatalog(catalog, "block", { categoryId: "builtin", limit: 500 });
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((e) => e.categoryId === "builtin")).toBe(true);
  });

  it("narrows a shelf by name", () => {
    expect(chars("people hand")).toContain("\u{1F44B}");
    expect(chars("food hand")).not.toContain("\u{1F44B}");
  });

  it("searches aliases as well as names", () => {
    // U+2500 carries the alias "Videotex Mosaic DG 15".
    expect(chars("videotex")).toContain("─");
  });

  it("filters to a category", () => {
    const results = searchCatalog(catalog, "light", { categoryId: "box", limit: 200 });
    expect(results.length).toBeGreaterThan(0);
    for (const entry of results) expect(entry.categoryId).toBe("box");
  });

  it("browses a category when the query is empty", () => {
    const results = searchCatalog(catalog, "", { categoryId: "box", limit: 10 });
    expect(results).toHaveLength(10);
    expect(results[0]!.char).toBe("─");
  });

  it("honours the result limit", () => {
    expect(searchCatalog(catalog, "", { limit: 5 })).toHaveLength(5);
  });

  it("returns nothing for a query that matches nothing", () => {
    expect(chars("zzzznotacharacter")).toEqual([]);
  });

  it("resolves a code point query first", () => {
    expect(chars("U+2500")[0]).toBe("─");
    expect(chars("0x2500")[0]).toBe("─");
    expect(chars("1F30A")[0]).toBe("\u{1f30a}");
  });

  it("resolves a code point even when it is outside the shipped catalogue", () => {
    const results = searchCatalog(catalog, "U+4E9C", { limit: 5 });
    expect(results[0]!.char).toBe("亜");
  });
});

describe("parseCodePointQuery", () => {
  it("accepts the usual spellings", () => {
    for (const q of ["2500", "U+2500", "u+2500", "0x2500", "\\u2500", " 2500 "]) {
      expect(parseCodePointQuery(q)).toBe("─");
    }
  });

  it("rejects plain words and out-of-range values", () => {
    expect(parseCodePointQuery("box")).toBeNull();
    expect(parseCodePointQuery("")).toBeNull();
    expect(parseCodePointQuery("110000")).toBeNull();
  });

  it("rejects a lone surrogate", () => {
    expect(parseCodePointQuery("D800")).toBeNull();
  });

  it("accepts astral planes", () => {
    expect(parseCodePointQuery("1F600")).toBe("\u{1f600}");
  });
});

describe("withSkinTone", () => {
  const wave = {
    char: "👋",
    name: "waving hand",
    categoryId: "emoji",
    section: 1,
    width: 2 as const,
    tones: ["👋🏻", "👋🏼", "👋🏽", "👋🏾", "👋🏿"],
  };

  it("leaves an entry alone at the default tone", () => {
    expect(withSkinTone(wave, null)).toBe(wave);
  });

  it("swaps in the variant and names its tone", () => {
    const toned = withSkinTone(wave, 2);
    expect(toned.char).toBe("👋🏽");
    expect(toned.name).toBe("waving hand: medium skin tone");
  });

  it("leaves an entry with no tones alone", () => {
    const box = {
      char: "─",
      name: "Box Drawings Light Horizontal",
      categoryId: "box",
      section: 0,
      width: 1 as const,
    };
    expect(withSkinTone(box, 4)).toBe(box);
  });

  it("names the five tones Unicode does", () => {
    expect(SKIN_TONES).toEqual(["Light", "Medium-light", "Medium", "Medium-dark", "Dark"]);
  });
});

describe("retone", () => {
  it("tones a default emoji", () => {
    expect(retone(catalog, "👋", 2)).toBe("👋🏽");
  });

  it("moves a toned emoji to another tone", () => {
    expect(retone(catalog, "👋🏻", 4)).toBe("👋🏿");
  });

  it("takes a toned emoji back to the default", () => {
    expect(retone(catalog, "👋🏾", null)).toBe("👋");
  });

  it("leaves a character that takes no tone alone", () => {
    expect(retone(catalog, "─", 2)).toBe("─");
    expect(retone(catalog, "🌊", 2)).toBe("🌊");
  });
});

describe("characterPlace", () => {
  it("names the category alone when it is one block", () => {
    expect(characterPlace(catalog, "╔")).toBe("Box Drawing");
  });

  it("adds the block when the category has several", () => {
    expect(characterPlace(catalog, "⇶")).toBe("Arrows › Arrows");
    expect(characterPlace(catalog, "\u{1F8B0}")).toBe("Arrows › Supplemental Arrows-C");
  });

  it("files a toned emoji under its untoned self", () => {
    expect(characterPlace(catalog, "👋🏽")).toBe(characterPlace(catalog, "👋"));
  });

  it("has nothing for a character the catalogue lacks", () => {
    expect(characterPlace(catalog, "\uE0B0")).toBeNull();
  });

  it("files a character a view lists again under its block", () => {
    expect(characterPlace(catalog, "█")).toBe("Block Elements");
    expect(characterPlace(catalog, "☺")).toBe("Miscellaneous Symbols");
  });
});

describe("views", () => {
  it("lists every character the app draws itself, once, as the renderer's kinds", () => {
    const builtin = catalog.categories.find((c) => c.id === "builtin")!;
    expect(builtin.view).toBe(true);
    expect(builtin.group).toBe("Drawing");
    expect(builtin.sections).toEqual([
      "Rules",
      "Blocks and shades",
      "Sextants",
      "Octants",
      "Eighths and quarters",
      "Wedges and triangles",
      "Braille",
    ]);
    const entries = catalog.entries.filter((e) => e.categoryId === "builtin");
    expect(entries).toHaveLength(794);
    expect(new Set(entries.map((e) => e.char)).size).toBe(794);
  });

  it("lists CP437 in its own order, as one section", () => {
    const cp437 = catalog.categories.find((c) => c.id === "cp437")!;
    expect(cp437.view).toBe(true);
    expect(cp437.group).toBe("Code Pages");
    expect(cp437.sections).toEqual(["CP437"]);
    const entries = catalog.entries.filter((e) => e.categoryId === "cp437");
    // 256 less NUL and the no-break space, neither a character for a cell.
    expect(entries).toHaveLength(254);
    expect(entries[0]!.char).toBe("☺");
    expect(entries.at(-1)!.char).toBe("■");
    // Row 0xA0 of the chart, at its place less the NUL before it.
    expect(
      entries
        .slice(0xa0 - 1, 0xc0 - 1)
        .map((e) => e.char)
        .join(""),
    ).toBe("áíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐");
  });

  it("lists Built-in Glyphs first among the Drawing categories and the code pages last", () => {
    const ids = catalog.categories.map((c) => c.id);
    expect(ids[0]).toBe("builtin");
    expect(ids.at(-1)).toBe("cp437");
    const groups = [...new Set(catalog.categories.map((c) => c.group))];
    expect(groups).toEqual(["Drawing", "Symbols", "Text", "Code Pages"]);
  });

  it("files a view's entries after every block's", () => {
    const first = catalog.entries.findIndex((e) => e.categoryId === "builtin");
    expect(
      catalog.entries
        .slice(first)
        .every((e) => catalog.categories.find((c) => c.id === e.categoryId)!.view),
    ).toBe(true);
  });
});

describe("codePointLabel", () => {
  it("labels a single code point", () => {
    expect(codePointLabel("─")).toBe("U+2500");
  });

  it("labels every code point in a sequence", () => {
    expect(codePointLabel("\u{1f1ef}\u{1f1f5}")).toBe("U+1F1EF U+1F1F5");
  });
});

describe("pushRecent", () => {
  it("puts the newest character first", () => {
    expect(pushRecent(["a", "b"], "c")).toEqual(["c", "a", "b"]);
  });

  it("moves an existing character to the front instead of duplicating it", () => {
    expect(pushRecent(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
  });

  it("ignores the empty string", () => {
    expect(pushRecent(["a"], "")).toEqual(["a"]);
  });

  it("caps the list", () => {
    const many = Array.from({ length: MAX_RECENT_CHARS }, (_, i) => String(i));
    expect(pushRecent(many, "new")).toHaveLength(MAX_RECENT_CHARS);
    expect(pushRecent(many, "new", 3)).toEqual(["new", "0", "1"]);
  });

  it("does not mutate the input", () => {
    const input = ["a"];
    pushRecent(input, "b");
    expect(input).toEqual(["a"]);
  });
});

describe("blockShelf", () => {
  it("takes a block by its name, whole and in order", () => {
    const shelf = blockShelf(catalog, "box drawing")!;
    expect(shelf.names).toEqual(["Box Drawing"]);
    expect(shelf.entries).toHaveLength(128);
    expect(shelf.entries[0]!.char).toBe("─");
  });

  it("takes every block whose name holds all the words", () => {
    expect(blockShelf(catalog, "supplemental arrows")!.names).toEqual([
      "Supplemental Arrows-A",
      "Supplemental Arrows-B",
      "Supplemental Arrows-C",
    ]);
  });

  it("shares the words between the block's name and the characters'", () => {
    const shelf = blockShelf(catalog, "Halfwidth Katakana")!;
    expect(shelf.names).toEqual(["Halfwidth and Fullwidth Forms"]);
    const found = shelf.entries.map((e) => e.char);
    expect(found).toContain("ｱ");
    expect(found).toContain("ﾟ");
    expect(found).not.toContain("Ａ");
  });

  it("is null for a block there is not", () => {
    expect(blockShelf(catalog, "Klingon")).toBeNull();
  });

  it("does not look in a view's sections, which are not blocks", () => {
    // "Braille" is a block and a section of Built-in Glyphs; "Rules" only the latter.
    expect(blockShelf(catalog, "Braille")!.names).toEqual(["Braille Patterns"]);
    expect(blockShelf(catalog, "Rules")).toBeNull();
    expect(blockNames(catalog)).not.toContain("Rules");
    expect(blockNames(catalog)).not.toContain("CP437");
  });
});

describe("categoryShelf", () => {
  it("takes a picker category by its id or its name", () => {
    expect(categoryShelf(catalog, "kana")!.names).toEqual(["Kana"]);
    expect(categoryShelf(catalog, "Block Elements")!.entries.map((e) => e.char)).toContain("▀");
    expect(categoryShelf(catalog, "nothing like it")).toBeNull();
  });

  it("takes a view whole", () => {
    expect(categoryShelf(catalog, "cp437")!.entries).toHaveLength(254);
    expect(categoryShelf(catalog, "Built-in Glyphs")!.entries).toHaveLength(794);
  });
});
