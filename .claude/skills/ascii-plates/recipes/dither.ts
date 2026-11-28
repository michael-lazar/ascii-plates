// Shade an area with an ordered dither of ░ ▒ ▓, darkening downward.
//
//   plates run recipes/dither.ts --label "Dither bottom half"
//   plates run recipes/dither.ts --args '{"rect":{"x":0,"y":8,"width":50,"height":8},"layer":"Shade"}'
//
// args (all optional):
//   rect    the area to shade. Left out: the selection's box, or with
//           nothing selected the bottom half of the canvas.
//   layer   the layer to draw on, made if there is none. "Dither" when left out.
//   ramp    the characters from light to dark. [" ", "░", "▒", "▓"] when left out.
//
// A recipe is a block so that its names are its own: every recipe is
// checked in one program, where two top-level `const ramp` would collide.
{
  const options = args ?? {};
  const ramp = options.ramp ?? [" ", "░", "▒", "▓"];
  const half = plate.height >> 1;
  const area = options.rect ??
    state.selection?.bounds ?? { x: 0, y: half, width: plate.width, height: plate.height - half };
  // A 4x4 Bayer matrix: the thresholds that turn a smooth ramp into a
  // pattern with no banding.
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const steps = ramp.length - 1;
  const target = layer(options.layer ?? "Dither");
  edit(
    (_tx, _ctx, put) => {
      for (let y = area.y; y < area.y + area.height; y++) {
        // 0 at the top edge of the area, 1 at the bottom.
        const depth = area.height > 1 ? (y - area.y) / (area.height - 1) : 1;
        for (let x = area.x; x < area.x + area.width; x++) {
          const threshold = (bayer[y & 3][x & 3] + 0.5) / 16;
          const level = Math.min(steps, Math.floor(depth * steps + threshold));
          if (level > 0) put(x, y, { ...brush, char: ramp[level] });
        }
      }
    },
    { layer: target },
  );
  log(`Dithered ${area.width}×${area.height} at ${area.x},${area.y}`);
}
