// Fill the inside of a closed spline with braille, at the resolution of
// its dots: two across and four down in every cell.
//
//   plates run recipes/braille-fill.ts --label "Braille fill"
//
// args (all optional):
//   spline   the id of the spline to fill. Left out: the first closed one.
//   layer    the layer to draw on, made if there is none. "Braille" when left out.
//
// Check first that the document's font has braille: `plates glyphs ⣿`.
{
  const options = args ?? {};
  const closed = plate.splines.filter((spline) => core.isClosed(spline));
  const guide = options.spline ? plate.splines.find((s) => s.id === options.spline) : closed[0];
  if (!guide) throw new Error("There is no closed spline to fill. Close one by ending it on its first point.");
  // The app's own outline of the spline, in fractional cells.
  const outline = core.splinePolyline(guide);

  // Even-odd rule: a point is inside when a ray from it crosses the outline an odd number of times.
  const inside = (px, py) => {
    let hit = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const a = outline[i];
      const b = outline[j];
      if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };

  // The bit each dot sets, by row then column, as Unicode lays braille out.
  const DOT = [
    [0x01, 0x08],
    [0x02, 0x10],
    [0x04, 0x20],
    [0x40, 0x80],
  ];
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const x1 = Math.min(plate.width, Math.ceil(Math.max(...xs)));
  const y1 = Math.min(plate.height, Math.ceil(Math.max(...ys)));

  const target = layer(options.layer ?? "Braille");
  let filled = 0;
  edit(
    (_tx, _ctx, put) => {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          let bits = 0;
          for (let row = 0; row < 4; row++) {
            for (let column = 0; column < 2; column++) {
              // The middle of each dot.
              if (inside(x + (column + 0.5) / 2, y + (row + 0.5) / 4)) bits |= DOT[row][column];
            }
          }
          if (bits && put(x, y, { ...brush, char: String.fromCharCode(0x2800 + bits) })) filled++;
        }
      }
    },
    { layer: target },
  );
  log(`Filled ${filled} cells inside spline ${guide.id}`);
}
