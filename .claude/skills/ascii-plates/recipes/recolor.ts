// Recolor every cell that matches, in place, on the layer it is on.
//
//   plates run recipes/recolor.ts --label "Make every # red" --args '{"char":"#","fg":1}'
//
// args:
//   char    the character to match, or a list of them. Left out: any drawn cell.
//   from    match only cells whose foreground is this color.
//   fg      the new foreground. A palette slot 0-15, or "#rrggbb".
//   bg      the new background, the same way.
//   layer   the layer to work on. The active layer when left out.
//
// Works in place because it changes what is there. Say so if the person
// expected a new layer.
{
  const options = args ?? {};
  const toColor = (value) => (typeof value === "string" ? color(value) : value);
  const target = options.layer ?? "active";
  const id = target === "active" ? plate.activeLayerId : layer(target);
  const grid = core.findLayer(plate, id).grid;
  const found = core.findCells(grid, {
    empty: false,
    ...(options.char === undefined ? {} : { char: options.char }),
    ...(options.from === undefined ? {} : { fg: toColor(options.from) }),
  });
  let changed = 0;
  edit(
    (_tx, _ctx, put) => {
      for (const run of core.maskRuns(found.mask, grid.width, grid.height)) {
        for (let x = run.x; x < run.x + run.length; x++) {
          const was = core.getCell(grid, x, run.y);
          const next = {
            ...was,
            fg: options.fg === undefined ? was.fg : toColor(options.fg),
            bg: options.bg === undefined ? was.bg : toColor(options.bg),
          };
          if (put(x, run.y, next)) changed++;
        }
      }
    },
    { layer: id },
  );
  log(`Recolored ${changed} of ${found.count} matching cells`);
}
