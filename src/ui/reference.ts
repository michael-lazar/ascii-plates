/**
 * Bringing in a picture to trace from: a file chosen, a file dropped on
 * the window, or an image on the clipboard.
 *
 * Every route ends in the same place. The file is read into a data URL,
 * decoded once to learn its size, and handed to the store to be fitted
 * to the canvas. On the desktop the picture is then kept in the app's
 * own folder and the plate carries its name instead (see
 * `useKeptReference`); in the browser the data URL is what the plate
 * saves.
 */

import { useEffect, useState } from "react";
import { isEmbeddedReference, isKeptReferenceName } from "@/core/reference";
import { type FontSpec, measureCell } from "@/render/metrics";
import type { EditorStore } from "@/state/store";

/**
 * A cell's width over its height, as the font measures on a canvas.
 *
 * What a picture's proportions are worked out against: it keeps its shape
 * on screen, and a cell is about half as wide as it is tall. Measured on a
 * scratch canvas rather than the plate's own, so this can be asked from a
 * button on the options bar as readily as from the canvas.
 */
export function cellAspect(font: FontSpec): number {
  const context =
    typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  const metrics = measureCell(font, context);
  return metrics.cellWidth / metrics.cellHeight;
}

export function isImageFile(file: Blob): boolean {
  return file.type.startsWith("image/");
}

function readDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Not readable as a data URL"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Not readable"));
    reader.readAsDataURL(file);
  });
}

function decodeSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("Not an image"));
    image.src = src;
  });
}

/** Set a picture from a file or a blob, saying in the status bar if it will not do. */
export async function loadReferenceFile(
  store: EditorStore,
  file: Blob,
  name?: string,
): Promise<void> {
  const called = name ?? "That file";
  if (!isImageFile(file)) {
    store.setMessage(`Unsupported file type: ${called}. Use PNG, JPEG, GIF or WebP.`);
    return;
  }
  try {
    const src = await readDataUrl(file);
    const { width, height } = await decodeSize(src);
    store.setReferenceImage(src, width, height, cellAspect(store.getState().plate.font), name);
  } catch {
    store.setMessage(`${called} could not be read as an image`);
  }
}

/**
 * Ask for a picture with the system's file picker. On the desktop the
 * host shows it, since a menu command is not a click and a page may only
 * open its own picker from one.
 */
export function chooseReferenceImage(store: EditorStore): void {
  const desktop = typeof window !== "undefined" ? window.asciiPlates : undefined;
  if (desktop) {
    void desktop.chooseReference().then((picked) => {
      if (!picked) return;
      void loadReferenceFile(store, new Blob([picked.bytes], { type: picked.type }), picked.name);
    });
    return;
  }
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void loadReferenceFile(store, file, file.name);
  });
  input.click();
}

/**
 * Set a picture from the clipboard, if there is one on it.
 *
 * Returns false where there is no image to be had -- nothing there, only
 * text, or a host that will not let the clipboard be read -- so a paste
 * can carry on as a paste of text.
 */
export async function pasteReferenceImage(store: EditorStore): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.read) return false;
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith("image/"));
      if (!type) continue;
      await loadReferenceFile(store, await item.getType(type));
      return true;
    }
  } catch {
    // Refused, or empty. Either way there is no picture to set.
  }
  return false;
}

/**
 * Where a picture can be loaded from: a data URL as it is, a kept
 * picture through the desktop host as a blob URL. Null when it cannot be
 * had here -- a kept name with no host to ask, or no picture by that name
 * on this computer.
 */
export async function resolveSource(src: string): Promise<{ url: string; blob: boolean } | null> {
  if (isEmbeddedReference(src)) return { url: src, blob: false };
  const host = typeof window === "undefined" ? undefined : window.asciiPlates;
  if (!isKeptReferenceName(src) || !host) return null;
  const kept = await host.readReference(src).catch(() => null);
  if (!kept) return null;
  return { url: URL.createObjectURL(new Blob([kept.bytes], { type: kept.type })), blob: true };
}

/**
 * The picture, decoded for the canvas to draw, or null until it has.
 *
 * Decoded once per picture rather than on every draw: a data URL handed
 * to a fresh image each frame would decode the whole photograph again
 * every time the pointer moved.
 *
 * A picture that cannot be had is dropped from the plate, quietly, as
 * though it had never been set. While a new source loads, the last
 * picture stays up: the usual new source is the same picture by the name
 * it has just been kept under, and blanking it for a moment would flicker.
 */
export function useReferenceImage(store: EditorStore, src: string | null): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    void resolveSource(src).then((source) => {
      if (!source) {
        if (live) store.forgetReference(src);
        return;
      }
      // A decoded image keeps its pixels, so the blob URL is let go as
      // soon as it has been read, whichever way that went.
      const done = () => {
        if (source.blob) URL.revokeObjectURL(source.url);
      };
      if (!live) {
        done();
        return;
      }
      const image = new Image();
      image.onload = () => {
        done();
        if (live) setLoaded({ src, image });
      };
      image.onerror = () => {
        done();
        if (live) store.forgetReference(src);
      };
      image.src = source.url;
    });
    return () => {
      live = false;
    };
  }, [store, src]);
  if (!src || !loaded) return null;
  return loaded.image;
}
