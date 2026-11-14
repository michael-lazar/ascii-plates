import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { HOTKEY_KEYS, HOTKEY_SETS } from "@/core/hotkeys";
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
    const first = HOTKEY_SETS[0]!;

    expect(hotkey("F1")).toHaveTextContent(first.bindings[0]!);
    expect(hotkey("F2")).toHaveTextContent(first.bindings[1]!);
  });

  it("types the binding when a key is clicked", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setCursor(2, 1);
    const binding = HOTKEY_SETS[0]!.bindings[0]!;

    await user.click(hotkey("F1"));

    expect(layerCharAt(2, 1)).toBe(binding);
    // The cursor advances, as it does for any typed grapheme.
    expect(store.getState().cursor).toMatchObject({ x: 3, y: 1 });
  });

  it("binds the current character on shift-click, marking a built-in set modified", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setBrushChar("§");

    await user.keyboard("{Shift>}");
    await user.click(hotkey("F4"));
    await user.keyboard("{/Shift}");

    expect(store.activeHotkeySet().bindings[3]).toBe("§");
    expect(hotkey("F4")).toHaveTextContent("§");
    // Only the edits are kept; the built-in set itself never changes.
    expect(store.getState().prefs.hotkeySets).toEqual([]);
    expect(HOTKEY_SETS[0]!.bindings[3]).not.toBe("§");

    const select = screen.getByLabelText("Hotkey set");
    expect(select).toHaveDisplayValue(`${HOTKEY_SETS[0]!.name} (modified)`);
    expect(select.firstElementChild).toHaveTextContent(`${HOTKEY_SETS[0]!.name} (modified)`);
  });

  it("puts a modified built-in set back when its plain name is picked", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.bindHotkey(0, "§");

    const select = screen.getByLabelText("Hotkey set");
    const plain = within(within(select).getByRole("group", { name: "Built-in" })).getAllByRole(
      "option",
    )[0]!;
    await user.selectOptions(select, plain);

    expect(store.activeHotkeySet().bindings).toEqual(HOTKEY_SETS[0]!.bindings);
    expect(select).toHaveDisplayValue(HOTKEY_SETS[0]!.name);
  });

  it("clears a binding on alt-click", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await user.keyboard("{Alt>}");
    await user.click(hotkey("F1"));
    await user.keyboard("{/Alt}");

    expect(store.activeHotkeySet().bindings[0]).toBe("");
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

    await user.selectOptions(screen.getByLabelText("Hotkey set"), HOTKEY_SETS[1]!.id);

    expect(store.getState().prefs.activeHotkeySetId).toBe(HOTKEY_SETS[1]!.id);
    expect(hotkey("F1")).toHaveTextContent(HOTKEY_SETS[1]!.bindings[0]!);
  });

  it("lists the built-in sets apart from your own", async () => {
    const { user } = renderUI(<HotkeyBar />);
    const select = () => screen.getByLabelText("Hotkey set");
    const group = (name: string) => within(select()).queryByRole("group", { name });

    expect(within(group("Built-in")!).getAllByRole("option")).toHaveLength(HOTKEY_SETS.length);
    expect(group("Saved")).toBeNull();

    await user.click(screen.getByRole("button", { name: "New" }));

    expect(
      within(group("Saved")!)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Set 1"]);
  });

  it("adds a new empty set and makes it active", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await user.click(screen.getByRole("button", { name: "New" }));

    const prefs = store.getState().prefs;
    expect(prefs.hotkeySets).toHaveLength(1);
    expect(prefs.activeHotkeySetId).toBe(prefs.hotkeySets[0]!.id);
    expect(hotkey("F1").getAttribute("title")).toContain("unbound");
  });

  it("renames and deletes only sets of your own", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    expect(screen.getByRole("button", { name: "Rename" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "New" }));
    expect(screen.getByRole("button", { name: "Rename" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
    expect(store.getState().prefs.hotkeySets).toHaveLength(1);
  });

  it("renames a set", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();
    const active = store.getState().prefs.activeHotkeySetId;

    await user.click(screen.getByRole("button", { name: "Rename" }));
    const field = screen.getByLabelText("Hotkey set name");
    await user.clear(field);
    await user.type(field, "Mine{Enter}");

    const renamed = store.getState().prefs.hotkeySets.find((set) => set.id === active);
    expect(renamed?.name).toBe("Mine");
    expect(screen.getByLabelText("Hotkey set")).toBeInTheDocument();
  });

  it("keeps the old name when a rename is blank or a built-in set's", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();

    for (const name of ["  ", HOTKEY_SETS[1]!.name]) {
      await user.click(screen.getByRole("button", { name: "Rename" }));
      const field = screen.getByLabelText("Hotkey set name");
      await user.clear(field);
      await user.type(field, `${name}{Enter}`);
      expect(store.getState().prefs.hotkeySets[0]!.name).toBe("Set 1");
    }
  });

  it("abandons a rename on Escape", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();

    await user.click(screen.getByRole("button", { name: "Rename" }));
    await user.type(screen.getByLabelText("Hotkey set name"), "Scratch{Escape}");

    expect(store.getState().prefs.hotkeySets[0]!.name).toBe("Set 1");
    expect(screen.getByLabelText("Hotkey set")).toBeInTheDocument();
  });

  it("deletes a set of your own and goes back to the default", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();

    await user.click(screen.getByRole("button", { name: "Delete" }));

    const prefs = store.getState().prefs;
    expect(prefs.hotkeySets).toEqual([]);
    expect(prefs.activeHotkeySetId).toBe(HOTKEY_SETS[0]!.id);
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
