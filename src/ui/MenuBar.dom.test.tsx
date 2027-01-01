import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { rectSelection } from "@/core/selection";
import { attrDef } from "@/state/types";
import { drawAnywhere, renderUI } from "@/test/utils";
import { APP_MARK, APP_NAME_PLAIN, HOMEPAGE_LABEL, HOMEPAGE_URL } from "@/ui/brand";
import { type MenuActions, MenuBar } from "@/ui/MenuBar";
import { version } from "../../package.json";

function stubActions(): MenuActions {
  return {
    newDocument: vi.fn(),
    open: vi.fn(),
    openHere: vi.fn(),
    openReference: vi.fn(),
    save: vi.fn(),
    saveAs: vi.fn(),
    exportText: vi.fn(),
    exportPng: vi.fn(),
    copy: vi.fn(),
    cut: vi.fn(),
    paste: vi.fn(),
    revert: vi.fn(),
    showCanvasSize: vi.fn(),
    showReplaceDefaults: vi.fn(),
    renameLayer: vi.fn(),
    renameDocument: vi.fn(),
    showSettings: vi.fn(),
    showAbout: vi.fn(),
  };
}

function setup() {
  const actions = stubActions();
  const result = renderUI(<MenuBar actions={actions} />);
  drawAnywhere();
  return { actions, ...result };
}

const MENUS = ["File", "Edit", "Document", "Layer", "Colors", "View", "Help"];

/**
 * A menu item by its label alone.
 * The accessible name also carries the shortcut, so "Save" would otherwise
 * be ambiguous with "Save As…" and would not match on its own.
 */
function item(label: string): HTMLElement {
  // Switches are checkbox items, choices radio items; everything else is plain.
  const found = [
    ...screen.queryAllByRole("menuitem"),
    ...screen.queryAllByRole("menuitemcheckbox"),
    ...screen.queryAllByRole("menuitemradio"),
  ].find((element) => element.querySelector("span")?.textContent === label);
  if (!found) throw new Error(`no menu item labelled ${label}`);
  return found;
}

/** Open a menu, then one of its submenus, as the pointer does. */
async function openSub(
  user: ReturnType<typeof setup>["user"],
  menu: string,
  submenu: string,
): Promise<void> {
  await user.click(screen.getByRole("button", { name: menu }));
  await user.hover(item(submenu));
}

describe("MenuBar", () => {
  it("shows every top-level menu", () => {
    setup();
    for (const name of MENUS) {
      expect(screen.getByRole("button", { name, expanded: false })).toBeInTheDocument();
    }
  });

  it("opens a submenu with one tap of a finger", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "View" }));

    // A tap is the pointer entering and the click, together.
    const zoom = item("Zoom Level");
    fireEvent.pointerOver(zoom, { pointerType: "touch" });
    fireEvent.click(zoom, { detail: 1 });

    expect(zoom).toHaveAttribute("aria-expanded", "true");
  });

  it("opens with the fish in bold, a menu holding About, Settings and the homepage", async () => {
    const { user, actions } = setup();
    const name = screen.getByRole("button", { name: APP_NAME_PLAIN });
    expect(name.className).toContain("menubar-name");
    expect(name.textContent).toBe(APP_MARK);
    expect(name.parentElement).toBe(document.querySelector(".menubar")?.firstElementChild);

    await user.click(name);
    expect(
      [...screen.getAllByRole("menuitem")].map(
        (element) => element.querySelector("span")?.textContent,
      ),
    ).toEqual([`About ${APP_NAME_PLAIN}`, "Settings…", HOMEPAGE_LABEL]);

    await user.click(item("Settings…"));
    expect(actions.showSettings).toHaveBeenCalled();

    await user.click(name);
    await user.click(item(`About ${APP_NAME_PLAIN}`));
    expect(actions.showAbout).toHaveBeenCalled();
  });

  it("links home to ascii.mozz.us in a new tab, and closes the menu", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: APP_NAME_PLAIN }));
    const link = item(HOMEPAGE_LABEL);
    expect(link.tagName).toBe("A");
    expect(link).toHaveAttribute("href", HOMEPAGE_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener");

    // jsdom does not navigate; the click only has to close the menu.
    link.addEventListener("click", (event) => event.preventDefault());
    await user.click(link);
    expect(document.querySelector(".menu")).toBeNull();
  });

  it("names the document after the titles, with an asterisk for unsaved changes", () => {
    const { store } = setup();
    const title = document.querySelector(".menubar-title") as HTMLElement;
    expect(title.textContent).toBe("Untitled");

    store.set({ dirty: true });
    expect(title.textContent).toBe("Untitled*");

    store.markSaved("harbor.plate", null);
    expect(title.textContent).toBe("harbor.plate");
  });

  it("shows the keys a browser leaves to the page, and none for zoom", async () => {
    const { user } = setup();
    const shortcut = (label: string) => item(label).querySelector(".menu-shortcut")?.textContent;

    await user.click(screen.getByRole("button", { name: "File" }));
    expect(shortcut("New")).toBe("Ctrl+Alt+N");
    expect(shortcut("Download")).toBe("Ctrl+S");
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "View" }));
    expect(shortcut("Zoom In")).toBeUndefined();
    expect(shortcut("Fit to Window")).toBe("Ctrl+Alt+9");
  });

  it("opens a menu and closes it again on a second click", async () => {
    const { user } = setup();
    const file = screen.getByRole("button", { name: "File" });

    await user.click(file);
    expect(file).toHaveAttribute("aria-expanded", "true");
    expect(item("New")).toBeInTheDocument();

    await user.click(file);
    expect(file).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("only ever has one menu open", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(screen.getAllByRole("menu")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "File" })).toHaveAttribute("aria-expanded", "false");
  });

  it("moves between menus on hover once one is open", async () => {
    const { user } = setup();

    // Hovering with nothing open must not open anything.
    await user.hover(screen.getByRole("button", { name: "Edit" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.hover(screen.getByRole("button", { name: "View" }));
    expect(screen.getByRole("button", { name: "View" })).toHaveAttribute("aria-expanded", "true");
  });

  it("closes on Escape", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "File" }));

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes when a click lands outside the bar", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "File" }));

    await user.click(document.body);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("runs the file actions and closes the menu", async () => {
    const { user, actions } = setup();

    for (const [label, action] of [
      ["New", actions.newDocument],
      ["Open…", actions.open],
      // Where the browser can only download: jsdom has no file pickers.
      ["Download", actions.save],
    ] as const) {
      await user.click(screen.getByRole("button", { name: "File" }));
      await user.click(item(label));
      expect(action).toHaveBeenCalled();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    }
  });

  it("offers Save, Save As and Revert where the browser can save in place", async () => {
    Object.assign(window, { showOpenFilePicker: vi.fn(), showSaveFilePicker: vi.fn() });
    try {
      const { user, actions } = setup();

      await user.click(screen.getByRole("button", { name: "File" }));
      expect(screen.queryByRole("menuitem", { name: /^Download/ })).toBeNull();
      expect(item("Revert to Saved")).toBeDisabled();
      await user.click(item("Save As…"));
      expect(actions.saveAs).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(window, "showOpenFilePicker");
      Reflect.deleteProperty(window, "showSaveFilePicker");
    }
  });

  it("passes the format through to the text exports", async () => {
    const { user, actions } = setup();

    await openSub(user, "File", "Export");
    await user.click(item("Plain Text…"));
    expect(actions.exportText).toHaveBeenCalledWith("txt");

    await openSub(user, "File", "Export");
    await user.click(item("ANSI…"));
    expect(actions.exportText).toHaveBeenCalledWith("ans");
  });

  it("passes the scale through to the PNG exports", async () => {
    const { user, actions } = setup();

    await openSub(user, "File", "Export");
    await user.click(item("PNG 2×…"));

    expect(actions.exportPng).toHaveBeenCalledWith(2);
  });

  it("names the PNG exports Animated once something blinks", async () => {
    const { user, store, actions } = setup();

    store.setCursor(0, 0);
    store.toggleAttr(attrDef("blink"));
    store.typeGrapheme("x");

    await openSub(user, "File", "Export");
    await user.click(item("Animated PNG 2×…"));
    expect(actions.exportPng).toHaveBeenCalledWith(2);
  });

  it("disables undo and redo until there is history", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(item("Undo")).toBeDisabled();
    expect(item("Redo")).toBeDisabled();

    await user.keyboard("{Escape}");
    store.setCursor(0, 0);
    store.typeText("A");

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(item("Undo Type text")).toBeEnabled();
  });

  it("undoes and redoes an edit, naming it", async () => {
    const { user, store } = setup();
    store.setCursor(0, 0);
    store.typeText("A");

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(item("Undo Type text"));
    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("");

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(item("Undo")).toBeDisabled();
    await user.click(item("Redo Type text"));
    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("A");
  });

  it("marks the active paste mode and switches it", async () => {
    const { user, store } = setup();

    await openSub(user, "Edit", "Paste Mode");
    expect(item("Transparent")).toHaveAttribute("aria-checked", "true");
    expect(item("Over")).toHaveAttribute("aria-checked", "false");

    await user.click(item("Over"));
    expect(store.getState().prefs.pasteMode).toBe("over");

    await openSub(user, "Edit", "Paste Mode");
    expect(item("Over")).toHaveAttribute("aria-checked", "true");
    expect(item("Transparent")).toHaveAttribute("aria-checked", "false");
  });

  it("does not offer Revert to Saved where the browser can only download", async () => {
    const { user, store } = setup();

    store.set({ filePath: "/tmp/a.plate", dirty: true });
    await user.click(screen.getByRole("button", { name: "File" }));
    expect(screen.queryByRole("menuitem", { name: /Revert to Saved/ })).toBeNull();
  });

  it("enables Crop to Selection only while there is a selection", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Document" }));
    expect(item("Crop to Selection")).toBeDisabled();
    await user.keyboard("{Escape}");

    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 3, height: 3 }, width, height));

    await user.click(screen.getByRole("button", { name: "Document" }));
    await user.click(item("Crop to Selection"));
    expect(store.getState().plate).toMatchObject({ width: 3, height: 3 });
  });

  it("selects the whole plate", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(item("Select All"));

    expect(store.getState().selection).not.toBeNull();
  });

  it("has no Apply Crop: that is the crop tool's Enter and its Apply button", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Document" }));

    expect(screen.queryByRole("menuitem", { name: /Apply Crop/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Toggle Border" })).not.toBeInTheDocument();
  });

  it("opens the canvas size dialog from the Document menu", async () => {
    const { user, actions } = setup();

    await user.click(screen.getByRole("button", { name: "Document" }));
    await user.click(item("Canvas Size…"));

    expect(actions.showCanvasSize).toHaveBeenCalledOnce();
  });

  it("switches the frame from the Document menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Document" }));
    expect(item("Use Frame")).toHaveAttribute("aria-checked", "false");
    await user.click(item("Use Frame"));
    expect(store.getState().plate.frame.enabled).toBe(true);

    await user.click(screen.getByRole("button", { name: "Document" }));
    expect(item("Use Frame")).toHaveAttribute("aria-checked", "true");
    // Masking it is the Frame panel's.
    expect(screen.queryByRole("menuitemcheckbox", { name: /Mask the Frame/ })).toBeNull();
  });

  it("moves a layer up and down from the Layer menu, disabling the ends", async () => {
    const { user, store } = setup();
    store.addLayer();
    const upper = store.getState().plate.activeLayerId;

    await user.click(screen.getByRole("button", { name: "Layer" }));
    expect(item("Move Layer Up")).toBeDisabled();
    await user.click(item("Move Layer Down"));
    expect(store.getState().plate.layers[0]!.id).toBe(upper);

    await user.click(screen.getByRole("button", { name: "Layer" }));
    expect(item("Move Layer Down")).toBeDisabled();
    await user.click(item("Move Layer Up"));
    expect(store.getState().plate.layers[1]!.id).toBe(upper);
  });

  it("works the mask from the Layer menu", async () => {
    const { user, store } = setup();
    const { width, height, activeLayerId } = store.getState().plate;

    await openSub(user, "Layer", "Mask");
    expect(item("From Selection")).toBeDisabled();
    expect(item("Invert Mask")).toBeDisabled();
    await user.keyboard("{Escape}{Escape}");

    store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 2 }, width, height));
    await openSub(user, "Layer", "Mask");
    await user.click(item("From Selection"));
    const layer = () => store.getState().plate.layers.find((l) => l.id === activeLayerId)!;
    expect(layer().mask).not.toBeNull();

    await openSub(user, "Layer", "Mask");
    await user.click(item("Clear Mask"));
    expect(layer().mask).toBeNull();
  });

  it("renames, shows and hides the active layer from the Layer menu", async () => {
    const { user, store, actions } = setup();
    const { activeLayerId } = store.getState().plate;
    const layer = () => store.getState().plate.layers.find((l) => l.id === activeLayerId)!;

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(item("Rename Layer…"));
    expect(actions.renameLayer).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Layer" }));
    expect(item("Show Layer")).toHaveAttribute("aria-checked", "true");
    await user.click(item("Show Layer"));
    expect(layer().visible).toBe(false);
  });

  it("switches the active layer's mask from the Layer menu", async () => {
    const { user, store } = setup();
    const { width, height, activeLayerId } = store.getState().plate;
    const layer = () => store.getState().plate.layers.find((l) => l.id === activeLayerId)!;

    await openSub(user, "Layer", "Mask");
    expect(item("Use Mask")).toBeDisabled();
    await user.keyboard("{Escape}{Escape}");

    store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 2 }, width, height));
    store.maskFromSelection(activeLayerId);
    await openSub(user, "Layer", "Mask");
    expect(item("Use Mask")).toHaveAttribute("aria-checked", "true");
    await user.click(item("Use Mask"));
    expect(layer().maskEnabled).toBe(false);
  });

  it("opens the Font Browser from the Document menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Document" }));
    await user.click(item("Font Browser…"));

    expect(store.getState().fontsOpen).toBe(true);
  });

  it("opens the Theme Editor from the Colors menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Colors" }));
    await user.click(item("Theme Editor…"));

    expect(store.getState().themesOpen).toBe(true);
  });

  it("shows and hides the Background from the Layer menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Layer" }));
    expect(item("Show Background")).toHaveAttribute("aria-checked", "true");
    await user.click(item("Show Background"));

    expect(store.getState().plate.backgroundVisible).toBe(false);
  });

  it("manages layers from the Layer menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(item("New Layer"));
    expect(store.getState().plate.layers).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(item("Duplicate Layer"));
    expect(store.getState().plate.layers).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(item("Delete Layer"));
    expect(store.getState().plate.layers).toHaveLength(2);
  });

  it("will not delete the only layer", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Layer" }));

    expect(item("Delete Layer")).toBeDisabled();
  });

  it("zooms from the View menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(item("Zoom In"));
    expect(store.getState().viewport.zoom).toBeCloseTo(1.25);

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(item("Actual Size"));
    expect(store.getState().viewport.zoom).toBe(1);
  });

  it("asks the canvas to fit the plate", async () => {
    const { user, store } = setup();
    const before = store.getState().viewRequest.id;

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.click(item("Fit to Window"));

    expect(store.getState().viewRequest.id).toBe(before + 1);
  });

  it("shows the grid, guide and spline switches as ticks in View > Show, and flips them", async () => {
    const { user, store } = setup();

    await openSub(user, "View", "Show");
    expect(item("Cell Grid")).toHaveAttribute("aria-checked", "false");
    // The guides start off and the splines on.
    // The switch, not the submenu of the same name beside Show.
    expect(screen.getByRole("menuitemcheckbox", { name: /Composition Guides/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(item("Splines")).toHaveAttribute("aria-checked", "true");

    await user.click(item("Cell Grid"));
    expect(store.getState().prefs.showGrid).toBe(true);

    await openSub(user, "View", "Show");
    expect(item("Cell Grid")).toHaveAttribute("aria-checked", "true");
  });

  it("chooses the guides' division from View, and shows them", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "View" }));
    await user.hover(screen.getByRole("menuitem", { name: "Composition Guides" }));
    expect(item("Grid (3 × 3)")).toHaveAttribute("aria-checked", "true");
    await user.click(item("Grid (4 × 4)"));
    expect(store.getState().prefs).toMatchObject({ guideDivisions: 4, showGuides: true });
  });

  it("shows the layer mask from the Layer menu", async () => {
    const { user, store } = setup();

    await user.click(screen.getByRole("button", { name: "Layer" }));
    expect(item("Show Layer Mask")).toHaveAttribute("aria-checked", "true");
    await user.click(item("Show Layer Mask"));
    expect(store.getState().prefs.showMask).toBe(false);
  });

  it("ends Help with About", async () => {
    const { user, actions } = setup();

    await user.click(screen.getByRole("button", { name: "Help" }));
    await user.click(item("About Ascii Plates"));

    expect(actions.showAbout).toHaveBeenCalled();
  });

  it("opens a new issue with the version filled in, from Help", async () => {
    const { user } = setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);

    await user.click(screen.getByRole("button", { name: "Help" }));
    await user.click(item("Report an Issue"));

    const url = new URL(open.mock.calls[0]![0] as string);
    expect(url.origin + url.pathname).toBe(
      "https://github.com/michael-lazar/ascii-plates/issues/new",
    );
    expect(url.searchParams.get("body")).toContain(`Ascii Plates ${version} (browser)`);
    open.mockRestore();
  });

  it("opens the releases page, from Help", async () => {
    const { user } = setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);

    await user.click(screen.getByRole("button", { name: "Help" }));
    await user.click(item("Release Notes"));

    expect(open).toHaveBeenCalledWith(
      "https://github.com/michael-lazar/ascii-plates/releases",
      "_blank",
      "noopener",
    );
    open.mockRestore();
  });

  it("switches menus when one is clicked while another is open", async () => {
    // Hovering onto the new title opens it, and the click that carried the
    // pointer there used to toggle it straight back shut.
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(screen.getByRole("button", { name: "Edit" })).toHaveAttribute("aria-expanded", "true");
    expect(item("Select All")).toBeInTheDocument();
  });

  describe("from the keyboard", () => {
    const title = (name: string) => screen.getByRole("button", { name });

    it("opens a menu on Enter or Down, with the focus on its first item", async () => {
      const { user } = setup();

      title("File").focus();
      await user.keyboard("{Enter}");
      expect(item("New")).toHaveFocus();

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      expect(title("File")).toHaveFocus();

      await user.keyboard("{ArrowDown}");
      expect(item("New")).toHaveFocus();
    });

    it("moves through the items on Up and Down, wrapping, and skips what is disabled", async () => {
      const { user } = setup();
      title("Edit").focus();
      await user.keyboard("{ArrowDown}");

      // Undo and Redo are disabled with no history, and are passed over.
      const first = document.activeElement as HTMLButtonElement;
      expect(first).toHaveTextContent(/^Cut/);
      await user.keyboard("{ArrowUp}");
      expect(document.activeElement).not.toBe(first);
      await user.keyboard("{ArrowDown}");
      expect(document.activeElement).toBe(first);
      await user.keyboard("{End}{Home}");
      expect(document.activeElement).toBe(first);

      // Reselect is disabled with nothing to bring back, and passed over.
      item("Select All").focus();
      await user.keyboard("{ArrowDown}");
      expect(item("Reselect")).toBeDisabled();
      expect(item("Invert Selection")).toHaveFocus();
    });

    it("opens a submenu on Right and goes back to its item on Left", async () => {
      const { user, store } = setup();
      title("Edit").focus();
      await user.keyboard("{ArrowDown}");
      item("Paste Mode").focus();

      await user.keyboard("{ArrowRight}");
      expect(item("Transparent")).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(item("Over")).toHaveFocus();

      await user.keyboard("{ArrowLeft}");
      expect(item("Paste Mode")).toHaveFocus();
      expect(screen.queryByRole("menuitemradio", { name: /Over/ })).toBeNull();

      await user.keyboard("{ArrowRight}{ArrowDown}{Enter}");
      expect(store.getState().prefs.pasteMode).toBe("over");
    });

    it("closes a submenu on Escape, leaving its menu open", async () => {
      const { user } = setup();
      title("View").focus();
      await user.keyboard("{ArrowDown}");
      item("Zoom Level").focus();
      await user.keyboard("{ArrowRight}{Escape}");

      expect(item("Zoom Level")).toHaveFocus();
      expect(title("View")).toHaveAttribute("aria-expanded", "true");
    });

    it("goes to the next menu on Right and the last on Left, from either end", async () => {
      const { user } = setup();
      title("File").focus();
      await user.keyboard("{ArrowDown}{ArrowRight}");
      expect(screen.getByRole("menu")).toBeInTheDocument();
      expect(title("Edit")).toHaveAttribute("aria-expanded", "true");

      // Back past File and the program's menu, which is the bar's first
      // title, and round to the end.
      await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}");
      expect(title("Help")).toHaveAttribute("aria-expanded", "true");
      expect(item(`About ${APP_NAME_PLAIN}`)).not.toBeNull();
    });

    it("runs an item on Enter and gives the focus back to its title", async () => {
      const { user, actions } = setup();
      title("File").focus();
      await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");

      expect(actions.open).toHaveBeenCalled();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      expect(title("File")).toHaveFocus();
    });

    it("answers the arrows in a menu the pointer opened, and keeps them from the window", async () => {
      const { user } = setup();
      const windowHeard = vi.fn();
      window.addEventListener("keydown", windowHeard);
      await user.click(title("File"));

      await user.keyboard("{ArrowDown}");
      window.removeEventListener("keydown", windowHeard);

      expect(item("New")).toHaveFocus();
      expect(windowHeard).not.toHaveBeenCalled();
    });

    it("walks along the closed titles on Left and Right", async () => {
      const { user } = setup();
      title("File").focus();
      await user.keyboard("{ArrowRight}");
      expect(title("Edit")).toHaveFocus();
      await user.keyboard("{ArrowLeft}{ArrowLeft}");
      expect(title(APP_NAME_PLAIN)).toHaveFocus();
      await user.keyboard("{ArrowLeft}");
      expect(title("Help")).toHaveFocus();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
  });

  it("still closes an open menu when its own title is clicked again", async () => {
    const { user } = setup();
    const edit = screen.getByRole("button", { name: "Edit" });

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(edit);
    await user.click(edit);

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
