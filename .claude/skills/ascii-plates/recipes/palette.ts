// Replace the document's sixteen palette colors, as one undo step.
//
//   plates run recipes/palette.ts --label "Palette: harbor at dusk" \
//     --args '{"palette":["#14161f","#b4534b", ...sixteen in all...]}'
//
// args:
//   palette   sixteen "#rrggbb" colors, slots 0 to 15. Slots 0-7 are the
//             normal colors in ANSI order (black, red, green, yellow,
//             blue, magenta, cyan, white) and 8-15 their bright versions.
//             Keep to that order, or art already drawn in "red" changes hue.
//   saveAs    a name to also save the colors under as a theme. Saving a
//             theme is a change to preferences, which Undo does not take back.
{
  const options = args ?? {};
  const palette = options.palette;
  if (!Array.isArray(palette) || palette.length !== 16) {
    throw new Error("Give sixteen colors as args.palette.");
  }
  for (const hex of palette) {
    if (core.normalizeHex(String(hex)) === null) throw new Error(`"${hex}" is not a color.`);
  }
  // Each slot set is a step of its own in the store; the run folds them into one.
  palette.forEach((hex, slot) => {
    store.setPaletteColor(slot, hex);
  });
  if (options.saveAs) {
    const id = store.saveThemeAs(options.saveAs, plate, true);
    log(`Saved the colors as the theme ${id}`);
  }
  log(`Palette is now ${plate.palette.join(" ")}`);
}
