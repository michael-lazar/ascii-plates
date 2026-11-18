/**
 * Character Lookup: a window for finding a character by how it looks.
 *
 * The picker finds a character by its name. This finds one by its shape,
 * drawn on a pad; by its shade, for characters to shade with; or by its
 * color, for the emoji and the few others that have colors of their own.
 * One at a time: each mode is one question, and the results are the
 * closest answers to it, in a grid that picks the way the picker's does.
 *
 * Each mode is a tab, as True Color and 256 Color are in the color window.
 * A tab holds what the mode takes in: one box it draws into, the same size
 * in every tab, and a row of what goes with it. The results and the name
 * of the one under the pointer are the same in every mode, so they sit
 * under the tabs rather than in them. Wide characters is in the tab's row
 * because it sets the cell drawn in as well as the results. Color leaves it
 * out, since every character with colors of its own is two cells wide.
 *
 * It floats over the canvas like a loose panel and is moved by its title.
 * The index it searches is built in the background (see lookupIndex);
 * opened before that is done, it searches what there is so far.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { characterNames, codePointLabel, loadCatalog } from "@/core/characters";
import {
  CELL_COLUMNS,
  CELL_ROWS,
  colorFieldAt,
  type LookupGlyph,
  oklab,
  RENDER_HEIGHT,
  rankByColor,
  rankByShade,
  rankByShape,
} from "@/core/lookup";
import {
  createSketcher,
  documentSurface,
  PEN_WIDTH,
  paintStrokes,
  type Stroke,
} from "@/render/glyphTemplates";
import { PANEL_IDS } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { CLOSE_ICON } from "@/ui/icons";
import { lookupIndex } from "@/ui/lookupIndex";

type Mode = "shape" | "shade" | "color";

const MODES: ReadonlyArray<{ id: Mode; label: string; hint: string }> = [
  { id: "shape", label: "Shape", hint: "Find characters by drawing them" },
  { id: "shade", label: "Shade", hint: "Find characters by how dark they are" },
  { id: "color", label: "Color", hint: "Find characters by color" },
];

/** The input box, every mode alike, in CSS pixels. */
const FIELD_WIDTH = 268;
const FIELD_HEIGHT = 200;

/** One cell's width across the pad: a cell is half as wide as it is tall. */
const CELL_SHARE = (FIELD_HEIGHT * (CELL_COLUMNS / CELL_ROWS)) / FIELD_WIDTH;

/** As many results as fill the grid a few times over. */
const RESULT_LIMIT = 96;

/** Over the floating panels, under the modal at 50. */
const WINDOW_Z = 40 + PANEL_IDS.length;

/** The title bar's height, which is what must stay on screen. */
const TITLE_HEIGHT = 19;

/** Where the window opens the first time: left of the sidebar, under the bars. */
const FIRST_TOP = 64;
const FIRST_GAP = 24;

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/** The part of the pad a sketch of this width is drawn in, across it. */
function cellRegion(width: 1 | 2): [number, number] {
  const share = CELL_SHARE * width;
  return [(1 - share) / 2, (1 + share) / 2];
}

/** A CSS custom property's value on the root. */
function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** A canvas sized to the input box, with its backing store at the screen's density. */
function useFieldCanvas(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) => void,
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(FIELD_WIDTH * dpr);
    canvas.height = Math.round(FIELD_HEIGHT * dpr);
    draw(ctx, canvas.width, canvas.height, dpr);
  });
  return ref;
}

/** Track a press across a canvas, as fractions of its box, until it is let go. */
function trackPointer(
  event: React.PointerEvent<HTMLCanvasElement>,
  onMove: (at: [number, number]) => void,
  onEnd?: () => void,
): void {
  if (event.button !== 0) return;
  const canvas = event.currentTarget;
  canvas.setPointerCapture(event.pointerId);
  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [
      clamp((e.clientX - box.left) / box.width, 0, 1),
      clamp((e.clientY - box.top) / box.height, 0, 1),
    ];
  };
  onMove(at(event));
  const move = (e: PointerEvent) => {
    onMove(at(e));
  };
  const end = () => {
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", end);
    canvas.removeEventListener("pointercancel", end);
    onEnd?.();
  };
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}

export function CharacterLookup(): React.ReactElement | null {
  const { prefs } = useEditor();
  return prefs.showLookup ? <LookupWindow /> : null;
}

function LookupWindow(): React.ReactElement {
  const store = useStore();
  const { prefs } = useEditor();
  const version = useSyncExternalStore(lookupIndex.subscribe, () => lookupIndex.version);

  const [mode, setMode] = useState<Mode>("shape");
  const [chosenWidth, setWidth] = useState<1 | 2>(1);
  const width: 1 | 2 = mode === "color" ? 2 : chosenWidth;
  /** Strokes in pad coordinates, 0 to 1 across the whole pad. */
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  /** The strokes as of the last one let go: what is searched for, so a stroke is not searched at every point of it. */
  const [sketch, setSketch] = useState<Stroke[]>([]);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const [shadeAt, setShadeAt] = useState<[number, number]>([0.5, 0.5]);
  const [colorAt, setColorAt] = useState<[number, number]>([0.4, 0.42]);
  const [hovered, setHovered] = useState<LookupGlyph | null>(null);

  const [names, setNames] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadCatalog().then((catalog) => {
      if (!cancelled) setNames(characterNames(catalog));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const sketcher = useMemo(() => createSketcher(documentSurface), []);
  const color = colorFieldAt(colorAt[0], colorAt[1]);
  const hex = `#${color.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

  /*
   * What the shade or color field is set to, as a swatch with its value on
   * it. The shade is mixed the way the field is painted at that point, and
   * given as a share of the darkest glyph's.
   */
  // biome-ignore lint/correctness/useExhaustiveDependencies: `hex` stands for `color`, and `version` is the trigger
  const swatch = useMemo(() => {
    if (mode === "color") {
      const light = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2] > 140;
      return { label: hex, style: { background: hex, color: light ? "#000" : "#fff" } };
    }
    const dark = lookupIndex.glyphs.length > 0 ? lookupIndex.shadeScale.shadeAt(shadeAt[0]) : 0;
    const ink = 0.85 * dark;
    return {
      label: `${Math.round(dark * 100)}%`,
      style: {
        background: `color-mix(in srgb, var(--text) ${(ink * 100).toFixed(1)}%, var(--field))`,
        color: ink > 0.45 ? "var(--field)" : "var(--text)",
      },
    };
  }, [mode, hex, shadeAt, version]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` is the trigger
  const results = useMemo((): readonly LookupGlyph[] => {
    const glyphs = lookupIndex.glyphs;
    if (mode === "shape") {
      if (sketch.length === 0 || !sketcher) return [];
      const [x0, x1] = cellRegion(width);
      const inCell = sketch.map((stroke) =>
        stroke.map(([x, y]) => [(x - x0) / (x1 - x0), y] as const),
      );
      return rankByShape(glyphs, sketcher(inCell, width), RESULT_LIMIT);
    }
    if (mode === "shade")
      return rankByShade(glyphs, lookupIndex.shadeScale, width, shadeAt, RESULT_LIMIT);
    return rankByColor(glyphs, oklab(color[0], color[1], color[2]), RESULT_LIMIT);
  }, [version, mode, width, sketch, shadeAt, hex, sketcher]);

  // --- the window

  const boxRef = useRef<HTMLElement>(null);
  const position = prefs.lookupPosition ?? {
    x: Math.max(0, window.innerWidth - 268 - 304 - FIRST_GAP),
    y: FIRST_TOP,
  };
  const onScreen = (x: number, y: number) => {
    const w = boxRef.current?.offsetWidth ?? 0;
    return {
      x: clamp(x, 0, Math.max(0, window.innerWidth - w)),
      y: clamp(y, 0, Math.max(0, window.innerHeight - TITLE_HEIGHT)),
    };
  };

  const beginMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const grabX = event.clientX - position.x;
    const grabY = event.clientY - position.y;
    const move = (e: PointerEvent) => {
      const at = onScreen(e.clientX - grabX, e.clientY - grabY);
      store.moveLookup(at.x, at.y);
    };
    const end = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  };

  // A window that shrinks can strand it off the edge.
  useEffect(() => {
    const settle = () => {
      const at = onScreen(position.x, position.y);
      if (at.x !== position.x || at.y !== position.y) store.moveLookup(at.x, at.y);
    };
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
    };
  });

  // --- the three fields

  const padRef = useFieldCanvas((ctx, w, h, dpr) => {
    const [x0, x1] = cellRegion(width);
    ctx.clearRect(0, 0, w, h);
    // Outside the cell, the field's own shadow; the cell is where to draw.
    ctx.fillStyle = token("--chrome-face");
    ctx.fillRect(0, 0, w * x0, h);
    ctx.fillRect(w * x1, 0, w - w * x1, h);
    ctx.strokeStyle = token("--chrome-shadow");
    ctx.lineWidth = dpr;
    ctx.setLineDash([3 * dpr, 4 * dpr]);
    ctx.beginPath();
    ctx.moveTo(w * x0, h / 2);
    ctx.lineTo(w * x1, h / 2);
    for (let i = 0; i < width; i++) {
      const x = w * (x0 + ((x1 - x0) * (i + 0.5)) / width);
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let i = 0; i <= width; i++) {
      const x = Math.round(w * (x0 + ((x1 - x0) * i) / width)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();
    // The ink layer, drawn over the guides on a canvas of its own size.
    const layer = document.createElement("canvas");
    layer.width = w;
    layer.height = h;
    const ink = layer.getContext("2d");
    if (!ink) return;
    paintStrokes(ink, strokes, w, h, PEN_WIDTH * (h / RENDER_HEIGHT), token("--text"));
    ctx.drawImage(layer, 0, 0);
  });

  const shadeRef = useFieldCanvas((ctx, w, h, dpr) => {
    ctx.fillStyle = token("--field");
    ctx.fillRect(0, 0, w, h);
    if (lookupIndex.glyphs.length > 0) {
      // One smooth ramp: at each point, what the glyphs there cover.
      const scale = lookupIndex.shadeScale;
      ctx.fillStyle = token("--text");
      const steps = 96;
      for (let i = 0; i < steps; i++) {
        const x0 = Math.floor((i * w) / steps);
        const x1 = Math.floor(((i + 1) * w) / steps);
        ctx.globalAlpha = 0.85 * scale.shadeAt((i + 0.5) / steps);
        ctx.fillRect(x0, 0, x1 - x0, h);
      }
      ctx.globalAlpha = 1;
    }
    drawMarker(ctx, shadeAt[0] * w, shadeAt[1] * h, dpr);
  });

  const colorRef = useFieldCanvas((ctx, w, h, dpr) => {
    ctx.drawImage(colorFieldImage(), 0, 0, w, h);
    drawMarker(ctx, colorAt[0] * w, colorAt[1] * h, dpr);
  });

  const clearSketch = () => {
    setStrokes([]);
    setSketch([]);
  };

  const describe = (glyph: LookupGlyph) => {
    const label = codePointLabel(glyph.char);
    const name = names?.get(glyph.char);
    return name && name !== label ? `${name}\n${label}` : label;
  };

  return (
    <section
      ref={boxRef}
      className="panel panel-floating lookup"
      aria-label="Character Lookup"
      style={{ left: position.x, top: position.y, zIndex: WINDOW_Z }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && mode === "shape" && strokes.length > 0) {
          event.preventDefault();
          event.stopPropagation();
          clearSketch();
        }
      }}
    >
      <div className="panel-title">
        <div className="panel-grip" onPointerDown={beginMove}>
          <span>Character Lookup</span>
          <span className="title-grip" aria-hidden="true" />
        </div>
        <button
          type="button"
          className="panel-dock"
          aria-label="Close"
          title="Close the window"
          onClick={() => {
            store.toggleLookup();
          }}
        >
          {CLOSE_ICON}
        </button>
      </div>

      <div className="lookup-body">
        <div>
          <div className="tabs" role="tablist" aria-label="Find by">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                title={m.hint}
                onClick={() => {
                  setMode(m.id);
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="tab-body lookup-page" role="tabpanel">
            <div className="well lookup-field">
              <div className="lookup-surface">
                <canvas
                  ref={padRef}
                  hidden={mode !== "shape"}
                  aria-label="Drawing pad"
                  tabIndex={-1}
                  className="lookup-canvas lookup-pad"
                  onPointerDown={(event) => {
                    event.currentTarget.focus();
                    let stroke: Array<[number, number]> = [];
                    const [x0, x1] = cellRegion(width);
                    trackPointer(
                      event,
                      ([x, y]) => {
                        const point: [number, number] = [clamp(x, x0, x1), y];
                        stroke = [...stroke, point];
                        const drawn = stroke;
                        setStrokes((before) =>
                          drawn.length === 1 ? [...before, drawn] : [...before.slice(0, -1), drawn],
                        );
                      },
                      () => {
                        setSketch(strokesRef.current);
                      },
                    );
                  }}
                />
                <canvas
                  ref={shadeRef}
                  hidden={mode !== "shade"}
                  aria-label="Shade"
                  className="lookup-canvas"
                  onPointerDown={(event) => {
                    trackPointer(event, setShadeAt);
                  }}
                />
                <canvas
                  ref={colorRef}
                  hidden={mode !== "color"}
                  aria-label="Color"
                  className="lookup-canvas"
                  onPointerDown={(event) => {
                    trackPointer(event, setColorAt);
                  }}
                />
              </div>
            </div>

            <div className="lookup-row">
              {mode !== "color" && (
                <label className="lookup-wide" title="Find characters two cells wide">
                  <input
                    type="checkbox"
                    checked={width === 2}
                    onChange={(event) => {
                      setWidth(event.target.checked ? 2 : 1);
                    }}
                  />
                  Wide characters
                </label>
              )}
              {mode === "shape" ? (
                <>
                  <button
                    type="button"
                    className="lookup-small"
                    aria-label="Undo stroke"
                    title="Undo the last stroke"
                    disabled={strokes.length === 0}
                    onClick={() => {
                      const fewer = strokes.slice(0, -1);
                      setStrokes(fewer);
                      setSketch(fewer);
                    }}
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    className="lookup-small"
                    aria-label="Clear drawing"
                    title="Clear the drawing (Esc)"
                    disabled={strokes.length === 0}
                    onClick={clearSketch}
                  >
                    Clear
                  </button>
                </>
              ) : (
                <span className="lookup-swatch" style={swatch.style}>
                  {swatch.label}
                </span>
              )}
            </div>
          </div>
        </div>

        <fieldset
          className="well lookup-results"
          aria-label="Matching characters"
          onPointerLeave={() => {
            setHovered(null);
          }}
        >
          {results.map((glyph) => (
            <button
              key={glyph.char}
              type="button"
              className={
                glyph.width === 2 || mode === "color" ? "lookup-hit lookup-hit-wide" : "lookup-hit"
              }
              title={describe(glyph)}
              onPointerEnter={() => {
                setHovered(glyph);
              }}
              onFocus={() => {
                setHovered(glyph);
              }}
              onClick={() => {
                store.chooseBrushChar(glyph.char);
              }}
              onDoubleClick={() => {
                store.typeText(glyph.char);
              }}
            >
              {glyph.char}
            </button>
          ))}
        </fieldset>
        <div className="lookup-status">
          {hovered ? (names?.get(hovered.char) ?? codePointLabel(hovered.char)) : null}
        </div>
      </div>
    </section>
  );
}

/** The ring that marks the point picked on the shade and color fields. */
function drawMarker(ctx: CanvasRenderingContext2D, x: number, y: number, dpr: number): void {
  ctx.lineWidth = 2 * dpr;
  ctx.strokeStyle = token("--highlight");
  ctx.beginPath();
  ctx.arc(x, y, 7 * dpr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = dpr;
  ctx.strokeStyle = token("--chrome-light");
  ctx.beginPath();
  ctx.arc(x, y, 9 * dpr, 0, Math.PI * 2);
  ctx.stroke();
}

let colorField: HTMLCanvasElement | null = null;

/** The color field, worked out once at a quarter of its size and scaled up smooth. */
function colorFieldImage(): HTMLCanvasElement {
  if (colorField) return colorField;
  const w = Math.round(FIELD_WIDTH / 2);
  const h = Math.round(FIELD_HEIGHT / 2);
  colorField = document.createElement("canvas");
  colorField.width = w;
  colorField.height = h;
  const ctx = colorField.getContext("2d");
  if (!ctx) return colorField;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = colorFieldAt((x + 0.5) / w, (y + 0.5) / h);
      image.data.set([r, g, b, 255], (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return colorField;
}
