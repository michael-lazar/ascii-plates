import { act, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { serializePlate } from "@/core/format";
import { createPlate } from "@/core/plate";
import { TOOLS, toolHint } from "@/state/types";
import { drawAnywhere, installDesktopBridge, layerCharAt, renderUI } from "@/test/utils";
import { AboutDialog, formatBuildTime } from "@/ui/AboutDialog";
import { App } from "@/ui/App";
import { version } from "../../package.json";

/**
 * Drop a file on the window.
 * jsdom drops a plain-object `dataTransfer` passed through fireEvent, so the
 * event is built first and the transfer attached to it directly.
 */
function dropFile(file: File | null): void {
  const target = document.querySelector(".app") as HTMLElement;
  const event = createEvent.drop(target);
  Object.defineProperty(event, "dataTransfer", {
    value: { files: file ? [file] : [], types: file ? ["Files"] : [] },
  });
  fireEvent(target, event);
}

/** A .plate file on disk, as text. */
function platePayload(): string {
  const plate = createPlate(12, 4);
  plate.frame.border = BORDER_NONE_ID;
  plate.layers[0]!.grid.chars[0] = "Q";
  return serializePlate(plate);
}

// Art is confined to the border interior; these tests are about
// other things, so they draw on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

describe("App", () => {
  it("renders the whole editor", () => {
    renderUI(<App />);

    expect(screen.getByRole("application", { name: "Canvas" })).toBeInTheDocument();
    // Looked for inside the sidebar, so a menu of the same name cannot
    // stand in for a panel.
    const sidebar = within(document.querySelector(".sidebar") as HTMLElement);
    for (const panel of ["Colors", "Characters", "Layers", "Document"]) {
      // Exactly, because the panel's float button is named after it too.
      expect(sidebar.getByRole("button", { name: panel })).toBeInTheDocument();
    }
  });

  it("keeps Escape inside the Theme Editor", async () => {
    const { store, user } = renderUI(<App />);
    store.selectAll();
    const sidebar = within(document.querySelector(".sidebar") as HTMLElement);

    await user.click(sidebar.getByRole("button", { name: "Edit…" }));
    expect(screen.getByRole("dialog", { name: "Theme Editor" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Theme Editor" })).toBeNull();
    // The selection Escape would otherwise clear stands.
    expect(store.getState().selection).not.toBeNull();
  });

  it("renames the active layer from Layer > Rename Layer…", async () => {
    const { store, user } = renderUI(<App />);

    await user.click(screen.getByRole("button", { name: "Layer" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename Layer…" }));
    const dialog = screen.getByRole("dialog", { name: "Rename Layer" });
    await user.keyboard("Sky{Enter}");

    expect(dialog).not.toBeInTheDocument();
    expect(store.getState().plate.layers[0]!.name).toBe("Sky");
  });

  it("renames the document from File > Rename…", async () => {
    const { store, user } = renderUI(<App />);

    await user.click(screen.getByRole("button", { name: "File" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename…" }));
    const dialog = screen.getByRole("dialog", { name: "Rename Document" });
    await user.keyboard("harbor{Enter}");

    expect(dialog).not.toBeInTheDocument();
    expect(store.getState().fileName).toBe("harbor");
  });

  it("opens the Theme Editor from the Colors menu", async () => {
    const { user } = renderUI(<App />);

    // The menu bar's, not the Colors panel's title, which has the same name.
    const bar = within(document.querySelector(".menubar") as HTMLElement);
    await user.click(bar.getByRole("button", { name: "Colors" }));
    await user.click(screen.getByRole("menuitem", { name: "Theme Editor…" }));

    expect(screen.getByRole("dialog", { name: "Theme Editor" })).toBeInTheDocument();
  });

  it("puts the hotkey bar and the status bar below the workspace", () => {
    renderUI(<App />);
    const app = document.querySelector(".app") as HTMLElement;

    const order = [...app.children]
      .map((child) => child.className)
      .filter((name) => ["hotkeybar", "workspace", "statusbar"].includes(name));
    expect(order).toEqual(["workspace", "hotkeybar", "statusbar"]);
  });

  it("opens the workspace with the options bar, ahead of the tools, the canvas and the panels", () => {
    renderUI(<App />);
    const workspace = document.querySelector(".workspace") as HTMLElement;

    expect(workspace.firstElementChild).toHaveClass("tool-options");
  });

  describe("in the browser", () => {
    it("shows its own menu bar", () => {
      renderUI(<App />);

      expect(screen.getByRole("button", { name: "File", expanded: false })).toBeInTheDocument();
    });

    it("puts the document name in the tab title", async () => {
      const { store } = renderUI(<App />);

      await waitFor(() => {
        expect(document.title).toBe("Untitled — Ascii Plates");
      });

      store.setCursor(0, 0);
      store.typeText("A");
      await waitFor(() => {
        expect(document.title).toBe("Untitled* — Ascii Plates");
      });
    });

    it("warns before closing with unsaved work", async () => {
      const { store } = renderUI(<App />);
      const addEventListener = vi.spyOn(window, "addEventListener");

      store.setCursor(0, 0);
      store.typeText("A");

      await waitFor(() => {
        expect(addEventListener).toHaveBeenCalledWith("beforeunload", expect.any(Function));
      });
    });

    it("does not warn while the document is clean", () => {
      const addEventListener = vi.spyOn(window, "addEventListener");
      renderUI(<App />);

      expect(addEventListener).not.toHaveBeenCalledWith("beforeunload", expect.any(Function));
    });
  });

  describe("on the desktop", () => {
    it("leaves the menu to the host rather than drawing its own", () => {
      installDesktopBridge();
      renderUI(<App />);

      expect(
        screen.queryByRole("button", { name: "File", expanded: false }),
      ).not.toBeInTheDocument();
    });

    it("tells the host which document is open", async () => {
      const host = installDesktopBridge();
      const { store } = renderUI(<App />);

      await waitFor(() => {
        expect(host.documentStates.at(-1)).toMatchObject({
          fileName: "Untitled",
          filePath: null,
          dirty: false,
        });
      });

      store.setCursor(0, 0);
      store.typeText("A");

      await waitFor(() => {
        expect(host.documentStates.at(-1)).toMatchObject({ dirty: true });
      });
    });

    it("leaves the tab title to the host", async () => {
      document.title = "set by the host";
      const host = installDesktopBridge();
      const { store } = renderUI(<App />);

      store.setCursor(0, 0);
      store.typeText("A");

      // Wait for the host to hear about the edit, so the title effect has
      // certainly had its chance to run before we check it did nothing.
      await waitFor(() => {
        expect(host.documentStates.at(-1)).toMatchObject({ dirty: true });
      });
      expect(document.title).toBe("set by the host");
    });

    it("opens a file the host hands over", async () => {
      const host = installDesktopBridge();
      const { store } = renderUI(<App />);

      host.sendFile({ path: "/tmp/sample.plate", contents: platePayload() });

      await waitFor(() => {
        expect(store.getState().fileName).toBe("sample.plate");
      });
      expect(store.getState().filePath).toBe("/tmp/sample.plate");
      expect(layerCharAt(0, 0)).toBe("Q");
    });

    it("imports plain text the host hands over", async () => {
      const host = installDesktopBridge();
      const { store } = renderUI(<App />);

      host.sendFile({ path: "/tmp/art.txt", contents: "ab\ncd" });

      await waitFor(() => {
        expect(store.getState().fileName).toBe("art.txt");
      });
      expect(layerCharAt(0, 0)).toBe("a");
      expect(layerCharAt(1, 1)).toBe("d");
    });

    it.each([
      [
        "newLayer",
        (s: ReturnType<typeof renderUI>["store"]) => s.getState().plate.layers.length,
        2,
      ],
      [
        "toggleGrid",
        (s: ReturnType<typeof renderUI>["store"]) => s.getState().prefs.showGrid,
        true,
      ],
      [
        "toggleGuides",
        (s: ReturnType<typeof renderUI>["store"]) => s.getState().prefs.showGuides,
        true,
      ],
    ] as const)("routes the %s menu command", async (command, read, expected) => {
      const host = installDesktopBridge();
      const { store } = renderUI(<App />);

      host.sendMenu(command);

      await waitFor(() => {
        expect(read(store)).toEqual(expected);
      });
    });

    it("routes zoom commands from the host menu", async () => {
      const host = installDesktopBridge();
      const { store } = renderUI(<App />);

      host.sendMenu("zoomIn");
      await waitFor(() => {
        expect(store.getState().viewport.zoom).toBeGreaterThan(1);
      });

      host.sendMenu("zoomReset");
      await waitFor(() => {
        expect(store.getState().viewport.zoom).toBe(1);
      });
    });

    it("routes undo through the host menu", async () => {
      const host = installDesktopBridge();
      const { store } = renderUI(<App />);
      store.setCursor(0, 0);
      store.typeText("A");

      host.sendMenu("undo");

      await waitFor(() => {
        expect(layerCharAt(0, 0)).toBe("");
      });
    });

    it("ignores a command it does not know", () => {
      const host = installDesktopBridge();
      renderUI(<App />);

      expect(() => {
        host.sendMenu("notACommand");
      }).not.toThrow();
    });

    it("does not register the browser unload guard", async () => {
      // The host owns the unsaved-changes alert. A renderer `beforeunload`
      // that prevents default vetoes the close the alert asks for, leaving
      // a dirty window that cannot be shut at all.
      const host = installDesktopBridge();
      const addEventListener = vi.spyOn(window, "addEventListener");
      const { store } = renderUI(<App />);

      store.setCursor(0, 0);
      store.typeText("A");

      await waitFor(() => {
        expect(host.documentStates.at(-1)).toMatchObject({ dirty: true });
      });
      expect(addEventListener).not.toHaveBeenCalledWith("beforeunload", expect.any(Function));
    });

    it("opens the canvas size dialog from the host menu, and resizes from it", async () => {
      const host = installDesktopBridge();
      const { store, user } = renderUI(<App />);

      host.sendMenu("canvasSize");

      const dialog = await screen.findByRole("dialog", { name: "Canvas size" });
      await user.clear(within(dialog).getByLabelText("Width"));
      await user.type(within(dialog).getByLabelText("Width"), "30");
      await user.click(within(dialog).getByRole("button", { name: "Resize" }));

      expect(store.getState().plate.width).toBe(30);
      expect(screen.queryByRole("dialog", { name: "Canvas size" })).not.toBeInTheDocument();
    });

    it("opens the canvas size dialog from the size in the status bar", async () => {
      const { user } = renderUI(<App />);

      await user.click(screen.getByTitle(/^Canvas size/));

      expect(await screen.findByRole("dialog", { name: "Canvas size" })).toBeInTheDocument();
    });
  });

  describe("drag and drop", () => {
    it("opens a dropped .plate file", async () => {
      const { store } = renderUI(<App />);
      const file = new File([platePayload()], "dropped.plate", { type: "application/json" });

      dropFile(file);

      await waitFor(() => {
        expect(store.getState().fileName).toBe("dropped.plate");
      });
      expect(layerCharAt(0, 0)).toBe("Q");
    });

    it("turns away what it cannot open by its extension, without asking about unsaved work", async () => {
      const { store } = renderUI(<App />);
      store.typeText("x");

      // A folder, as an app is, arrives as a File named for it.
      dropFile(new File([], "Calculator.app"));

      await waitFor(() => {
        expect(store.getState().message).toBe("Could not open Calculator.app");
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(store.getState().fileName).toBe("Untitled");
    });

    it("refuses a kind it plainly cannot open while it is still held", () => {
      renderUI(<App />);
      const app = document.querySelector(".app") as HTMLElement;

      fireEvent.dragOver(app, {
        dataTransfer: { types: ["Files"], items: [{ kind: "file", type: "video/mp4" }] },
      });

      expect(app).toHaveAttribute("data-dropping", "refuse");
      expect(screen.getByText("Unsupported file type")).toBeInTheDocument();
    });

    it("imports dropped plain text", async () => {
      const { store } = renderUI(<App />);
      const file = new File(["xy"], "note.txt", { type: "text/plain" });

      dropFile(file);

      await waitFor(() => {
        expect(store.getState().fileName).toBe("note.txt");
      });
      expect(layerCharAt(0, 0)).toBe("x");
    });

    it("reports a corrupt file instead of throwing", async () => {
      const { store } = renderUI(<App />);
      const file = new File(["{not json"], "broken.plate", { type: "application/json" });

      dropFile(file);

      await waitFor(() => {
        expect(store.getState().message).toMatch(/broken\.plate/);
      });
      // The open document is untouched.
      expect(store.getState().fileName).toBe("Untitled");
    });

    it("marks the window while a file is over it, and says what a drop does", () => {
      renderUI(<App />);
      const app = document.querySelector(".app") as HTMLElement;

      fireEvent.dragOver(app, { dataTransfer: { types: ["Files"] } });
      expect(app).toHaveAttribute("data-dropping");
      expect(screen.getByText("Drop to open in the current window")).toBeInTheDocument();

      fireEvent.dragLeave(app, { dataTransfer: { types: ["Files"] } });
      expect(app).not.toHaveAttribute("data-dropping");
      expect(screen.queryByText("Drop to open in the current window")).not.toBeInTheDocument();
    });

    it("says a picture will become the reference image", () => {
      renderUI(<App />);
      const app = document.querySelector(".app") as HTMLElement;

      fireEvent.dragOver(app, {
        dataTransfer: { types: ["Files"], items: [{ kind: "file", type: "image/png" }] },
      });

      expect(screen.getByText("Drop to set the reference image")).toBeInTheDocument();
    });

    it("warns that a picture will replace the reference image already set", () => {
      const { store } = renderUI(<App />);
      act(() => {
        store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);
      });
      const app = document.querySelector(".app") as HTMLElement;

      fireEvent.dragOver(app, {
        dataTransfer: { types: ["Files"], items: [{ kind: "file", type: "image/png" }] },
      });

      expect(screen.getByText("Drop to replace the reference image")).toBeInTheDocument();
    });

    it("lets the highlight go when the drag leaves the window from over a control", () => {
      renderUI(<App />);
      const app = document.querySelector(".app") as HTMLElement;
      const canvas = document.querySelector(".canvas-wrap, canvas") as HTMLElement;
      const status = document.querySelector(".status-bar, .status-cell") as HTMLElement;

      // jsdom has no DragEvent to carry a relatedTarget, so it is put on by hand.
      const leave = (to: Element | null) => {
        const event = createEvent.dragLeave(canvas);
        Object.defineProperty(event, "relatedTarget", { value: to });
        fireEvent(canvas, event);
      };

      fireEvent.dragOver(canvas, { dataTransfer: { types: ["Files"] } });
      // From one control to another inside the window: still over it.
      leave(status);
      expect(app).toHaveAttribute("data-dropping");

      // Out of the window, from over the canvas rather than the window itself.
      leave(null);
      expect(app).not.toHaveAttribute("data-dropping");
    });

    it("ignores a drop that carries no file", () => {
      const { store } = renderUI(<App />);

      dropFile(null);

      expect(store.getState().fileName).toBe("Untitled");
    });
  });

  describe("unsaved changes, in the browser", () => {
    /** Drop a document on a window whose document has an unsaved change. */
    async function dropOnEdited() {
      const rendered = renderUI(<App />);
      rendered.store.setCursor(0, 0);
      rendered.store.typeText("X");
      dropFile(new File([platePayload()], "dropped.plate", { type: "application/json" }));
      const dialog = await screen.findByRole("dialog", { name: "Unsaved Changes" });
      return { ...rendered, dialog: within(dialog) };
    }

    it("asks in its own dialog, naming the document", async () => {
      const { dialog } = await dropOnEdited();

      expect(
        dialog.getByText(/Do you want to save the changes you made to “Untitled”\?/),
      ).toBeInTheDocument();
    });

    it("opens the dropped file on Don't save", async () => {
      const { store, user, dialog } = await dropOnEdited();

      await user.click(dialog.getByRole("button", { name: "Don't save" }));

      await waitFor(() => {
        expect(store.getState().fileName).toBe("dropped.plate");
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("keeps the changes on Cancel, and on Escape", async () => {
      const { store, user, dialog } = await dropOnEdited();

      await user.click(dialog.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      dropFile(new File([platePayload()], "dropped.plate", { type: "application/json" }));
      await screen.findByRole("dialog", { name: "Unsaved Changes" });
      await user.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(store.getState().fileName).toBe("Untitled");
      expect(store.getState().dirty).toBe(true);
    });

    it("downloads the document on Save, then opens the dropped file", async () => {
      const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
      const { store, user, dialog } = await dropOnEdited();

      // Download, where the browser can only download: jsdom has no file pickers.
      await user.click(dialog.getByRole("button", { name: "Download" }));

      await waitFor(() => {
        expect(store.getState().fileName).toBe("dropped.plate");
      });
      expect(click).toHaveBeenCalledOnce();
    });
  });

  describe("About", () => {
    it("opens from the Help menu with the fish over the name, and closes on OK", async () => {
      const { user } = renderUI(<App />);

      await user.click(screen.getByRole("button", { name: "Help" }));
      await user.click(screen.getByRole("menuitem", { name: "About Ascii Plates" }));
      const dialog = screen.getByRole("dialog", { name: "About Ascii Plates" });
      expect(dialog).toHaveTextContent("[><((('>]Ascii Plates");
      expect(dialog).toHaveTextContent("A modern unicode art editor.");
      // Fluent's MIT license asks for its notice to go with the icons.
      expect(dialog).toHaveTextContent("Tool icons from Fluent UI System Icons");
      expect(dialog).toHaveTextContent("MIT License, © Microsoft Corporation");
      // The browser's build is deployed, not installed: it has no version.
      expect(dialog).not.toHaveTextContent("Version");

      await user.click(screen.getByRole("button", { name: "OK" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("writes the deploy time as a date and a time, in the reader's zone", () => {
      expect(formatBuildTime("2026-12-07T03:24:00Z")).toMatch(/^2026-12-0[67] \d\d:\d\d \S+$/);
    });

    it("shows the version on the desktop", () => {
      installDesktopBridge();
      renderUI(<AboutDialog onClose={() => {}} />);

      expect(screen.getByRole("dialog", { name: "About Ascii Plates" })).toHaveTextContent(
        `Version ${version}`,
      );
    });
  });

  it("lets the footer's message go at the next click or key press", async () => {
    const { store, user } = renderUI(<App />);
    const footer = () => document.querySelector(".status-message");

    store.setMessage("Copied");
    await user.keyboard("{Shift>}{/Shift}");
    expect(footer()).toHaveTextContent("Copied");

    await user.click(screen.getByRole("application", { name: "Canvas" }));
    expect(store.getState().message).toBe("");

    store.setMessage("Copied");
    await user.keyboard("a");
    expect(store.getState().message).toBe("");
  });

  it("lets the footer's message go at a button's click, not its press", async () => {
    const { store, user } = renderUI(<App />);
    const button = screen.getByTitle(/^Brush \(/);

    store.setMessage("Copied");
    await user.pointer({ keys: "[MouseLeft>]", target: button });
    expect(store.getState().message).toBe("Copied");

    await user.pointer({ keys: "[/MouseLeft]", target: button });
    expect(store.getState().message).toBe(toolHint(TOOLS.find((t) => t.id === "brush")!, "paint"));
  });

  it("types into the plate from the keyboard, end to end", async () => {
    const { store, user } = renderUI(<App />);
    store.setCursor(4, 1);

    await user.keyboard("HI");

    expect(layerCharAt(4, 1)).toBe("H");
    expect(layerCharAt(5, 1)).toBe("I");
    expect(store.getState().dirty).toBe(true);
  });

  it("switches tools from the toolbar and uses them on the canvas", async () => {
    const { store, user } = renderUI(<App />);

    await user.click(screen.getByTitle(/^Brush \(/));
    expect(store.getState().tool).toBe("brush");

    store.setBrushChar("*");
    fireEvent.pointerDown(document.querySelector("canvas") as HTMLCanvasElement, {
      clientX: 100,
      clientY: 100,
      button: 0,
      pointerId: 1,
    });
    fireEvent.pointerUp(document.querySelector("canvas") as HTMLCanvasElement, {
      clientX: 100,
      clientY: 100,
      button: 0,
      pointerId: 1,
    });

    expect(store.getState().dirty).toBe(true);
  });
});
