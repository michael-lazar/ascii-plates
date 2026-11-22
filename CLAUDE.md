Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Do a sweep over the web build.
- I like the plus/minus inline buttons, but the actual text is very thin and hard to read.
  - Options in https://claude.ai/artifact/WdXuHEsN5iPhcXYJ8vpWwg: picked the embossed 4 × 7 arrows. Now weighing the layout: both on the right, split inside the well (recommended), or split outside it.
- paint bucket - do we need match if we have affects, what does continuous do?
  - Explored in https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx: Match is needed (it decides where the fill stops, Affects decides what it writes); proposal is Match as toggles and Contiguous as a Touching/Layer segment, plus a hover preview of the region.
  - The Touching/Layer segment is built, as Reach, with the options bar rework. Match is still a dropdown.


## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- Performance on large canvases (see https://claude.ai/artifact/Gbga69N3zcwgKm2PC7CWF4, suite on branch `perf-testing`): every brush step recomposites the whole plate, the blink check scans every cell on each render, the preview redraws every cell, undo snapshots whole plates, and a dense 1000 × 5000 plate fails to save. Quick wins first, or cap the canvas at about 1M cells
