/**
 * Loading the reference image for the canvas, and what happens when the
 * picture a plate names cannot be had.
 */

import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installDesktopBridge, store } from "@/test/utils";
import { chooseReferenceImage, useReferenceImage } from "@/ui/reference";

const KEPT = `sha256-${"d".repeat(64)}.png`;

describe("useReferenceImage", () => {
  it("drops a kept picture that is not on this computer, as though it was never set", async () => {
    const readReference = vi.fn(async () => null);
    installDesktopBridge({ readReference });
    store.setReferenceImage(KEPT, 10, 10, 0.5);
    store.markSaved("a.plate", "/tmp/a.plate");

    renderHook(() => useReferenceImage(store, KEPT));

    await vi.waitFor(() => expect(store.getState().plate.reference).toBeNull());
    expect(readReference).toHaveBeenCalledWith(KEPT);
    expect(store.getState().dirty).toBe(false);
  });

  it("drops a kept picture in the browser, which has nowhere to look for it", async () => {
    store.setReferenceImage(KEPT, 10, 10, 0.5);
    renderHook(() => useReferenceImage(store, KEPT));
    await vi.waitFor(() => expect(store.getState().plate.reference).toBeNull());
  });

  it("asks the host for a kept picture that is there, and keeps it", async () => {
    const createObjectURL = vi.fn(() => "blob:kept");
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    installDesktopBridge({
      readReference: async () => ({ bytes: new Uint8Array([1, 2, 3]), type: "image/png" }),
    });
    store.setReferenceImage(KEPT, 10, 10, 0.5);

    renderHook(() => useReferenceImage(store, KEPT));

    await vi.waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
    expect(store.getState().plate.reference?.src).toBe(KEPT);
  });
});

describe("chooseReferenceImage", () => {
  it("asks the host for the picker on the desktop, where a menu command is no click", async () => {
    const chooseReference = vi.fn(async () => null);
    installDesktopBridge({ chooseReference });
    const createElement = vi.spyOn(document, "createElement");

    chooseReferenceImage(store);

    expect(chooseReference).toHaveBeenCalledOnce();
    expect(createElement).not.toHaveBeenCalledWith("input");
    createElement.mockRestore();
  });
});
