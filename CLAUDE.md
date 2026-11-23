Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Do a sweep over the web build.
- I've decided that for the square/elipse tools, I want to drop the dotted line. But I do want to show an anchor, like the ones that the spline tool uses, where I click to start the drag, so there is a visual indication where the shape is anchored.

## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- Performance on large canvases (see https://claude.ai/artifact/Gbga69N3zcwgKm2PC7CWF4, suite on branch `perf-testing`): every brush step recomposites the whole plate, the fill hover preview floods the layer on each cell the pointer crosses, the blink check scans every cell on each render, the preview redraws every cell, undo snapshots whole plates, and a dense 1000 × 5000 plate fails to save. Quick wins first, or cap the canvas at about 1M cells
