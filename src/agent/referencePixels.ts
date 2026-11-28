/**
 * The reference image's colours, read cell by cell.
 *
 * Only a page can decode a picture, so the pixels are handed in by the
 * host; this maps between where the picture sits on the canvas, in
 * cells, and its own pixels, so a script can ask what colour is under a
 * cell and paint it.
 */

import type { Rect } from "@/core/border";
import { type ColorRef, directColor } from "@/core/colors";

/** A decoded picture: RGBA, four bytes a pixel, a row at a time. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface ReferenceSampler {
  /** Where the picture sits, in cells. It may reach outside the canvas. */
  rect: Rect;
  /** The picture's own size, in pixels. */
  naturalWidth: number;
  naturalHeight: number;
  /** The colour at a point, in cell coordinates (fractions allowed). Null off the picture or where it is clear. */
  at(x: number, y: number): ColorRef | null;
  /** The average colour over an area, in cell coordinates. Null where none of it is on the picture. */
  average(x: number, y: number, width: number, height: number): ColorRef | null;
}

/** A sampler over a decoded picture placed at `rect`. */
export function createSampler(pixels: Pixels, rect: Rect): ReferenceSampler {
  const { width, height, data } = pixels;
  const toPixelX = (x: number) => ((x - rect.x) / rect.width) * width;
  const toPixelY = (y: number) => ((y - rect.y) / rect.height) * height;

  return {
    rect,
    naturalWidth: width,
    naturalHeight: height,

    at(x, y) {
      const px = Math.floor(toPixelX(x));
      const py = Math.floor(toPixelY(y));
      if (px < 0 || py < 0 || px >= width || py >= height) return null;
      const i = (py * width + px) * 4;
      if (data[i + 3]! === 0) return null;
      return directColor(data[i]!, data[i + 1]!, data[i + 2]!);
    },

    average(x, y, w, h) {
      const x0 = Math.max(0, Math.floor(toPixelX(x)));
      const y0 = Math.max(0, Math.floor(toPixelY(y)));
      const x1 = Math.min(width, Math.max(x0 + 1, Math.ceil(toPixelX(x + w))));
      const y1 = Math.min(height, Math.max(y0 + 1, Math.ceil(toPixelY(y + h))));
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const i = (py * width + px) * 4;
          // Weighted by how opaque each pixel is, so a soft edge fades rather than greys.
          const a = data[i + 3]! / 255;
          r += data[i]! * a;
          g += data[i + 1]! * a;
          b += data[i + 2]! * a;
          weight += a;
        }
      }
      if (weight === 0) return null;
      return directColor(Math.round(r / weight), Math.round(g / weight), Math.round(b / weight));
    },
  };
}
