// Paint the reference image in true color, at twice the canvas's
// vertical resolution: every cell is ▀, its ink the top half of the cell
// and its paper the bottom half, each the average of the pixels there.
//
//   plates run recipes/trace-reference.ts --label "Paint the photo"
//   plates run recipes/trace-reference.ts --args '{"rect":{"x":4,"y":0,"width":40,"height":30},"layer":"Paint"}'
//
// args (all optional):
//   rect    the cells to paint. Left out: where the picture sits, kept to the canvas.
//   layer   the layer to draw on, made if there is none. "Traced" when left out.
//
// Needs the app, which decodes the picture. Cells off the picture, or
// where it is clear, are left as they are. Hide the reference after
// (View ▸ Reference), or it lies over the result.
{
  const options = args ?? {};
  const picture = await reference();
  if (!picture) throw new Error("There is no reference image. Ask the person to set one first.");
  const placed = picture.rect;
  const area = options.rect ?? {
    x: Math.max(0, Math.floor(placed.x)),
    y: Math.max(0, Math.floor(placed.y)),
    width: Math.min(plate.width, Math.ceil(placed.x + placed.width)) - Math.max(0, Math.floor(placed.x)),
    height: Math.min(plate.height, Math.ceil(placed.y + placed.height)) - Math.max(0, Math.floor(placed.y)),
  };
  let painted = 0;
  edit(
    (_tx, _ctx, put) => {
      for (let y = area.y; y < area.y + area.height; y++) {
        for (let x = area.x; x < area.x + area.width; x++) {
          const top = picture.average(x, y, 1, 0.5);
          const bottom = picture.average(x, y + 0.5, 1, 0.5);
          if (top === null && bottom === null) continue;
          // Half on the picture: the other half takes what already shows there.
          const behind = shown(x, y);
          if (put(x, y, { char: "▀", fg: top ?? behind.top, bg: bottom ?? behind.bottom, attrs: 0 })) {
            painted++;
          }
        }
      }
    },
    { layer: layer(options.layer ?? "Traced") },
  );
  log(`Painted ${painted} cells from the reference image`);
}
