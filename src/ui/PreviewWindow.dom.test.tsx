import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderThumbnail } from "@/render/thumbnail";
import { canvasContexts } from "@/test/setup";
import { renderUI } from "@/test/utils";
import { CANVAS_ENTRY_ATTR } from "@/ui/dom";
import { PreviewWindow } from "@/ui/PreviewWindow";

// Passed through, so the picture is drawn as ever and what it was asked for can be seen.
vi.mock("@/render/thumbnail", async (original) => {
  const actual = await original<typeof import("@/render/thumbnail")>();
  return { ...actual, renderThumbnail: vi.fn(actual.renderThumbnail) };
});

/** Let the window's next frame happen. */
async function nextFrame(): Promise<void> {
  await act(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      }),
  );
}

function open() {
  const result = renderUI(<PreviewWindow />);
  act(() => {
    result.store.togglePreview();
  });
  return result;
}

describe("PreviewWindow", () => {
  it("is shut until it is asked for", () => {
    renderUI(<PreviewWindow />);
    expect(screen.queryByRole("region", { name: "Preview" })).not.toBeInTheDocument();
  });

  it("opens when the switch is turned on", () => {
    open();
    expect(screen.getByRole("region", { name: "Preview" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Preview" })).toBeInTheDocument();
  });

  it("shuts from its own title bar", async () => {
    const { store, user } = open();
    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toHaveAttribute("title", "Close the preview window");
    await user.click(close);
    expect(store.getState().prefs.showPreview).toBe(false);
    expect(screen.queryByRole("region", { name: "Preview" })).not.toBeInTheDocument();
  });

  it("draws the plate", async () => {
    const { store } = open();
    // Left to the font, so the border's rules are set as text.
    act(() => {
      store.setFrameEnabled(true);
      store.setFont({ blocks: "font" });
    });
    await nextFrame();
    const drawn = canvasContexts.flatMap((context) => context.fillTexts.map((f) => f.text));
    // The frame's single-line border, drawn as it would export.
    expect(drawn).toContain("─");
  });

  it("draws a line still being dragged, before it is let go", async () => {
    const { store } = open();
    act(() => {
      store.setBrushChar("@");
      store.set({
        drag: { kind: "line", from: { x: 3, y: 3 }, to: { x: 6, y: 3 }, erasing: false },
      });
    });
    await nextFrame();
    const drawn = canvasContexts.flatMap((context) => context.fillTexts.map((f) => f.text));
    expect(drawn.filter((text) => text === "@")).toHaveLength(4);
  });

  it("holds still through a drag on a large plate, and catches up on release", async () => {
    const { store } = open();
    act(() => {
      store.newDocument(400, 300);
      store.setFrameEnabled(true);
      // Left to the font, so the border's rules show up as text when it redraws.
      store.setFont({ blocks: "font" });
    });
    await nextFrame();
    act(() => {
      store.setBrushChar("@");
      store.set({
        drag: { kind: "line", from: { x: 3, y: 3 }, to: { x: 6, y: 3 }, erasing: false },
      });
    });
    canvasContexts.length = 0;
    await nextFrame();
    expect(canvasContexts.flatMap((context) => context.fillTexts)).toHaveLength(0);

    act(() => {
      store.set({ drag: null });
    });
    await nextFrame();
    expect(canvasContexts.flatMap((context) => context.fillTexts).length).toBeGreaterThan(0);
  });

  describe("the menu button", () => {
    it("opens the same menu as a right-click", async () => {
      const { user } = open();
      const button = screen.getByRole("button", { name: "Preview options" });
      expect(button).toHaveAttribute("aria-expanded", "false");
      await user.click(button);
      expect(screen.getByRole("menu", { name: "Preview" })).toBeInTheDocument();
      expect(button).toHaveAttribute("aria-expanded", "true");
    });

    it("shuts the menu when pressed again", async () => {
      const { user } = open();
      const button = screen.getByRole("button", { name: "Preview options" });
      await user.click(button);
      await user.click(button);
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
  });

  describe("the right-click menu", () => {
    function menu() {
      fireEvent.contextMenu(screen.getByRole("region", { name: "Preview" }));
      return screen.getByRole("menu", { name: "Preview" });
    }

    it("has Fit to Window, the scaling and the flips, and no corners or Hide", () => {
      open();
      const items = menu().querySelectorAll('[role^="menuitem"]');
      const names = [...items].map((item) => item.textContent);
      expect(names).toEqual([
        "Fit to Window",
        "Smooth Scaling",
        "Flip Horizontal",
        "Flip Vertical",
      ]);
    });

    it("greys Fit to Window while the picture is fitted", () => {
      open();
      menu();
      expect(screen.getByRole("menuitem", { name: "Fit to Window" })).toBeDisabled();
    });

    it("switches smooth scaling", async () => {
      const { store, user } = open();
      menu();
      const smooth = screen.getByRole("menuitemcheckbox", { name: "Smooth Scaling" });
      expect(smooth).toHaveAttribute("aria-checked", "true");
      await user.click(smooth);
      expect(store.getState().prefs.previewSmooth).toBe(false);
    });

    it("has no view of its own, and follows the canvas's", async () => {
      const { store } = open();
      menu();
      expect(screen.queryByRole("menuitemcheckbox", { name: "Grayscale" })).not.toBeInTheDocument();
      act(() => {
        store.setCanvasView("grayscale");
      });
      await nextFrame();
      expect(vi.mocked(renderThumbnail).mock.lastCall?.[2].grayscale).toBe(true);
      expect(screen.getByRole("region", { name: "Preview" })).not.toHaveTextContent("Grayscale");

      act(() => {
        store.setCanvasView("plaintext");
      });
      await nextFrame();
      const input = vi.mocked(renderThumbnail).mock.lastCall![2];
      expect(input.grayscale).toBe(false);
      // The plain grid, not the plate's own composite.
      expect(input.grid).toBe(store.shown());
      expect(input.grid).not.toBe(store.composited());
    });

    it("flips the picture either way, and says Flipped for both", async () => {
      const { store, user } = open();
      menu();
      await user.click(screen.getByRole("menuitemcheckbox", { name: "Flip Horizontal" }));
      menu();
      await user.click(screen.getByRole("menuitemcheckbox", { name: "Flip Vertical" }));
      const { prefs } = store.getState();
      expect([prefs.previewFlipH, prefs.previewFlipV]).toEqual([true, true]);
      const title = screen.getByRole("region", { name: "Preview" });
      expect(title).toHaveTextContent("Preview · Flipped");
      expect(title).not.toHaveTextContent("Flipped · Flipped");
    });

    it("draws the picture mirrored", async () => {
      const { store } = open();
      act(() => {
        store.togglePreviewFlip("h");
      });
      await nextFrame();
      const mirrored = canvasContexts.some((context) =>
        context.recordedCalls.some(
          (call) => call.name === "setTransform" && call.args[0] === -1 && call.args[3] === 1,
        ),
      );
      expect(mirrored).toBe(true);
    });

    it("sits in the body, out of the preview's own stacking layer", () => {
      const { container } = open();
      const opened = menu();
      expect(container.querySelector(".preview-layer")).not.toContainElement(opened);
      expect(opened.parentElement).toBe(document.body);
    });

    it("gives the focus back to the canvas once an item is chosen with the mouse", async () => {
      const { store, user } = renderUI(
        <>
          <input aria-label="Canvas entry" {...{ [CANVAS_ENTRY_ATTR]: "" }} />
          <PreviewWindow />
        </>,
      );
      const entry = screen.getByLabelText("Canvas entry");
      act(() => {
        store.togglePreview();
      });
      entry.focus();
      menu();
      expect(screen.getByRole("menu")).toHaveFocus();

      await user.click(screen.getByRole("menuitemcheckbox", { name: "Smooth Scaling" }));

      expect(document.activeElement).toBe(entry);
    });

    it("closes when the window is hidden, and stays closed when it is shown again", () => {
      const { store } = open();
      menu();
      act(() => {
        store.togglePreview();
      });
      act(() => {
        store.togglePreview();
      });
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("shuts on Escape, without the editor seeing the key", () => {
      const { store } = open();
      act(() => {
        store.selectAll();
      });
      menu();
      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      expect(store.getState().selection).not.toBeNull();
    });
  });

  it("leaves the edges alone on a right-press of the title", () => {
    open();
    const grip = document.querySelector(".preview-title .panel-grip")!;

    fireEvent.pointerDown(grip, { button: 2 });

    expect(document.querySelectorAll(".window-edge")).toHaveLength(8);
  });

  it("resizes by every edge and corner", () => {
    open();
    const edges = [...document.querySelectorAll(".window-edge")].map((edge) =>
      edge.className.replace("window-edge window-edge-", ""),
    );
    expect(edges).toEqual(["n", "s", "e", "w", "nw", "ne", "sw", "se"]);
  });

  describe("where it floats", () => {
    const windowEl = () => document.querySelector<HTMLElement>(".preview-window")!;

    it("floats in the body, as the panels do, not in the canvas's layer", () => {
      const { container } = open();
      expect(windowEl().parentElement).toBe(document.body);
      expect(container.querySelector(".preview-layer")).not.toContainElement(windowEl());
    });

    it("opens where it was left", () => {
      const { store } = renderUI(<PreviewWindow />);
      act(() => {
        store.movePreview(120, 80);
        store.togglePreview();
      });
      expect(windowEl().style.left).toBe("120px");
      expect(windowEl().style.top).toBe("80px");
    });

    it("is kept on screen across, and down as far as its title", () => {
      const { store } = renderUI(<PreviewWindow />);
      act(() => {
        store.movePreview(5000, 5000);
        store.togglePreview();
      });
      const width = Number.parseFloat(windowEl().style.width);
      expect(windowEl().style.left).toBe(`${window.innerWidth - width}px`);
      expect(windowEl().style.top).toBe(`${window.innerHeight - 19}px`);
    });

    it("is moved by its title, anywhere, and kept where it was let go", () => {
      const { store } = renderUI(<PreviewWindow />);
      act(() => {
        store.movePreview(100, 100);
        store.togglePreview();
      });
      const grip = document.querySelector(".preview-title .panel-grip")!;
      fireEvent.pointerDown(grip, { button: 0, clientX: 110, clientY: 105, pointerId: 1 });
      fireEvent.pointerMove(grip, { clientX: 10, clientY: 5, pointerId: 1 });
      fireEvent.pointerUp(grip, { pointerId: 1 });
      expect(store.getState().prefs.previewPosition).toEqual({ x: 0, y: 0 });
    });

    it("goes behind a pressed panel, and comes in front again when pressed", () => {
      const { store } = open();
      const z = () => Number(windowEl().style.zIndex);
      const front = z();
      act(() => {
        store.movePanel("layers", 10, 10);
        store.raisePanel("layers");
      });
      expect(z()).toBeLessThan(front);
      fireEvent.pointerDown(windowEl());
      expect(z()).toBe(front);
    });
  });

  describe("zoom and pan", () => {
    function picture() {
      return screen.getByRole("img", { name: "Preview" });
    }

    function fitButton() {
      return screen.getByRole("button", { name: "Fit to window" });
    }

    it("opens fitted, with Fit to Window greyed", () => {
      open();
      expect(fitButton()).toBeDisabled();
    });

    it("zooms with Ctrl and the wheel, and fits again from the title bar", async () => {
      const { user } = open();
      fireEvent.wheel(picture(), { deltaY: -100, ctrlKey: true });
      expect(fitButton()).toBeEnabled();
      await user.click(fitButton());
      expect(fitButton()).toBeDisabled();
    });

    it("pans with the wheel alone", () => {
      open();
      fireEvent.wheel(picture(), { deltaY: 30 });
      expect(fitButton()).toBeEnabled();
    });

    it("keeps some of the plate in view however far it is panned", async () => {
      open();
      fireEvent.wheel(picture(), { deltaX: 99999, deltaY: 99999 });
      await nextFrame();
      const { view } = vi.mocked(renderThumbnail).mock.lastCall![2];
      const width = Number.parseFloat(picture().style.width);
      const height = Number.parseFloat(picture().style.height);
      // Held as the canvas is: no further than its edge reaching the middle, or the plate whole.
      expect(view!.offsetX).toBeGreaterThan(-width);
      expect(view!.offsetY).toBeGreaterThan(-height);
    });

    it("fits again on a double-click", () => {
      open();
      fireEvent.wheel(picture(), { deltaY: 30 });
      fireEvent.doubleClick(picture());
      expect(fitButton()).toBeDisabled();
    });

    it("draws the plate where the view puts it, over the backdrop", async () => {
      open();
      fireEvent.wheel(picture(), { deltaY: -100, ctrlKey: true });
      await nextFrame();
      const input = vi.mocked(renderThumbnail).mock.lastCall![2];
      expect(input.view).not.toBeNull();
      expect(input.backdrop).toMatch(/^#/);
    });

    it("only scales the picture already drawn when the view alone changes", async () => {
      open();
      await nextFrame();
      fireEvent.wheel(picture(), { deltaY: 10 });
      await nextFrame();
      expect(vi.mocked(renderThumbnail).mock.lastCall![2].reuseSource).toBe(true);
    });
  });
});
