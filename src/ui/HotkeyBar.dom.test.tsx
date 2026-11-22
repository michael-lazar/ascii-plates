import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { HOTKEY_KEYS, HOTKEY_SETS } from "@/core/hotkeys";
import { drawAnywhere, layerCharAt, renderUI } from "@/test/utils";
import { HotkeyBar } from "@/ui/HotkeyBar";

/** The F-key button whose tooltip starts with the given key name. */
function hotkey(key: string): HTMLElement {
  return screen.getByTitle(new RegExp(`^${key}:`));
}

type User = ReturnType<typeof renderUI>["user"];

async function openMenu(user: User): Promise<void> {
  await user.click(screen.getByRole("button", { name: /^Manage/ }));
}

/** Pick an item from the set's Manage menu. */
async function choose(user: User, item: string): Promise<void> {
  await openMenu(user);
  await user.click(screen.getByRole("menuitem", { name: item }));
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

    // Marked modified in its own place, not listed a second time.
    const select = screen.getByLabelText("Hotkey set");
    expect(select).toHaveDisplayValue(`${HOTKEY_SETS[0]!.name}*`);
    expect(within(select).getAllByRole("option")).toHaveLength(HOTKEY_SETS.length);

    // And still marked once another set is in use.
    await user.selectOptions(select, HOTKEY_SETS[1]!.id);
    expect(
      within(select).getByRole("option", { name: `${HOTKEY_SETS[0]!.name}*` }),
    ).toBeInTheDocument();
    expect(select).toHaveDisplayValue(HOTKEY_SETS[1]!.name);
  });

  it("resets a modified built-in set from Manage, once confirmed", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const name = HOTKEY_SETS[0]!.name;

    await openMenu(user);
    expect(screen.getByRole("menuitem", { name: `Reset ${name}…` })).toBeDisabled();
    await user.keyboard("{Escape}");

    store.bindHotkey(0, "§");
    await choose(user, `Reset ${name}…`);
    const dialog = screen.getByRole("dialog", { name: "Reset Hotkey Set" });
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Reset" }));

    expect(store.activeHotkeySet().bindings).toEqual(HOTKEY_SETS[0]!.bindings);
    expect(screen.getByLabelText("Hotkey set")).toHaveDisplayValue(name);
  });

  it("binds and clears a key from its right-click menu", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setBrushChar("§");

    await user.pointer({ keys: "[MouseRight]", target: hotkey("F2") });
    const menu = screen.getByRole("menu", { name: "F2" });
    expect(within(menu).getByRole("menuitem", { name: /Clear F2/ })).toBeEnabled();
    await user.click(within(menu).getByRole("menuitem", { name: /Bind “§”/ }));

    expect(store.activeHotkeySet().bindings[1]).toBe("§");
    expect(screen.queryByRole("menu")).toBeNull();

    // Bound to it already, Bind has nothing to do.
    await user.pointer({ keys: "[MouseRight]", target: hotkey("F2") });
    expect(screen.getByRole("menuitem", { name: /Bind “§”/ })).toBeDisabled();
    await user.click(screen.getByRole("menuitem", { name: /Clear F2/ }));

    expect(store.activeHotkeySet().bindings[1]).toBe("");
    await user.pointer({ keys: "[MouseRight]", target: hotkey("F2") });
    expect(screen.getByRole("menuitem", { name: /Clear F2/ })).toBeDisabled();
  });

  it("closes a key's menu on Escape, giving the key back the focus", async () => {
    const { user } = renderUI(<HotkeyBar />);

    await user.pointer({ keys: "[MouseRight]", target: hotkey("F3") });
    expect(screen.getByRole("menu", { name: "F3" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(hotkey("F3")).toHaveFocus();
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

    await choose(user, "New Set…");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      within(group("Saved")!)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Set 1"]);
  });

  it("puts the keys in banks of four", () => {
    const { container } = renderUI(<HotkeyBar />);
    const banks = [...container.querySelectorAll(".hotkey-bank")];

    expect(banks.map((bank) => bank.querySelectorAll(".hotkey").length)).toEqual([4, 4, 4]);
  });

  it("adds a new empty set under the name given, and makes it active", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await choose(user, "New Set…");
    const dialog = screen.getByRole("dialog", { name: "New Hotkey Set" });
    const field = within(dialog).getByLabelText("Name");
    expect(field).toHaveValue("Set 1");
    await user.clear(field);
    await user.type(field, "Shore{Enter}");

    const prefs = store.getState().prefs;
    expect(prefs.hotkeySets.map((set) => set.name)).toEqual(["Shore"]);
    expect(prefs.activeHotkeySetId).toBe(prefs.hotkeySets[0]!.id);
    expect(hotkey("F1").getAttribute("title")).toContain("unbound");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("duplicates the active set, keys and all", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.bindHotkey(0, "§");

    await choose(user, "Duplicate Set…");
    const field = within(
      screen.getByRole("dialog", { name: "Duplicate Hotkey Set" }),
    ).getByLabelText("Name");
    expect(field).toHaveValue(`${HOTKEY_SETS[0]!.name} copy`);
    await user.click(screen.getByRole("button", { name: "Duplicate" }));

    const copy = store.activeHotkeySet();
    expect(copy.name).toBe(`${HOTKEY_SETS[0]!.name} copy`);
    expect(copy.bindings).toEqual(["§", ...HOTKEY_SETS[0]!.bindings.slice(1)]);
  });

  it("renames and deletes only sets of your own", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    await openMenu(user);
    expect(screen.getByRole("menuitem", { name: "Rename Set…" })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Delete Set…" })).toBeDisabled();
    await user.keyboard("{Escape}");

    store.addHotkeySet();
    await openMenu(user);
    expect(screen.getByRole("menuitem", { name: "Rename Set…" })).toBeEnabled();
    expect(screen.getByRole("menuitem", { name: "Delete Set…" })).toBeEnabled();
  });

  it("closes the menu on Escape or a press elsewhere", async () => {
    const { user } = renderUI(<HotkeyBar />);

    await openMenu(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: /^Manage/ })).toHaveFocus();

    await openMenu(user);
    await user.click(hotkey("F5"));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("renames a set in a dialog", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();
    const active = store.getState().prefs.activeHotkeySetId;

    await choose(user, "Rename Set…");
    const field = within(screen.getByRole("dialog", { name: "Rename Hotkey Set" })).getByLabelText(
      "Name",
    );
    expect(field).toHaveValue("Set 1");
    await user.clear(field);
    await user.type(field, "Mine{Enter}");

    const renamed = store.getState().prefs.hotkeySets.find((set) => set.id === active);
    expect(renamed?.name).toBe("Mine");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the dialog up when the name is a built-in set's", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();

    await choose(user, "Rename Set…");
    const field = screen.getByLabelText("Name");
    await user.clear(field);
    await user.type(field, `${HOTKEY_SETS[1]!.name}{Enter}`);

    expect(store.getState().prefs.hotkeySets[0]!.name).toBe("Set 1");
    expect(screen.getByRole("dialog", { name: "Rename Hotkey Set" })).toBeInTheDocument();

    await user.clear(field);
    expect(screen.getByRole("button", { name: "Rename" })).toBeDisabled();
  });

  it("abandons a rename on Cancel", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();

    await choose(user, "Rename Set…");
    await user.type(screen.getByLabelText("Name"), "Scratch");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.getState().prefs.hotkeySets[0]!.name).toBe("Set 1");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("deletes a set of your own once confirmed, and goes back to the default", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.addHotkeySet();

    await choose(user, "Delete Set…");
    const dialog = screen.getByRole("dialog", { name: "Delete Hotkey Set" });
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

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
