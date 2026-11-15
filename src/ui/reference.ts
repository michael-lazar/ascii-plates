/**
 * Bringing in a picture to trace from: a file chosen, a file dropped on
 * the window, or an image on the clipboard.
 *
 * Every route ends in the same place. The file is read into a data URL --
 * which is what the plate saves, so a plate carries its picture with it
 * -- decoded once to learn its size, and handed to the store to be fitted
 * to the canvas.
 */

import { useEffect, useState } from "react";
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

/** Ask for a picture with the system's file picker. */
export function chooseReferenceImage(store: EditorStore): void {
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
 * The picture, decoded for the canvas to draw, or null until it has.
 *
 * Decoded once per picture rather than on every draw: a data URL handed
 * to a fresh image each frame would decode the whole photograph again
 * every time the pointer moved.
 */
export function useReferenceImage(src: string | null): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    const image = new Image();
    image.onload = () => {
      if (live) setLoaded({ src, image });
    };
    image.src = src;
    return () => {
      live = false;
    };
  }, [src]);
  return loaded && loaded.src === src ? loaded.image : null;
}
