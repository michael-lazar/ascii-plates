import { beforeEach, describe, expect, it } from "vitest";
import {
  bindingGraphemes,
  bindingLabel,
  createHotkeySet,
  findHotkeySet,
  getBinding,
  HOTKEY_COUNT,
  HOTKEY_KEYS,
  HOTKEY_SETS,
  hotkeyIndex,
  isHotkeySetModified,
  normalizeBindings,
  resetHotkeySetIds,
  setBinding,
} from "@/core/hotkeys";

beforeEach(() => {
  resetHotkeySetIds();
});

describe("HOTKEY_KEYS", () => {
  it("covers F1 through F12", () => {
    expect(HOTKEY_KEYS).toHaveLength(HOTKEY_COUNT);
    expect(HOTKEY_KEYS[0]).toBe("F1");
    expect(HOTKEY_KEYS[11]).toBe("F12");
  });
});

describe("hotkeyIndex", () => {
  it("maps function keys to zero-based slots", () => {
    expect(hotkeyIndex("F1")).toBe(0);
    expect(hotkeyIndex("F12")).toBe(11);
  });

  it("rejects keys outside the range", () => {
    expect(hotkeyIndex("F0")).toBe(-1);
    expect(hotkeyIndex("F13")).toBe(-1);
    expect(hotkeyIndex("a")).toBe(-1);
    expect(hotkeyIndex("")).toBe(-1);
  });
});

describe("normalizeBindings", () => {
  it("pads a short list", () => {
    const bindings = normalizeBindings(["a"]);
    expect(bindings).toHaveLength(HOTKEY_COUNT);
    expect(bindings[0]).toBe("a");
    expect(bindings[11]).toBe("");
  });

  it("trims a long list", () => {
    expect(normalizeBindings(new Array(30).fill("x"))).toHaveLength(HOTKEY_COUNT);
  });

  it("drops non-string entries", () => {
    expect(normalizeBindings([undefined as unknown as string, "b"])[0]).toBe("");
  });
});

describe("createHotkeySet", () => {
  it("issues sequential ids and a full binding list", () => {
    const set = createHotkeySet("Scene", ["x"]);
    expect(set.id).toBe("set-1");
    expect(set.name).toBe("Scene");
    expect(set.bindings).toHaveLength(HOTKEY_COUNT);
    expect(createHotkeySet("Other").id).toBe("set-2");
  });
});

describe("getBinding / setBinding", () => {
  it("reads and writes a slot", () => {
    const set = setBinding(createHotkeySet("a"), 3, "\u{1f30a}");
    expect(getBinding(set, 3)).toBe("\u{1f30a}");
  });

  it("leaves the original set untouched", () => {
    const set = createHotkeySet("a");
    setBinding(set, 0, "x");
    expect(getBinding(set, 0)).toBe("");
  });

  it("ignores an out-of-range slot", () => {
    const set = createHotkeySet("a");
    expect(setBinding(set, 99, "x")).toBe(set);
    expect(getBinding(set, 99)).toBe("");
    expect(getBinding(undefined, 0)).toBe("");
  });
});

describe("bindingGraphemes", () => {
  it("splits a multi-character binding", () => {
    expect(bindingGraphemes("ab")).toEqual(["a", "b"]);
  });

  it("keeps an emoji sequence as one grapheme", () => {
    expect(bindingGraphemes("\u{1f468}‍\u{1f469}")).toHaveLength(1);
  });

  it("returns nothing for an unbound key", () => {
    expect(bindingGraphemes("")).toEqual([]);
  });
});

describe("bindingLabel", () => {
  it("shows a short binding in full", () => {
    expect(bindingLabel("ab")).toBe("ab");
  });

  it("elides a long binding", () => {
    expect(bindingLabel("abcdef")).toBe("abc…");
    expect(bindingLabel("abcdef", 2)).toBe("ab…");
  });

  it("counts graphemes, not code units", () => {
    const wave = "\u{1f30a}";
    expect(bindingLabel(wave.repeat(3))).toBe(wave.repeat(3));
  });
});

describe("HOTKEY_SETS", () => {
  it("ships a few built-in sets with full binding lists", () => {
    expect(HOTKEY_SETS.length).toBeGreaterThan(1);
    for (const set of HOTKEY_SETS) {
      expect(set.bindings).toHaveLength(HOTKEY_COUNT);
      expect(set.name).not.toBe("");
    }
  });

  it("gives every set a distinct id", () => {
    expect(new Set(HOTKEY_SETS.map((s) => s.id)).size).toBe(HOTKEY_SETS.length);
  });

  it("binds the box drawing set to box drawing characters", () => {
    expect(HOTKEY_SETS[0]!.bindings[0]).toBe("─");
  });
});

describe("findHotkeySet", () => {
  it("applies a built-in set's edits, and finds a saved one", () => {
    const edited = ["x", ...HOTKEY_SETS[0]!.bindings.slice(1)];
    const found = findHotkeySet(HOTKEY_SETS[0]!.id, [], { [HOTKEY_SETS[0]!.id]: edited });
    expect(found?.bindings[0]).toBe("x");
    expect(found?.name).toBe(HOTKEY_SETS[0]!.name);

    const mine = createHotkeySet("Mine", ["a"]);
    expect(findHotkeySet(mine.id, [mine], {})).toBe(mine);
    expect(findHotkeySet("nowhere", [mine], {})).toBeUndefined();
  });

  it("calls a built-in set modified only when its edits differ", () => {
    const id = HOTKEY_SETS[0]!.id;
    expect(isHotkeySetModified(id, {})).toBe(false);
    expect(isHotkeySetModified(id, { [id]: [...HOTKEY_SETS[0]!.bindings] })).toBe(false);
    expect(isHotkeySetModified(id, { [id]: ["x"] })).toBe(true);
  });
});
