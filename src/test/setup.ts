/**
 * jsdom setup for the component suite.
 *
 * jsdom has no layout engine and no canvas, so the few browser APIs the
 * editor leans on are filled in here. They are deliberately thin: enough
 * for a component to mount, lay out and draw without throwing, and no more.
 * Anything a test needs to assert on is recorded rather than faked away --
 * see `recordedCalls` on the stub 2D context.
 */

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// --------------------------------------------------------------- observers

class StubResizeObserver implements ResizeObserver {
  private readonly callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe(): void {
    // Fire once on observe, the way a real observer does for an element that
    // already has a box. The canvas sizes itself off this first call.
    this.callback([], this);
  }
  unobserve(): void {}
  disconnect(): void {}
}

globalThis.ResizeObserver ??= StubResizeObserver as unknown as typeof ResizeObserver;

// ----------------------------------------------------------------- canvas

export interface StubContext {
  /** `mode` is the composite mode in force, for marks drawn as an inverse. */
  recordedCalls: Array<{ name: string; args: unknown[]; mode?: string }>;
  fillTexts: Array<{ text: string; x: number; y: number }>;
}

/** Every 2D context handed out, so a test can inspect what was drawn. */
export const canvasContexts: StubContext[] = [];

const RECORDED = [
  "save",
  "restore",
  "clearRect",
  "fillRect",
  "strokeRect",
  "beginPath",
  "moveTo",
  "lineTo",
  "stroke",
  "setLineDash",
  "setTransform",
  "scale",
  "translate",
  "closePath",
  "fill",
  "rect",
  "clip",
] as const;

function createStubContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D & StubContext {
  const recordedCalls: StubContext["recordedCalls"] = [];
  const fillTexts: StubContext["fillTexts"] = [];

  const context = {
    canvas,
    recordedCalls,
    fillTexts,
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    lineDashOffset: 0,
    font: "10px monospace",
    textAlign: "left" as CanvasTextAlign,
    textBaseline: "alphabetic" as CanvasTextBaseline,
    globalAlpha: 1,
    globalCompositeOperation: "source-over" as GlobalCompositeOperation,
    fillText(text: string, x: number, y: number) {
      fillTexts.push({ text, x, y });
      recordedCalls.push({ name: "fillText", args: [text, x, y] });
    },
    strokeText() {},
    // A fixed advance keeps cell metrics deterministic: 0.6em, which is what
    // measureCell falls back to anyway, so sized output matches the headless
    // case exactly.
    measureText(text: string) {
      const size = Number.parseFloat(context.font) || 10;
      return { width: size * 0.6 * [...text].length } as TextMetrics;
    },
    createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
      width: w,
      height: h,
    }),
    putImageData() {},
    drawImage() {},
  } as unknown as CanvasRenderingContext2D & StubContext;

  for (const name of RECORDED) {
    (context as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
      recordedCalls.push({ name, args, mode: context.globalCompositeOperation });
    };
  }

  canvasContexts.push(context);
  return context;
}

HTMLCanvasElement.prototype.getContext = function getContext(
  this: HTMLCanvasElement,
  kind: string,
) {
  return kind === "2d" ? createStubContext(this) : null;
} as HTMLCanvasElement["getContext"];

HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
HTMLCanvasElement.prototype.toBlob = function toBlob(callback: BlobCallback) {
  callback(new Blob([new Uint8Array([0])], { type: "image/png" }));
};

// ------------------------------------------------------------ pointer API

// jsdom ships no PointerEvent, and no capture methods on Element.
if (typeof globalThis.PointerEvent === "undefined") {
  class StubPointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 1;
      this.pointerType = params.pointerType ?? "mouse";
      this.isPrimary = params.isPrimary ?? true;
    }
  }
  globalThis.PointerEvent = StubPointerEvent as unknown as typeof PointerEvent;
}

const captured = new WeakMap<Element, Set<number>>();
Element.prototype.setPointerCapture = function setPointerCapture(id: number) {
  const ids = captured.get(this) ?? new Set<number>();
  ids.add(id);
  captured.set(this, ids);
};
Element.prototype.releasePointerCapture = function releasePointerCapture(id: number) {
  captured.get(this)?.delete(id);
};
Element.prototype.hasPointerCapture = function hasPointerCapture(id: number) {
  return captured.get(this)?.has(id) ?? false;
};

// ------------------------------------------------------------------ misc

globalThis.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent: () => false,
})) as unknown as typeof globalThis.matchMedia;

URL.createObjectURL ??= () => "blob:stub";
URL.revokeObjectURL ??= () => {};

// jsdom implements Blob but not its newer read methods, which is how a
// dropped or picked file is read.
if (typeof Blob.prototype.text !== "function") {
  Blob.prototype.text = function text(this: Blob) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(String(reader.result));
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error("could not read blob"));
      };
      reader.readAsText(this);
    });
  };
}
if (typeof Blob.prototype.arrayBuffer !== "function") {
  Blob.prototype.arrayBuffer = function arrayBuffer(this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(reader.result as ArrayBuffer);
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error("could not read blob"));
      };
      reader.readAsArrayBuffer(this);
    });
  };
}

// jsdom reports every element as zero-sized. The canvas bails out of fitting
// and drawing at zero width, so give elements a usable box by default.
Object.defineProperty(HTMLElement.prototype, "clientWidth", {
  configurable: true,
  get(this: HTMLElement) {
    return this.classList.contains("canvas-area") ? 800 : 0;
  },
});
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get(this: HTMLElement) {
    return this.classList.contains("canvas-area") ? 600 : 0;
  },
});

// getBoundingClientRect drives pixel-to-cell conversion, so the canvas needs
// a box with a known origin for pointer tests to land on predictable cells.
Element.prototype.getBoundingClientRect = function getBoundingClientRect(this: Element) {
  const isCanvas = this instanceof HTMLCanvasElement;
  const width = isCanvas ? 800 : 0;
  const height = isCanvas ? 600 : 0;
  return {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect;
};

// ------------------------------------------------------------- lifecycle

afterEach(() => {
  cleanup();
  canvasContexts.length = 0;
  vi.restoreAllMocks();
  window.localStorage.clear();
});
