/**
 * The canvas's own pointers: a crosshair, the same crosshair with a small
 * + or - beside it, and a pipette.
 *
 * The crosshair is our copy of the Mac's (`NSCursor.crosshair`), measured
 * from it: 24 points, hot spot (11, 11), a one-point line of #232323 from
 * 5 to 18 whose last half-point at each end is #555, a one-point white
 * halo with corners of radius 1.5, and a shadow one point down, blur 2,
 * 40% black. It is drawn rather than taken from the system so that the
 * others, built from the same ink, halo and shadow, always match the one
 * they replace -- on every platform, where the system's crosshair differs.
 *
 * A ring round the middle, the arms stopping at it, is the Stamp's while a
 * press would pick up cells rather than lay them.
 *
 * The + and - are what Photoshop's selection pointers and the pen tools
 * of Illustrator and Figma show (from memory), set clear of the arms' tips
 * so they read as a mark beside the crosshair rather than part of it. The
 * pipette is a whole pointer of its own, hot spot at its tip, because
 * picking up is a different act, not a variant of drawing: its body runs
 * up and to the right, off the cell being picked, which the canvas
 * outlines anyway.
 *
 * Each is drawn once, at 1x and 2x, and set on the root as a CSS custom
 * property the stylesheet reads; see `.canvas-area canvas` in styles.css.
 * Where a canvas cannot be drawn on, nothing is set and the system's
 * crosshair stands in.
 */

import type { CanvasPointer } from "@/state/interactions";

/** The custom property each pointer is set on. */
export const POINTER_PROPERTY: Record<CanvasPointer, string> = {
  cross: "--pointer-cross",
  pick: "--pointer-pick",
  add: "--pointer-add",
  subtract: "--pointer-subtract",
  take: "--pointer-take",
};

/** The image's size in points: room for a badge beside the crosshair. Chromium refuses larger pointers near the window's edge. */
const SIZE = 32;
const INK = "#232323";
const END_INK = "#555555";
const HALO = 1;
const HALO_RADIUS = 1.5;
const SHADOW = { alpha: 0.4, offset: 1, blur: 2 };

/** The crosshair's arms, in points, and where they cross. */
const ARM = { from: 5, to: 18, at: 11, end: 0.5 };
const CROSS_HOT_SPOT = [11, 11] as const;
/** The radius of the Stamp's pick-up ring, in points: the arms stop at it. */
const TAKE_RING = 4;

/** A badge's box: 7 points, its corner past the arms' tips. */
const BADGE = { at: 17, size: 7, weight: 1 };

/** The pipette, along its own axis from the tip: hot spot at the tip. */
const PIPETTE_TIP = [4, 19] as const;
const PIPETTE = { barrel: [0.55, 1.25], length: 9, collar: [1.6, 2.5], neck: 1.5, bulb: [6, 2.2] };

type Draw = (g: CanvasRenderingContext2D) => void;

function canvasOf(scale: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE * scale;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no 2d context");
  return [canvas, g];
}

function roundedBox(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
  g.fill();
}

/** The crosshair, halo and ink, in points on a context scaled to them. */
/**
 * The crosshair, halo and ink, in points on a context scaled to them.
 *
 * With a ring, the arms stop at it and the middle is left clear: the
 * Stamp's pointer while a press would pick up, as Photoshop's Clone
 * Stamp shows a circled crosshair while Alt samples (from memory). Halos
 * go down first and ink on top, so ring and arms join as one shape.
 */
function drawCross(g: CanvasRenderingContext2D, ring = 0): void {
  const { from, to, at, end } = ARM;
  const mid = at + 0.5;
  // Each arm as [start, stop, whether each end is an outer tip].
  const runs: Array<[number, number, boolean, boolean]> = ring
    ? [
        [from, mid - ring, true, false],
        [mid + ring, to, false, true],
      ]
    : [[from, to, true, true]];
  g.fillStyle = "#ffffff";
  for (const [a, b] of runs) {
    roundedBox(g, a - HALO, at - HALO, b - a + 2 * HALO, 1 + 2 * HALO, HALO_RADIUS);
    roundedBox(g, at - HALO, a - HALO, 1 + 2 * HALO, b - a + 2 * HALO, HALO_RADIUS);
  }
  const circle = (width: number, colour: string) => {
    g.beginPath();
    g.arc(mid, mid, ring, 0, Math.PI * 2);
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.stroke();
  };
  if (ring) circle(1 + 2 * HALO, "#ffffff");
  for (const [a, b, outerStart, outerEnd] of runs) {
    // The last half-point of an outer tip is lighter, as the Mac's is.
    g.fillStyle = END_INK;
    g.fillRect(a, at, b - a, 1);
    g.fillRect(at, a, 1, b - a);
    const a2 = outerStart ? a + end : a;
    const b2 = outerEnd ? b - end : b;
    g.fillStyle = INK;
    g.fillRect(a2, at, b2 - a2, 1);
    g.fillRect(at, a2, 1, b2 - a2);
  }
  if (ring) circle(1, INK);
}

/** A white halo round whatever ink is on the canvas: the ink pushed out in a circle, then whitened. */
function haloOf(ink: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const [halo, g] = canvasOf(scale);
  const steps = 24;
  for (let k = 0; k < steps; k++) {
    const angle = (k / steps) * Math.PI * 2;
    for (const reach of [1, 0.5]) {
      g.drawImage(
        ink,
        Math.cos(angle) * HALO * scale * reach,
        Math.sin(angle) * HALO * scale * reach,
      );
    }
  }
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, halo.width, halo.height);
  return halo;
}

/** Ink drawn in points, with a halo round it laid on the canvas first. */
function withHalo(g: CanvasRenderingContext2D, scale: number, draw: Draw): void {
  const [ink, k] = canvasOf(scale);
  k.scale(scale, scale);
  k.fillStyle = INK;
  draw(k);
  g.drawImage(haloOf(ink, scale), 0, 0);
  g.drawImage(ink, 0, 0);
}

const plus: Draw = (g) => {
  const { at, size, weight } = BADGE;
  const mid = at + (size - weight) / 2;
  g.fillRect(at, mid, size, weight);
  g.fillRect(mid, at, weight, size);
};

const minus: Draw = (g) => {
  const { at, size, weight } = BADGE;
  g.fillRect(at, at + (size - weight) / 2, size, weight);
};

const pipette: Draw = (g) => {
  const { barrel, length, collar, neck, bulb } = PIPETTE;
  const [tipHalf, baseHalf] = barrel as [number, number];
  const [collarLength, collarHalf] = collar as [number, number];
  const [bulbLength, bulbHalf] = bulb as [number, number];
  g.save();
  g.translate(PIPETTE_TIP[0], PIPETTE_TIP[1]);
  g.rotate(-Math.PI / 4);
  // A barrel tapering to a rounded tip.
  g.beginPath();
  g.moveTo(0, -tipHalf);
  g.lineTo(length, -baseHalf);
  g.lineTo(length, baseHalf);
  g.lineTo(0, tipHalf);
  g.arc(0, 0, tipHalf, Math.PI / 2, Math.PI * 1.5);
  g.fill();
  roundedBox(g, length, -collarHalf, collarLength, collarHalf * 2, 0.5);
  g.fillRect(length + collarLength, -neck / 2 - 0.2, 1.2, neck + 0.4);
  roundedBox(g, length + collarLength + 1.1, -bulbHalf, bulbLength, bulbHalf * 2, bulbHalf);
  g.restore();
};

/** Lay a shadow under the drawing, as the system's own pointers have. */
function shadowed(drawing: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const [out, g] = canvasOf(scale);
  g.shadowColor = `rgba(0, 0, 0, ${SHADOW.alpha})`;
  g.shadowOffsetY = SHADOW.offset * scale;
  g.shadowBlur = SHADOW.blur * scale;
  g.drawImage(drawing, 0, 0);
  g.shadowColor = "transparent";
  g.drawImage(drawing, 0, 0);
  return out;
}

function render(pointer: CanvasPointer, scale: number): string {
  const [drawing, g] = canvasOf(scale);
  if (pointer === "pick") {
    withHalo(g, scale, pipette);
  } else {
    g.save();
    g.scale(scale, scale);
    drawCross(g, pointer === "take" ? TAKE_RING : 0);
    g.restore();
    if (pointer === "add") withHalo(g, scale, plus);
    if (pointer === "subtract") withHalo(g, scale, minus);
  }
  return shadowed(drawing, scale).toDataURL("image/png");
}

/** The CSS `cursor` value for a pointer, or null when this browser takes none of the forms. */
export function pointerCss(pointer: CanvasPointer): string | null {
  const [x, y] = pointer === "pick" ? PIPETTE_TIP : CROSS_HOT_SPOT;
  const one = render(pointer, 1);
  const two = render(pointer, 2);
  const candidates = [
    `image-set(url("${one}") 1x, url("${two}") 2x) ${x} ${y}, crosshair`,
    `-webkit-image-set(url("${one}") 1x, url("${two}") 2x) ${x} ${y}, crosshair`,
    `url("${one}") ${x} ${y}, crosshair`,
  ];
  return candidates.find((value) => CSS.supports("cursor", value)) ?? null;
}

let installed = false;

/** Draw the pointers and set them on the root, once. */
export function installCanvasPointers(root: HTMLElement = document.documentElement): void {
  if (installed) return;
  installed = true;
  try {
    for (const pointer of Object.keys(POINTER_PROPERTY) as CanvasPointer[]) {
      const value = pointerCss(pointer);
      if (value) root.style.setProperty(POINTER_PROPERTY[pointer], value);
    }
  } catch {
    // No canvas to draw on: the stylesheet falls back to the system's crosshair.
  }
}
