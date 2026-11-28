// Draw with the tool in hand, as a pointer would: a stroke through a
// list of points, with the brush's character, colors and nib.
//
//   plates run recipes/stroke.ts --label "Underline the title" \
//     --args '{"points":[{"x":4,"y":6},{"x":30,"y":6}],"tool":"brush"}'
//
// args:
//   points   the cells to drag through, in order. Two points are a straight drag.
//   tool     "brush", "line", "box", "ellipse", "erase" and so on. The tool
//            in hand when left out; it is put back afterwards.
//   layer    the layer to draw on, made if there is none. A stroke lands
//            on the active layer, so this one is made active for the stroke
//            and the layer that was active is made active again after.
{
  const options = args ?? {};
  const points = options.points;
  if (!Array.isArray(points) || points.length === 0) throw new Error("Give args.points.");
  const before = plate.activeLayerId;
  if (options.layer) store.selectLayer(layer(options.layer));
  stroke(points, options.tool ? { tool: options.tool } : {});
  if (options.layer) store.selectLayer(before);
  log(`Drew through ${points.length} points`);
}
