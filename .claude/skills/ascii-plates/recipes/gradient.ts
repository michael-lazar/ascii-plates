// Lay a color gradient across an area: solid color, or shaded with
// ░ ▒ ▓ █ between two colors through an ordered dither.
//
//   plates run recipes/gradient.ts --label "Sunset sky" \
//     --args '{"stops":["#1d2f66","#c8102e","#ffd24a"],"direction":"down"}'
//   plates run recipes/gradient.ts --label "Glow" \
//     --args '{"rect":{"x":0,"y":0,"width":60,"height":20},"stops":["#14040a","#b3122e"],"direction":"radial","dither":true}'
//
// args:
//   stops      two or more colors, "#rrggbb" or palette numbers, from the start to the end.
//   rect       the area. Left out: the selection's box, or the inside of the frame.
//   direction  "down" (the default), "across", "diagonal" or "radial" (from the middle out).
//   dither     true to shade with ░▒▓█ in the first and last stops, where a palette
//              color has to stand in for many. Left out: every cell gets its own color.
//   layer      the layer to draw on, made if there is none. "Gradient" when left out.
{
  const options = args ?? {};
  const stops = options.stops;
  if (!Array.isArray(stops) || stops.length < 2) throw new Error("Give two or more colors as args.stops.");
  const area = options.rect ?? state.selection?.bounds ?? inside;
  const direction = options.direction ?? "down";
  // Where a cell falls along the gradient, from 0 to 1. Radial is measured
  // in cell heights, since a cell is about twice as tall as it is wide.
  const along = (x, y) => {
    const u = area.width > 1 ? (x - area.x) / (area.width - 1) : 0;
    const v = area.height > 1 ? (y - area.y) / (area.height - 1) : 0;
    if (direction === "across") return u;
    if (direction === "diagonal") return (u + v) / 2;
    if (direction === "radial") {
      const dx = (x - (area.x + (area.width - 1) / 2)) / 2;
      const dy = y - (area.y + (area.height - 1) / 2);
      const reach = Math.hypot(area.width / 4, area.height / 2);
      return Math.min(1, Math.hypot(dx, dy) / reach);
    }
    return v;
  };
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const ramp = [" ", "░", "▒", "▓", "█"];
  const first = stops[0];
  const last = stops[stops.length - 1];
  edit(
    (_tx, _ctx, put) => {
      for (let y = area.y; y < area.y + area.height; y++) {
        for (let x = area.x; x < area.x + area.width; x++) {
          const t = along(x, y);
          if (options.dither) {
            // The shade glyph is the step; the dither spreads what falls between steps.
            const level = Math.min(4, Math.floor(t * 4 + (bayer[y & 3][x & 3] + 0.5) / 16));
            put(x, y, { char: ramp[level], fg: last, bg: first, attrs: 0 });
          } else {
            put(x, y, { char: " ", fg: -1, bg: gradient(stops, t), attrs: 0 });
          }
        }
      }
    },
    { layer: layer(options.layer ?? "Gradient") },
  );
  log(`Laid a ${direction} gradient over ${area.width}×${area.height} at ${area.x},${area.y}`);
}
