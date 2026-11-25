import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { getTheme, userThemeId } from "@/core/themes";
import { renderUI } from "@/test/utils";
import { ThemesWindow } from "@/ui/ThemesWindow";

const vga = getTheme("vga");
const KEYS = ["black", "red", "green", "yellow", "blue", "purple", "cyan", "white"];
const ALL_KEYS = [...KEYS, ...KEYS.map((key) => `bright${key[0]!.toUpperCase()}${key.slice(1)}`)];

/** VGA as a Windows Terminal scheme under a name; undefined leaves a key out. */
const scheme = (name: string, overrides: Record<string, string | undefined> = {}) =>
  JSON.stringify({
    name,
    foreground: "#aaaaaa",
    background: "#282a36",
    ...Object.fromEntries(ALL_KEYS.map((key, slot) => [key, vga.palette[slot]])),
    ...overrides,
  });

const RETRO = {
  name: "Retro",
  palette: [...vga.palette],
  foreground: "#aaaaaa",
  background: "#282a36",
};

/** The window, which is the first dialog named Themes; the second is its question on closing. */
const themes = () => screen.getAllByRole("dialog", { name: "Themes" })[0]!;
const inThemes = () => within(themes());
const row = (name: RegExp) => inThemes().getByRole("option", { name });
const button = (name: string) => inThemes().getByRole("button", { name });
/** The footer's Close, not the title bar's close box. */
const close = () => inThemes().getAllByRole("button", { name: "Close" }).at(-1)!;

/** Paste with the keys, from a row of the list, as anywhere in the window. */
async function pasteInWindow(user: UserEvent): Promise<void> {
  row(/^Ink/).focus();
  await user.keyboard("{Control>}v{/Control}");
}

/** Open the colour window on a well and choose a colour by its hex. */
async function chooseColor(user: UserEvent, well: string, hex: string): Promise<void> {
  await user.dblClick(button(well));
  const color = within(screen.getByRole("dialog", { name: "Color" }));
  const field = color.getByLabelText("Hex");
  await user.clear(field);
  await user.type(field, hex);
  await user.click(color.getByRole("button", { name: "OK" }));
}

describe("ThemesWindow", () => {
  it("opens on the theme the document uses, selected in its place", () => {
    renderUI(<ThemesWindow onClose={() => {}} />);

    expect(row(/^Ink/)).toHaveAttribute("aria-selected", "true");
    expect(row(/^Ink/)).toHaveTextContent("in use");
    expect(themes().querySelector(".themes-foot")).toHaveTextContent(/^In use/);
    expect(row(/^VGA/)).toHaveAttribute("aria-selected", "false");
    expect(themes()).toHaveTextContent("No saved themes yet");
  });

  it("greys out what the theme in use, a built-in one, cannot do", () => {
    renderUI(<ThemesWindow onClose={() => {}} />);

    expect(button("Save")).toBeDisabled();
    expect(button("Reset")).toBeDisabled();
    expect(button("Rename")).toBeDisabled();
    expect(button("Delete…")).toBeDisabled();
    expect(button("Use Theme")).toBeDisabled();
    expect(button("Clone")).toBeEnabled();
    expect(button("Export…")).toBeEnabled();
  });

  it("changes the theme in use in the document, as an undo step", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    const before = store.getState().plate.palette[4];

    await chooseColor(user, "Blue", "3366ff");

    expect(store.getState().plate.palette[4]).toBe("#3366ff");
    expect(row(/^Ink · edited · in use/)).toBeInTheDocument();
    expect(button("Blue, edited")).toHaveAttribute("title", "Blue (edited)");
    store.undo();
    expect(store.getState().plate.palette[4]).toBe(before);
  });

  it("holds a change to another theme until it is used", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    const before = store.getState().plate;

    await user.click(row(/^VGA/));
    await chooseColor(user, "Blue", "3366ff");

    expect(store.getState().plate).toBe(before);
    expect(row(/^VGA · edited/)).toBeInTheDocument();
    expect(themes().querySelector(".themes-foot")).toHaveTextContent(/^Edited/);
    await user.click(button("Use Theme"));
    expect(store.getState().plate.themeId).toBe("vga");
    expect(store.getState().plate.palette[4]).toBe("#3366ff");
  });

  it("uses a theme on a double-click", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);

    await user.dblClick(row(/^CGA/));

    expect(store.getState().plate.themeId).toBe("cga");
    expect(row(/^CGA/)).toHaveTextContent("in use");
  });

  it("puts a held change back with Reset", async () => {
    const { user } = renderUI(<ThemesWindow onClose={() => {}} />);

    await user.click(row(/^VGA/));
    await chooseColor(user, "Default background", "102030");
    expect(row(/^VGA · edited/)).toBeInTheDocument();
    await user.click(button("Reset"));

    expect(inThemes().queryByRole("option", { name: /^VGA · edited/ })).toBeNull();
  });

  it("saves changes over a saved theme", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    store.addTheme(RETRO, "Retro");

    await user.click(row(/^Retro/));
    await chooseColor(user, "Blue", "3366ff");
    await user.click(button("Save"));

    expect(store.getState().prefs.themes[0]!.palette[4]).toBe("#3366ff");
    expect(row(/^Retro$/)).toBeInTheDocument();
  });

  it("asks on closing only while a change is held", async () => {
    const onClose = vi.fn();
    const { user } = renderUI(<ThemesWindow onClose={onClose} />);

    await user.click(row(/^VGA/));
    await chooseColor(user, "Blue", "3366ff");
    await user.click(close());
    const question = screen.getAllByRole("dialog", { name: "Themes" })[1]!;
    expect(question).toHaveTextContent("Save the changes to “VGA” before closing?");
    await user.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(button("Reset"));
    await user.click(close());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes without saving on Don't Save", async () => {
    const onClose = vi.fn();
    const { store, user } = renderUI(<ThemesWindow onClose={onClose} />);
    store.addTheme(RETRO, "Retro");

    await user.click(row(/^Retro/));
    await chooseColor(user, "Blue", "3366ff");
    await user.click(close());
    await user.click(screen.getByRole("button", { name: "Don't Save" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(store.getState().prefs.themes[0]!.palette[4]).toBe(vga.palette[4]);
  });

  it("renames a saved theme, and says why a name is refused", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    store.addTheme(RETRO, "Retro");

    await user.click(row(/^Retro/));
    expect(inThemes().queryByLabelText("Theme name")).toBeNull();
    await user.click(button("Rename"));
    const field = inThemes().getByLabelText("Theme name");
    await user.clear(field);
    await user.type(field, "Monokai{Enter}");
    expect(themes()).toHaveTextContent("Monokai is a built-in theme. Choose another name.");
    expect(store.getState().prefs.themes[0]!.name).toBe("Retro");

    await user.clear(inThemes().getByLabelText("Theme name"));
    await user.type(inThemes().getByLabelText("Theme name"), "Night{Enter}");
    expect(store.getState().prefs.themes[0]!.name).toBe("Night");
    expect(row(/^Night/)).toHaveAttribute("aria-selected", "true");
    expect(inThemes().queryByLabelText("Theme name")).toBeNull();
  });

  it("renames the selected theme on F2 in the list", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    store.addTheme(RETRO, "Retro");

    await user.click(row(/^Retro/));
    await user.keyboard("{F2}");
    await user.keyboard("{Control>}a{/Control}Night{Enter}");

    expect(store.getState().prefs.themes[0]!.name).toBe("Night");
  });

  it("saves a copy with its name ready to type, and moves the document to it", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);

    await user.click(button("Clone"));

    expect(store.getState().prefs.themes.map((t) => t.name)).toEqual(["Ink copy"]);
    expect(store.getState().plate.themeId).toBe(userThemeId("Ink copy"));
    const field = inThemes().getByLabelText("Theme name") as HTMLInputElement;
    expect(field).toHaveFocus();
    expect(field.value).toBe("Ink copy");
  });

  it("deletes a saved theme after asking", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    store.addTheme(RETRO, "Retro");

    await user.click(row(/^Retro/));
    await user.click(button("Delete…"));
    const question = screen.getByRole("dialog", { name: "Delete Theme" });
    expect(question).toHaveTextContent("Delete “Retro”? This cannot be undone.");
    await user.click(within(question).getByRole("button", { name: "Delete" }));

    expect(store.getState().prefs.themes).toEqual([]);
    expect(store.getState().message).toBe("Deleted theme Retro");
  });

  it("imports a file into the list without using it, its name ready to change", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);

    const file = new File([scheme("Dusk")], "dusk.json", { type: "application/json" });
    await user.upload(screen.getByTestId("themes-file"), file);

    expect(store.getState().prefs.themes.map((t) => t.name)).toEqual(["Dusk"]);
    expect(store.getState().plate.themeId).toBe("ink");
    expect(row(/^Dusk/)).toHaveAttribute("aria-selected", "true");
    expect(inThemes().getByLabelText("Theme name")).toHaveFocus();
  });

  it("imports what is pasted in the window, and says why a scheme cannot be read", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);

    await navigator.clipboard.writeText(scheme("Broken", { blue: undefined }));
    await pasteInWindow(user);
    // The clipboard is read asynchronously.
    const problem = await screen.findByRole("dialog", { name: "Import Theme" });
    expect(problem).toHaveTextContent("There is no color for Blue (blue).");
    await user.click(within(problem).getByRole("button", { name: "OK" }));
    expect(store.getState().prefs.themes).toEqual([]);

    await navigator.clipboard.writeText(scheme("Dusk"));
    await pasteInWindow(user);
    await waitFor(() => {
      expect(store.getState().prefs.themes.map((t) => t.name)).toEqual(["Dusk"]);
    });
  });

  it("numbers an imported theme whose name is taken", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    store.addTheme(RETRO, "Dusk");

    await navigator.clipboard.writeText(scheme("Dusk"));
    await pasteInWindow(user);

    await waitFor(() => {
      expect(store.getState().prefs.themes.map((t) => t.name)).toEqual(["Dusk", "Dusk 2"]);
    });
  });

  it("leaves the name field's own paste alone", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);
    store.addTheme(RETRO, "Retro");

    await navigator.clipboard.writeText(scheme("Dusk"));
    await user.click(row(/^Retro/));
    await user.click(button("Rename"));
    await user.keyboard("{Control>}v{/Control}");

    expect(store.getState().prefs.themes.map((t) => t.name)).toEqual(["Retro"]);
  });

  it("copies the scheme from the JSON tab", async () => {
    const { store, user } = renderUI(<ThemesWindow onClose={() => {}} />);

    await user.click(row(/^VGA/));
    expect(inThemes().queryByRole("button", { name: "Copy" })).toBeNull();
    await user.click(button("JSON"));
    await user.click(button("Copy"));

    await waitFor(() => {
      expect(store.getState().message).toBe("Copied");
    });
    expect(JSON.parse(await navigator.clipboard.readText())).toMatchObject({ name: "VGA" });
  });

  it("shows the scheme as it exports on the JSON tab", async () => {
    const { user } = renderUI(<ThemesWindow onClose={() => {}} />);

    await user.click(row(/^VGA/));
    await user.click(button("JSON"));

    const json = JSON.parse(themes().querySelector(".themes-json")!.textContent!) as Record<
      string,
      string
    >;
    expect(json).toMatchObject({ name: "VGA", foreground: "#aaaaaa", brightBlue: vga.palette[12] });
  });
});
