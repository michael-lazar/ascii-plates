import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { defaultHotkeySets, HOTKEY_KEYS } from "@/core/hotkeys";
import { drawAnywhere, layerCharAt, renderUI } from "@/test/utils";
import { HotkeyBar } from "@/ui/HotkeyBar";

/** The F-key button whose tooltip starts with the given key name. */
function hotkey(key: string): HTMLElement {
  return screen.getByTitle(new RegExp(`^${key}:`));
}

// Art is confined to the border interior; these tests are about
// other things, so they draw on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

describe("HotkeyBar", () => {
  it("shows one button per function key", () => {
    renderUI(<HotkeyBar />);
    for (const key of HOTKEY_KEYS) expect(hotkey(key)).toBeInTheDocument();
  });

  it("shows the active set's bindings", () => {
    renderUI(<HotkeyBar />);
    const first = defaultHotkeySets()[0]!;

    expect(hotkey("F1")).toHaveTextContent(first.bindings[0]!);
    expect(hotkey("F2")).toHaveTextContent(first.bindings[1]!);
  });

  it("types the binding when a key is clicked", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setCursor(2, 1);
    const binding = defaultHotkeySets()[0]!.bindings[0]!;

    await user.click(hotkey("F1"));

    expect(layerCharAt(2, 1)).toBe(binding);
    // The cursor advances, as it does for any typed grapheme.
    expect(store.getState().cursor).toMatchObject({ x: 3, y: 1 });
  });

  it("binds the current character on shift-click", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setBrushChar("§");

    await user.keyboard("{Shift>}");
    await user.click(hotkey("F4"));
    await user.keyboard("{/Shift}");

    const active = store
      .getState()
      .prefs.hotkeySets.find((set) => set.id === store.getState().prefs.activeHotkeySetId);
    expect(active?.bindings[3]).toBe("§");
    expect(hotkey("F4")).toHaveTextContent("§");
  });

  it("clears a binding on alt-click", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await user.keyboard("{Alt>}");
    await user.click(hotkey("F1"));
    await user.keyboard("{/Alt}");

    const active = store
      .getState()
      .prefs.hotkeySets.find((set) => set.id === store.getState().prefs.activeHotkeySetId);
    expect(active?.bindings[0]).toBe("");
    expect(hotkey("F1").getAttribute("title")).toContain("unbound");
  });

  it("does nothing when an unbound key is clicked", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setCursor(0, 0);

    await user.keyboard("{Alt>}");
    await user.click(hotkey("F1"));
    await user.keyboard("{/Alt}");
    await user.click(hotkey("F1"));

    expect(layerCharAt(0, 0)).toBe("");
    expect(store.getState().cursor).toMatchObject({ x: 0, y: 0 });
  });

  it("switches between sets", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const sets = store.getState().prefs.hotkeySets;

    await user.selectOptions(screen.getByLabelText("Hotkey set"), sets[1]!.id);

    expect(store.getState().prefs.activeHotkeySetId).toBe(sets[1]!.id);
    expect(hotkey("F1")).toHaveTextContent(sets[1]!.bindings[0]!);
  });

  it("adds a new empty set and makes it active", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const before = store.getState().prefs.hotkeySets.length;

    await user.click(screen.getByRole("button", { name: "New" }));

    const prefs = store.getState().prefs;
    expect(prefs.hotkeySets).toHaveLength(before + 1);
    expect(prefs.activeHotkeySetId).toBe(prefs.hotkeySets.at(-1)!.id);
    expect(hotkey("F1").getAttribute("title")).toContain("unbound");
  });

  it("renames a set", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const active = store.getState().prefs.activeHotkeySetId;

    await user.click(screen.getByRole("button", { name: "Rename" }));
    const field = screen.getByLabelText("Hotkey set name");
    await user.clear(field);
    await user.type(field, "Mine{Enter}");

    const renamed = store.getState().prefs.hotkeySets.find((set) => set.id === active);
    expect(renamed?.name).toBe("Mine");
    expect(screen.getByLabelText("Hotkey set")).toBeInTheDocument();
  });

  it("keeps the old name when a rename is left blank", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const active = store.getState().prefs.hotkeySets[0]!;

    await user.click(screen.getByRole("button", { name: "Rename" }));
    const field = screen.getByLabelText("Hotkey set name");
    await user.clear(field);
    await user.type(field, "  {Enter}");

    expect(store.getState().prefs.hotkeySets[0]!.name).toBe(active.name);
  });

  it("abandons a rename on Escape", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const active = store.getState().prefs.hotkeySets[0]!;

    await user.click(screen.getByRole("button", { name: "Rename" }));
    await user.type(screen.getByLabelText("Hotkey set name"), "Scratch{Escape}");

    expect(store.getState().prefs.hotkeySets[0]!.name).toBe(active.name);
    expect(screen.getByLabelText("Hotkey set")).toBeInTheDocument();
  });

  it("deletes a set, and refuses to delete the last one", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const total = store.getState().prefs.hotkeySets.length;

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(store.getState().prefs.hotkeySets).toHaveLength(total - 1);

    // Delete down to one, then the control locks.
    for (let i = store.getState().prefs.hotkeySets.length; i > 1; i--) {
      await user.click(screen.getByRole("button", { name: "Delete" }));
    }
    expect(store.getState().prefs.hotkeySets).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });

  it("falls back to a sound set when the active one is deleted", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    const prefs = store.getState().prefs;
    expect(prefs.hotkeySets.some((set) => set.id === prefs.activeHotkeySetId)).toBe(true);
  });

  it("truncates a long binding in the label but types it whole", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setBrushChar("ABCDE");
    store.setCursor(0, 0);

    await user.keyboard("{Shift>}");
    await user.click(hotkey("F1"));
    await user.keyboard("{/Shift}");

    expect(hotkey("F1")).toHaveTextContent("AB…");

    await user.click(hotkey("F1"));
    expect([0, 1, 2, 3, 4].map((x) => layerCharAt(x, 0)).join("")).toBe("ABCDE");
  });
});
