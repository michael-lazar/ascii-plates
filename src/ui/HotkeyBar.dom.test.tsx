import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { HOTKEY_KEYS, HOTKEY_SETS } from "@/core/hotkeys";
import { drawAnywhere, renderUI } from "@/test/utils";
import { CANVAS_ENTRY_ATTR } from "@/ui/dom";
import { HotkeyBar } from "@/ui/HotkeyBar";

/** The F-key button, named for its key. */
function hotkey(key: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${key}, `) });
}

type User = ReturnType<typeof renderUI>["user"];

async function rightClick(user: User, element: HTMLElement): Promise<void> {
  await user.pointer({ keys: "[MouseRight]", target: element });
}

// Art is confined to the border interior; these tests are about
// other things, so they draw on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

describe("HotkeyBar", () => {
  it("shows one button per function key, in banks of four", () => {
    const { container } = renderUI(<HotkeyBar />);
    for (const key of HOTKEY_KEYS) expect(hotkey(key)).toBeInTheDocument();

    const banks = [...container.querySelectorAll(".hotkey-bank")];
    expect(banks.map((bank) => bank.querySelectorAll(".hotkey").length)).toEqual([4, 4, 4]);
  });

  it("shows the active set's bindings, and no cell on an unbound key", () => {
    const { store } = renderUI(<HotkeyBar />);
    // Set as text, so the binding reads as itself.
    store.setFont({ blocks: "font" });
    const first = HOTKEY_SETS[0]!;

    expect(hotkey("F1")).toHaveTextContent(first.bindings[0]!);
    expect(hotkey("F2")).toHaveTextContent(first.bindings[1]!);

    store.bindHotkey(0, "");
    expect(hotkey("F1").querySelector(".hotkey-glyph")).toBeEmptyDOMElement();
    expect(hotkey("F1").querySelector(".hotkey-glyph")).toHaveClass("is-empty");
  });

  it("marks a wide character's cell as two columns", () => {
    const { store } = renderUI(<HotkeyBar />);
    store.bindHotkey(0, "🌊");

    expect(hotkey("F1").querySelector(".hotkey-glyph")).toHaveClass("is-wide");
    store.setActiveHotkeySet("cp437");
    expect(hotkey("F1").querySelector(".hotkey-glyph")).not.toHaveClass("is-wide");
  });

  it("draws a block element as the canvas does when the document fills the cell", () => {
    const { store } = renderUI(<HotkeyBar />);
    store.setActiveHotkeySet("cp437");
    expect(store.getState().plate.font.blocks).toBe("app");

    // Full block: one rectangle over the whole cell. Light shade: a dot pattern.
    expect(hotkey("F4").querySelector(".hotkey-glyph svg rect")).toHaveAttribute("height", "16");
    expect(hotkey("F1").querySelector(".hotkey-glyph svg pattern")).not.toBeNull();
    expect(hotkey("F4")).not.toHaveTextContent("█");

    store.setFont({ blocks: "font" });
    expect(hotkey("F4").querySelector("svg")).toBeNull();
    expect(hotkey("F4")).toHaveTextContent("█");
  });

  it("types the character in the Text tool when a key is clicked", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const binding = HOTKEY_SETS[0]!.bindings[0]!;

    store.setTool("type");
    const { x, y } = store.getState().cursor;
    await user.click(hotkey("F1"));
    expect(store.getState().tool).toBe("type");
    expect(store.cellAt(x, y).char).toBe(binding);
  });

  it("picks the character when a key is clicked, as the Characters panel does", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    const binding = HOTKEY_SETS[0]!.bindings[0]!;

    // A tool that does not draw with the brush's character hands over to the brush.
    store.setTool("erase");
    await user.click(hotkey("F1"));
    expect(store.getState().brush.char).toBe(binding);
    expect(store.getState().tool).toBe("brush");

    // One that does keeps its place.
    store.setTool("line");
    await user.click(hotkey("F2"));
    expect(store.getState().brush.char).toBe(HOTKEY_SETS[0]!.bindings[1]);
    expect(store.getState().tool).toBe("line");
  });

  it("does nothing when an unbound key is clicked", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setTool("type");
    store.setBrushChar("§");
    store.bindHotkey(0, "");

    await user.click(hotkey("F1"));

    expect(store.getState().brush.char).toBe("§");
    expect(store.getState().tool).toBe("type");
  });

  it("binds the current character on shift-click, keeping the edit as a built-in set's", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setBrushChar("§");

    await user.keyboard("{Shift>}");
    await user.click(hotkey("F4"));
    await user.keyboard("{/Shift}");

    expect(store.activeHotkeySet().bindings[3]).toBe("§");
    expect(hotkey("F4")).toHaveTextContent("§");
    expect(store.getState().message).toBe("Bound § to F4");
    // Only the edits are kept; the built-in set itself never changes.
    expect(store.getState().prefs.hotkeySets).toEqual([]);
    expect(HOTKEY_SETS[0]!.bindings[3]).not.toBe("§");

    // One entry in the list, under its own name, not marked and not listed a second time.
    const select = screen.getByLabelText("Hotkey set");
    expect(select).toHaveDisplayValue(HOTKEY_SETS[0]!.name);
    expect(within(select).getAllByRole("option")).toHaveLength(HOTKEY_SETS.length);

    // The edit is kept while another set is in use.
    await user.selectOptions(select, HOTKEY_SETS[1]!.id);
    expect(store.getState().prefs.hotkeyEdits[HOTKEY_SETS[0]!.id]?.[3]).toBe("§");
    expect(select).toHaveDisplayValue(HOTKEY_SETS[1]!.name);
  });

  it("clears a binding on alt-click", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await user.keyboard("{Alt>}");
    await user.click(hotkey("F1"));
    await user.keyboard("{/Alt}");

    expect(store.activeHotkeySet().bindings[0]).toBe("");
    expect(store.getState().message).toBe("Cleared F1");
    expect(hotkey("F1").getAttribute("title")).toContain("F1 is unbound");
  });

  it("names the character in a key's tooltip, then what a click and a right-click do", () => {
    const { store } = renderUI(<HotkeyBar />);

    // The catalogue's names may not have arrived; the code point always has.
    expect(hotkey("F1").getAttribute("title")).toMatch(
      /U\+00AF(\n.+| · .+)?\n\nClick to use the character\. Right-click to edit\.$/,
    );

    store.bindHotkey(0, "");
    expect(hotkey("F1").getAttribute("title")).toBe(
      "F1 is unbound\n\nRight-click to bind the current character.",
    );
  });

  it("switches between sets", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await user.selectOptions(screen.getByLabelText("Hotkey set"), HOTKEY_SETS[1]!.id);

    expect(store.getState().prefs.activeHotkeySetId).toBe(HOTKEY_SETS[1]!.id);
    // CP437's first key is a light shade, drawn rather than written.
    expect(hotkey("F1")).toHaveAccessibleName(`F1, ${HOTKEY_SETS[1]!.bindings[0]}`);
  });

  it("lists the built-in sets apart from your own", () => {
    const { store } = renderUI(<HotkeyBar />);
    const select = () => screen.getByLabelText("Hotkey set");
    const group = (name: string) => within(select()).queryByRole("group", { name });

    expect(within(group("Built-in")!).getAllByRole("option")).toHaveLength(HOTKEY_SETS.length);
    expect(group("Saved")).toBeNull();

    store.addHotkeySet("Shore");

    expect(
      within(group("Saved")!)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Shore"]);
  });

  it("binds or clears a key from its right-click menu, which names the modifiers", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setBrushChar("§");

    await rightClick(user, hotkey("F3"));
    const menu = screen.getByRole("menu", { name: "F3 menu" });
    expect(within(menu).getByRole("menuitem", { name: /^Bind “§”/ })).toHaveTextContent(
      "Shift-click",
    );
    expect(within(menu).getByRole("menuitem", { name: /^Clear F3/ })).toHaveTextContent(
      "Alt-click",
    );
    await user.click(within(menu).getByRole("menuitem", { name: /^Bind “§”/ }));

    expect(store.activeHotkeySet().bindings[2]).toBe("§");
    expect(screen.queryByRole("menu")).toBeNull();

    // Bind is greyed once the key holds the character; Clear once it is empty.
    await rightClick(user, hotkey("F3"));
    expect(screen.getByRole("menuitem", { name: /^Bind “§”/ })).toBeDisabled();
    await user.click(screen.getByRole("menuitem", { name: /^Clear F3/ }));
    expect(store.activeHotkeySet().bindings[2]).toBe("");

    await rightClick(user, hotkey("F3"));
    expect(screen.getByRole("menuitem", { name: /^Clear F3/ })).toBeDisabled();
  });

  it("closes the key menu on Escape or a press elsewhere", async () => {
    const { user } = renderUI(<HotkeyBar />);

    await rightClick(user, hotkey("F5"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();

    await rightClick(user, hotkey("F5"));
    await user.click(hotkey("F1"));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("keeps the focus on the item it is on when the store changes", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await rightClick(user, hotkey("F1"));
    const items = screen.getAllByRole("menuitem").filter((item) => !item.hasAttribute("disabled"));
    const last = items[items.length - 1]!;
    last.focus();
    act(() => {
      store.setMessage("Something else changed");
    });

    expect(document.activeElement).toBe(last);
  });

  it("gives the focus to the canvas when the menu closes with it, and to the key from the keyboard", async () => {
    const { user } = renderUI(
      <>
        <input aria-label="Canvas entry" {...{ [CANVAS_ENTRY_ATTR]: "" }} />
        <HotkeyBar />
      </>,
    );
    const entry = screen.getByLabelText("Canvas entry");
    entry.focus();

    await rightClick(user, hotkey("F2"));
    expect(screen.getByRole("menu")).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(entry);

    hotkey("F2").focus();
    fireEvent.keyDown(hotkey("F2"), { key: "ContextMenu" });
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(hotkey("F2"));
  });

  it("opens the Hotkey Editor from Edit… and from a key's menu", async () => {
    const { store, user } = renderUI(<HotkeyBar />);

    await user.click(screen.getByRole("button", { name: "Edit…" }));
    expect(store.getState().hotkeysOpen).toBe(true);

    store.closeHotkeys();
    await rightClick(user, hotkey("F1"));
    await user.click(screen.getByRole("menuitem", { name: "Hotkey Editor…" }));
    expect(store.getState().hotkeysOpen).toBe(true);
  });

  it("keeps one character on a key, the first of a longer one", async () => {
    const { store, user } = renderUI(<HotkeyBar />);
    store.setBrushChar("AB");

    await user.keyboard("{Shift>}");
    await user.click(hotkey("F1"));
    await user.keyboard("{/Shift}");

    expect(store.activeHotkeySet().bindings[0]).toBe("A");
    expect(hotkey("F1")).toHaveTextContent("A");
  });
});
