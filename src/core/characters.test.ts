import { beforeAll, describe, expect, it } from "vitest";
import {
  type CharacterCatalog,
  codePointLabel,
  expandRange,
  loadCatalog,
  MAX_RECENT_CHARS,
  parseCodePointQuery,
  pushRecent,
  searchCatalog,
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

  it("includes the art-relevant categories and the emoji groups", () => {
    const ids = catalog.categories.map((c) => c.id);
    expect(ids).toContain("box");
    expect(ids).toContain("blocks");
    expect(ids).toContain("braille");
    expect(ids).toContain("emoji:Smileys & Emotion");
    expect(ids).toContain("cjk");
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
        { char: "1", name: "Deep Seawave", categoryId: "x", width: 1 },
        { char: "2", name: "Wave Arrow", categoryId: "x", width: 1 },
        { char: "3", name: "Leftwards Wave", categoryId: "x", width: 1 },
      ],
      haystack: ["deep seawave", "wave arrow", "leftwards wave"],
    };
    expect(searchCatalog(synthetic, "wave").map((e) => e.char)).toEqual(["2", "3", "1"]);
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

describe("expandRange", () => {
  it("enumerates a range category with code point labels", () => {
    const category = catalog.categories.find((c) => c.id === "cjk")!;
    const entries = expandRange(category);
    expect(entries[0]!.char).toBe("一");
    expect(entries[0]!.name).toBe("U+4E00");
    expect(entries[0]!.width).toBe(2);
    expect(entries.length).toBeGreaterThan(20000);
  });

  it("returns nothing for a category with no ranges", () => {
    expect(expandRange({ id: "x", name: "x", kind: "named" })).toEqual([]);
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
