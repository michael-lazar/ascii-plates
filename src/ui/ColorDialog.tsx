/**
 * The colour window: any colour at all.
 *
 * The same window whatever it was opened for -- a channel of the brush, a
 * palette slot, a swatch -- with the same title, so it reads as one tool.
 * What it is changing shows at the bottom instead, as the colour it
 * started from beside the one chosen. Two ways in: True Color, a spectrum
 * with the RGB values beside it, and 256, the fixed colours of the
 * 256-colour table. Nothing happens until OK.
 */

import { useId, useRef, useState } from "react";
import {
  type ColorRef,
  directColor,
  directFromHex,
  extendedHex,
  hexToRgb,
  INDEXED_SIZE,
  indexedHex,
  isIndexedColor,
  PALETTE_SIZE,
  toHex,
} from "@/core/colors";
import { Modal } from "@/ui/Modal";

type Tab = "true" | "indexed";

const CHANNELS = ["R", "G", "B"] as const;
const CHANNEL_KEYS = ["r", "g", "b"] as const;

/** Where the grey ramp starts: 232..255 sit apart from the cube. */
const GREY_START = 232;

/** The six levels each axis of the cube steps through. */
const CUBE_STEPS = 6;

/** Cube layers by lightness: r + g + b runs 0..15 over the cube. */
const LAYERS = 3 * (CUBE_STEPS - 1) + 1;

type Hsv = [h: number, s: number, v: number];

function rgbToHsv([r, g, b]: readonly number[]): Hsv {
  const [rr, gg, bb] = [r! / 255, g! / 255, b! / 255];
  const max = Math.max(rr, gg, bb);
  const d = max - Math.min(rr, gg, bb);
  let h = 0;
  if (d > 0) {
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb([h, s, v]: Hsv): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

/** An index's place in the cube: its red, green and blue steps. */
function cubeSteps(index: number): [number, number, number] {
  const i = index - PALETTE_SIZE;
  return [Math.floor(i / 36), Math.floor(i / 6) % 6, i % 6];
}

function layerOf(color: ColorRef): number {
  if (!isIndexedColor(color) || color >= GREY_START) return Math.floor(LAYERS / 2);
  const [r, g, b] = cubeSteps(color);
  return r + g + b;
}

/** The grey a lightness layer stands for, to colour its step on the strip. */
function layerGrey(layer: number): string {
  const levels = [0, 95, 135, 175, 215, 255];
  const t = layer / 3;
  const lo = Math.min(Math.floor(t), 5);
  const hi = Math.min(lo + 1, 5);
  return toHex(Array(3).fill(levels[lo]! + (t - Math.floor(t)) * (levels[hi]! - levels[lo]!)));
}

/*
 * The cube seen down its grey axis, from black toward white: red, green
 * and blue a third of a turn apart, so hue runs around and colour gets
 * stronger toward the edge. One layer of equal r + g + b at a time, each
 * colour a hexagon on a triangular lattice. The middle layers are full
 * hexagons of up to 27 cells; the ends shrink to the one black and the
 * one white.
 */
const CELL = 13;
const AXES = [
  [0, -1],
  [-Math.sqrt(3) / 2, 0.5],
  [Math.sqrt(3) / 2, 0.5],
] as const;
const HEX_SIZE = 2 * (CUBE_STEPS * CELL) + 4;

function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 180) * (60 * k - 90);
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

function layerCells(layer: number): Array<{ index: number; x: number; y: number }> {
  const cells = [];
  const mid = HEX_SIZE / 2;
  for (let r = 0; r < CUBE_STEPS; r++) {
    for (let g = 0; g < CUBE_STEPS; g++) {
      const b = layer - r - g;
      if (b < 0 || b >= CUBE_STEPS) continue;
      cells.push({
        index: PALETTE_SIZE + 36 * r + 6 * g + b,
        x: mid + CELL * (r * AXES[0][0] + g * AXES[1][0] + b * AXES[2][0]),
        y: mid + CELL * (r * AXES[0][1] + g * AXES[1][1] + b * AXES[2][1]),
      });
    }
  }
  return cells;
}

const GREYS: readonly number[] = Array.from(
  { length: INDEXED_SIZE - GREY_START },
  (_, i) => GREY_START + i,
);

/** What each field shows; a field being typed in can hold a non-colour for a while. */
interface Drafts {
  r: string;
  g: string;
  b: string;
  hex: string;
  index: string;
}

function draftsFor(color: ColorRef): Drafts {
  const hex = extendedHex(color) ?? "#000000";
  const [r, g, b] = hexToRgb(hex);
  return {
    r: String(r),
    g: String(g),
    b: String(b),
    hex: hex.slice(1),
    index: isIndexedColor(color) ? String(color) : "",
  };
}

/**
 * Follow a press across a well until it lets go, as fractions of the
 * well's width and height.
 */
function dragIn(event: React.PointerEvent<HTMLElement>, onMove: (x: number, y: number) => void) {
  const well = event.currentTarget;
  const at = (e: { clientX: number; clientY: number }) => {
    const box = well.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    onMove(
      clamp((e.clientX - box.left) / (box.width || 1)),
      clamp((e.clientY - box.top) / (box.height || 1)),
    );
  };
  well.setPointerCapture?.(event.pointerId);
  at(event);
  const move = (e: PointerEvent) => {
    at(e);
  };
  const up = () => {
    well.removeEventListener("pointermove", move);
    well.removeEventListener("pointerup", up);
    well.removeEventListener("pointercancel", up);
  };
  well.addEventListener("pointermove", move);
  well.addEventListener("pointerup", up);
  well.addEventListener("pointercancel", up);
}

interface ColorDialogProps {
  /** The colour it opens on: a fixed or a direct one. */
  initial: ColorRef;
  /** What is being changed, as it looks now: a CSS background. */
  current: string;
  onChoose: (color: ColorRef) => void;
  onClose: () => void;
  /** Offered when the window is opened on something that can be removed. */
  onDelete?: (() => void) | undefined;
}

export function ColorDialog({
  initial,
  current,
  onChoose,
  onClose,
  onDelete,
}: ColorDialogProps): React.ReactElement {
  const [color, setColorState] = useState(initial);
  const [tab, setTab] = useState<Tab>(isIndexedColor(initial) ? "indexed" : "true");
  // Kept apart from the colour so a hue survives being dragged to grey,
  // and in a ref as well so a drag reads where it has got to.
  const [hsv, setHsvState] = useState<Hsv>(() => rgbToHsv(hexToRgb(extendedHex(initial)!)));
  const hsvRef = useRef(hsv);
  const setHsv = (next: Hsv) => {
    hsvRef.current = next;
    setHsvState(next);
  };
  const [drafts, setDrafts] = useState<Drafts>(() => draftsFor(initial));
  const [layer, setLayer] = useState(() => layerOf(initial));
  const systemRef = useRef<HTMLInputElement>(null);
  const indexHelpId = useId();

  const hex = extendedHex(color) ?? "#000000";

  /** Take a colour, refreshing every field but the one it was typed into. */
  const setColor = (next: ColorRef, typedIn?: keyof Drafts, nextHsv?: Hsv) => {
    setColorState(next);
    const fresh = draftsFor(next);
    setDrafts((old) => (typedIn ? { ...fresh, [typedIn]: old[typedIn] } : fresh));
    if (nextHsv) {
      setHsv(nextHsv);
    } else {
      const [h, s, v] = rgbToHsv(hexToRgb(extendedHex(next)!));
      setHsv([s > 0 ? h : hsvRef.current[0], s, v]);
    }
    if (isIndexedColor(next) && next < GREY_START) setLayer(layerOf(next));
  };

  const fromHsv = (next: Hsv) => {
    const [r, g, b] = hsvToRgb(next);
    setColor(directColor(r, g, b), undefined, next);
  };

  const typeChannel = (channel: number, value: string) => {
    const key = CHANNEL_KEYS[channel]!;
    const digits = value.replace(/\D/g, "").slice(0, 3);
    setDrafts((old) => ({ ...old, [key]: digits }));
    if (digits === "") return;
    const rgb = hexToRgb(hex);
    rgb[channel] = Math.min(255, Number(digits));
    setColor(directColor(rgb[0], rgb[1], rgb[2]), key);
  };

  const typeHex = (value: string) => {
    setDrafts((old) => ({ ...old, hex: value }));
    const typed = directFromHex(value);
    if (typed !== null) setColor(typed, "hex");
  };

  const typeIndex = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 3);
    setDrafts((old) => ({ ...old, index: digits }));
    const n = Number(digits);
    // Out of range is not applied; leaving the field puts the index back.
    if (digits !== "" && n >= PALETTE_SIZE && n < INDEXED_SIZE) setColor(n, "index");
  };

  /** The arrow keys in the Index field: the next index along, or the first one in. */
  const stepIndex = (by: 1 | -1) => {
    if (!isIndexedColor(color)) {
      setColor(by > 0 ? PALETTE_SIZE : INDEXED_SIZE - 1);
      return;
    }
    setColor(Math.max(PALETTE_SIZE, Math.min(INDEXED_SIZE - 1, color + by)));
  };

  const pick = (index: number) => ({
    onClick: () => {
      setColor(index);
    },
    onDoubleClick: () => {
      onChoose(index);
    },
  });

  const channelField = (name: (typeof CHANNELS)[number], channel: number) => {
    const key = CHANNEL_KEYS[channel]!;
    return (
      <label key={name} className="color-field">
        <span className="color-field-label">{name}</span>
        <input
          type="text"
          inputMode="numeric"
          className="color-number"
          maxLength={3}
          value={drafts[key]}
          onChange={(event) => {
            typeChannel(channel, event.target.value);
          }}
          onBlur={() => {
            setDrafts(draftsFor(color));
          }}
        />
      </label>
    );
  };

  const selected = isIndexedColor(color) && color < GREY_START ? color : null;
  const cells = layerCells(layer);
  const ring = cells.find((cell) => cell.index === selected);

  return (
    <Modal
      title="Color"
      className="modal-narrow color-window"
      onClose={onClose}
      onSubmit={() => {
        onChoose(color);
      }}
    >
      <div className="color-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "true"}
          onClick={() => {
            setTab("true");
          }}
        >
          True Color
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "indexed"}
          onClick={() => {
            setTab("indexed");
          }}
        >
          256 Color
        </button>
      </div>

      <div className="color-tab-body" role="tabpanel">
        {tab === "true" ? (
          <>
            <div className="color-pick-row">
              <div
                className="color-well color-spectrum"
                aria-hidden="true"
                style={{ backgroundColor: toHex(hsvToRgb([hsv[0], 1, 1])) }}
                onPointerDown={(event) => {
                  dragIn(event, (x, y) => {
                    fromHsv([hsvRef.current[0], x, 1 - y]);
                  });
                }}
              >
                <span
                  className="color-spectrum-ring"
                  style={{
                    left: `${hsv[1] * 100}%`,
                    top: `${(1 - hsv[2]) * 100}%`,
                    background: hex,
                  }}
                />
              </div>
              <div
                className="color-well color-hue"
                aria-hidden="true"
                onPointerDown={(event) => {
                  dragIn(event, (_, y) => {
                    const [, sat, val] = hsvRef.current;
                    fromHsv([Math.min(359.9, y * 360), sat, val]);
                  });
                }}
              >
                <span className="color-bar-mark" style={{ top: `${(hsv[0] / 360) * 100}%` }} />
              </div>
            </div>
            <div className="color-fields">
              {CHANNELS.map(channelField)}
              <label className="color-field">
                <span className="color-field-label">Hex</span>
                <span className="color-hex">
                  <span aria-hidden="true">#</span>
                  <input
                    type="text"
                    aria-label="Hex"
                    maxLength={7}
                    spellCheck={false}
                    value={drafts.hex}
                    onFocus={(event) => {
                      event.currentTarget.select();
                    }}
                    onChange={(event) => {
                      typeHex(event.target.value);
                    }}
                    onBlur={() => {
                      setDrafts(draftsFor(color));
                    }}
                  />
                </span>
              </label>
            </div>
            <div className="color-system">
              {/*
               * The system's own picker -- the Colors window on macOS --
               * through the one door a page has to it. It answers into
               * this window rather than past it, so OK still decides.
               */}
              <input
                ref={systemRef}
                type="color"
                className="hidden-input"
                tabIndex={-1}
                aria-hidden="true"
                value={hex}
                onChange={(event) => {
                  const picked = directFromHex(event.target.value);
                  if (picked !== null) setColor(picked);
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const input = systemRef.current;
                  if (!input) return;
                  try {
                    input.showPicker();
                  } catch {
                    input.click();
                  }
                }}
              >
                System Picker…
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="color-pick-row">
              <div className="color-well color-cube">
                {/* biome-ignore lint/a11y/useSemanticElements: an SVG cannot hold a fieldset */}
                <svg
                  width={HEX_SIZE}
                  height={HEX_SIZE}
                  viewBox={`0 0 ${HEX_SIZE} ${HEX_SIZE}`}
                  role="group"
                  aria-label={`Color cube, lightness ${layer + 1} of ${LAYERS}`}
                >
                  {cells.map((cell) => (
                    // The cells are hexagons, which a button cannot be drawn
                    // as. The keyboard way in is the Index field below.
                    // biome-ignore lint/a11y/useSemanticElements: a hexagon in an SVG
                    <polygon
                      key={cell.index}
                      role="button"
                      aria-label={String(cell.index)}
                      aria-pressed={cell.index === selected}
                      points={hexPoints(cell.x, cell.y, CELL * 0.97)}
                      fill={indexedHex(cell.index)}
                      {...pick(cell.index)}
                    >
                      <title>{`${cell.index} ${indexedHex(cell.index)}`}</title>
                    </polygon>
                  ))}
                  {/* A ring rather than a bigger cell, so nothing moves. */}
                  {ring ? (
                    <g pointerEvents="none">
                      <polygon
                        points={hexPoints(ring.x, ring.y, CELL * 0.86)}
                        fill="none"
                        stroke="#000"
                        strokeWidth={2}
                      />
                      <polygon
                        points={hexPoints(ring.x, ring.y, CELL * 0.62)}
                        fill="none"
                        stroke="#fff"
                        strokeWidth={1.5}
                      />
                    </g>
                  ) : null}
                </svg>
              </div>
              {/*
               * Pressed and dragged like the hue bar beside the spectrum:
               * the step under the pointer is the one shown, all the way
               * along. The buttons stay for anything that clicks one.
               */}
              <div
                className="color-well color-layers"
                onPointerDown={(event) => {
                  dragIn(event, (_, y) => {
                    const row = Math.min(LAYERS - 1, Math.floor(y * LAYERS));
                    setLayer(LAYERS - 1 - row);
                  });
                }}
              >
                {Array.from({ length: LAYERS }, (_, i) => LAYERS - 1 - i).map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    tabIndex={-1}
                    aria-label={`Lightness ${entry + 1} of ${LAYERS}`}
                    aria-pressed={entry === layer}
                    style={{ background: layerGrey(entry) }}
                    onClick={() => {
                      setLayer(entry);
                    }}
                  />
                ))}
                <span
                  className="color-bar-mark"
                  style={{ top: `${((LAYERS - 1 - layer + 0.5) / LAYERS) * 100}%` }}
                />
              </div>
            </div>
            <div className="color-well color-greys">
              {GREYS.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  tabIndex={-1}
                  aria-label={String(entry)}
                  aria-pressed={entry === color}
                  title={`${entry} ${indexedHex(entry)}`}
                  style={{ background: indexedHex(entry) }}
                  {...pick(entry)}
                />
              ))}
            </div>
            <div className="color-fields">
              <label className="color-field">
                <span className="color-field-label">Index</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="color-number"
                  maxLength={3}
                  aria-describedby={indexHelpId}
                  value={drafts.index}
                  onChange={(event) => {
                    typeIndex(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                      event.preventDefault();
                      stepIndex(event.key === "ArrowUp" ? 1 : -1);
                    }
                  }}
                  onBlur={() => {
                    setDrafts(draftsFor(color));
                  }}
                />
              </label>
              {/* Said rather than tucked in a tooltip: the range is not obvious. */}
              <p id={indexHelpId} className="color-field-help">
                ANSI 256-color index, from 16 to 255.
              </p>
            </div>
          </>
        )}
      </div>

      {/* Each half named above itself, so the labels read as theirs. */}
      <div className="color-compare">
        <span className="color-field-label">New</span>
        <span className="color-field-label">Current</span>
        <div className="color-well color-compare-well">
          <span data-testid="color-new" style={{ background: hex }} />
          <span data-testid="color-current" style={{ background: current }} />
        </div>
      </div>

      <div className="row modal-actions">
        {onDelete ? (
          <button type="button" onClick={onDelete}>
            Delete
          </button>
        ) : null}
        <span className="grow" />
        <button type="submit" className="color-action">
          OK
        </button>
        <button type="button" className="color-action" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
