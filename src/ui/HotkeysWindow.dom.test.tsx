import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HOTKEY_SETS } from "@/core/hotkeys";
import { drawAnywhere, renderUI, store as sharedStore } from "@/test/utils";
import { HotkeysWindow, typedBinding } from "@/ui/HotkeysWindow";

function rowNamed(name: string | RegExp): HTMLElement {
  return within(screen.getByRole("listbox", { name: "Hotkey sets" })).getByRole("option", {
    name,
  });
}

function field(key: string): HTMLInputElement {
  return screen.getByLabelText(key) as HTMLInputElement;
}

function legend(): HTMLElement {
  return screen.getByText(/^Hotkey Set: /);
}

beforeEach(() => {
  drawAnywhere();
});

describe("typedBinding", () => {
  it("takes the character typed after what the field held", () => {
    expect(typedBinding("─", "─§")).toBe("§");
  });

  it("takes the first character of a value that replaced the field", () => {
    expect(typedBinding("─", "abc")).toBe("a");
    expect(typedBinding("", "abc")).toBe("a");
  });

  it("takes the first character of several pasted at once", () => {
    expect(typedBinding("─", "─ab")).toBe("a");
  });

  it("clears on an empty or blank value", () => {
    expect(typedBinding("─", "")).toBe("");
    expect(typedBinding("─", "─ ")).toBe("");
  });

  it("keeps an emoji sequence as one character", () => {
    expect(typedBinding("", "\u{1f468}‍\u{1f469}")).toBe("\u{1f468}‍\u{1f469}");
  });
});

describe("HotkeysWindow", () => {
  it("opens with the set in use selected, built-in sets before saved ones", () => {
    sharedStore.addHotkeySet("Shore");
    sharedStore.setActiveHotkeySet("cp437");
    renderUI(<HotkeysWindow onClose={() => {}} />);

    expect(legend()).toHaveTextContent("Hotkey Set: CP437");
    expect(rowNamed("CP437, in use")).toHaveFocus();
    const options = within(screen.getByRole("listbox", { name: "Hotkey sets" })).getAllByRole(
      "option",
    );
    expect(options.map((o) => o.textContent)).toEqual([
      "Amiga",
      "CP437 · in use",
      "PETSCII",
      "Dingbats",
      "Roguelike",
      "Shore",
    ]);
  });

  it("shows the chosen set's keys as fields, with each character's name, code point and font beside it", async () => {
    const { user } = renderUI(<HotkeysWindow onClose={() => {}} />);
    const first = HOTKEY_SETS[0]!;

    expect(legend()).toHaveTextContent(`Hotkey Set: ${first.name}`);
    expect(field("F1")).toHaveValue(first.bindings[0]);
    expect(screen.getByTitle(/U\+00AF/)).toBeInTheDocument();

    await user.click(rowNamed("CP437"));
    expect(legend()).toHaveTextContent("Hotkey Set: CP437");
    expect(field("F1")).toHaveValue("░");
  });

  it("binds a key to what is typed or pasted into its field, and clears it on delete", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);

    await user.click(field("F1"));
    await user.keyboard("§");
    expect(store.activeHotkeySet().bindings[0]).toBe("§");
    expect(field("F1")).toHaveValue("§");

    await user.paste("abc");
    expect(store.activeHotkeySet().bindings[0]).toBe("a");

    await user.clear(field("F1"));
    expect(store.activeHotkeySet().bindings[0]).toBe("");
    expect(field("F1")).toHaveValue("");
    // Amiga leaves F11 unbound as it ships.
    expect(screen.getAllByText("Unbound")).toHaveLength(2);
    // A strut of two empty lines keeps the row's height, Unbound centred in it.
    expect(screen.getAllByText("Unbound")[0]!.nextElementSibling).toHaveClass(
      "hotkeys-name-strut",
    );
  });

  it("edits the chosen set, not the one in use", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);

    await user.click(rowNamed("CP437"));
    await user.click(field("F1"));
    await user.keyboard("§");

    expect(store.getState().prefs.hotkeyEdits.cp437?.[0]).toBe("§");
    expect(store.activeHotkeySet().bindings[0]).toBe(HOTKEY_SETS[0]!.bindings[0]);
    // Not marked in the list; Reset is how the window says a built-in set differs.
    expect(rowNamed("CP437")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset" })).toBeEnabled();
  });

  it("resets an edited built-in set once confirmed", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);
    const reset = () => screen.getByRole("button", { name: "Reset" });
    expect(reset()).toBeDisabled();

    store.bindHotkey(0, "§");
    expect(reset()).toBeEnabled();
    await user.click(reset());
    const dialog = screen.getByRole("dialog", { name: "Reset Hotkey Set" });
    expect(dialog).toHaveTextContent("Reset “Amiga” to its original keys?");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Reset" }));

    expect(store.activeHotkeySet().bindings).toEqual(HOTKEY_SETS[0]!.bindings);
    expect(store.getState().message).toBe("Reset Amiga");
  });

  it("makes a new blank set under the name given, chosen and in use", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "New…" }));
    const dialog = screen.getByRole("dialog", { name: "New Hotkey Set" });
    expect(dialog).toHaveTextContent("A new blank hotkey set will be created.");
    const name = within(dialog).getByLabelText("Name");
    expect(name).toHaveValue("Untitled");
    await user.clear(name);
    await user.type(name, "Shore{Enter}");

    const prefs = store.getState().prefs;
    expect(prefs.hotkeySets.map((set) => set.name)).toEqual(["Shore"]);
    expect(prefs.activeHotkeySetId).toBe(prefs.hotkeySets[0]!.id);
    expect(legend()).toHaveTextContent("Hotkey Set: Shore");
    expect(field("F1")).toHaveValue("");
    expect(screen.queryByRole("dialog", { name: "New Hotkey Set" })).toBeNull();

    // The next new set is numbered after the first.
    await user.click(screen.getByRole("button", { name: "New…" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Untitled");
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: "New…" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Untitled 2");
  });

  it("renames and deletes only sets of your own", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);
    const rename = () => screen.getByRole("button", { name: "Rename…" });
    const remove = () => screen.getByRole("button", { name: "Delete…" });
    expect(rename()).toBeDisabled();
    expect(remove()).toBeDisabled();

    store.addHotkeySet("Shore");
    await user.click(rowNamed(/^Shore/));
    expect(rename()).toBeEnabled();

    await user.click(rename());
    const name = within(screen.getByRole("dialog", { name: "Rename Hotkey Set" })).getByLabelText(
      "Name",
    );
    await user.clear(name);
    await user.type(name, "Mine{Enter}");
    expect(store.getState().prefs.hotkeySets[0]!.name).toBe("Mine");
    expect(legend()).toHaveTextContent("Hotkey Set: Mine");

    await user.click(remove());
    const dialog = screen.getByRole("dialog", { name: "Delete Hotkey Set" });
    expect(dialog).toHaveTextContent("Delete the hotkey set “Mine”? This cannot be undone.");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(store.getState().prefs.hotkeySets).toEqual([]);
    // The selection falls back to the set in use, which is the default again.
    expect(legend()).toHaveTextContent(`Hotkey Set: ${HOTKEY_SETS[0]!.name}`);
  });

  it("saves an edited built-in set as one of your own, and puts the built-in back", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);
    store.bindHotkey(0, "§");

    await user.click(screen.getByRole("button", { name: "Save As…" }));
    const dialog = screen.getByRole("dialog", { name: "Save Hotkey Set As" });
    const name = within(dialog).getByLabelText("Name");
    expect(name).toHaveValue(`${HOTKEY_SETS[0]!.name} copy`);
    await user.clear(name);
    await user.type(name, "Mine{Enter}");

    const prefs = store.getState().prefs;
    expect(prefs.hotkeySets.map((set) => [set.name, set.bindings[0]])).toEqual([["Mine", "§"]]);
    expect(prefs.hotkeyEdits).toEqual({});
    expect(prefs.activeHotkeySetId).toBe(prefs.hotkeySets[0]!.id);
    expect(legend()).toHaveTextContent("Hotkey Set: Mine");
    expect(rowNamed(HOTKEY_SETS[0]!.name)).toBeInTheDocument();
    expect(store.getState().message).toBe("Saved hotkey set Mine");
  });

  it("puts the chosen set on the bar with Use, which is greyed for the one in use", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);
    const use = () => screen.getByRole("button", { name: "Use" });
    expect(use()).toBeDisabled();
    expect(use()).toHaveAttribute("title", "This hotkey set is already in use");

    await user.click(rowNamed("Dingbats"));
    expect(use()).toBeEnabled();
    await user.click(use());

    expect(store.getState().prefs.activeHotkeySetId).toBe("dingbats");
    expect(use()).toBeDisabled();
  });

  it("binds the current character from a field's right-click menu", async () => {
    const { store, user } = renderUI(<HotkeysWindow onClose={() => {}} />);
    store.setBrushChar("§");
    await user.click(rowNamed("CP437"));

    await user.pointer({ keys: "[MouseRight]", target: field("F2") });
    await user.click(screen.getByRole("menuitem", { name: /^Bind “§”/ }));

    expect(store.getState().prefs.hotkeyEdits.cp437?.[1]).toBe("§");
    expect(field("F2")).toHaveValue("§");
  });

  it("closes from Close", async () => {
    const onClose = vi.fn();
    const { user } = renderUI(<HotkeysWindow onClose={onClose} />);

    // The title bar's close and the button at the foot both close it.
    await user.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);

    expect(onClose).toHaveBeenCalled();
  });
});
