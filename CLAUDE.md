Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- Performance on large canvases (see https://claude.ai/artifact/Gbga69N3zcwgKm2PC7CWF4, suite on branch `perf-testing`). The quick wins and the million-cell cap are done. Left: every brush step recomposites the whole plate (recomposite only the cells a step wrote), undo snapshots whole plates on layer changes and keeps 160 bytes a cell otherwise, autosave serializes on the main thread, and the preview window could draw a pixel per cell on large plates
- Sweep over the web build (see https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN, work in progress on branch `web-parity`)
