Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Do a sweep over the web build.
- Hotkey bar: the set picker and Edit button feel awkward.
  - Report in https://claude.ai/artifact/5mPs9XRwC19zTb6wWpsVzj: recommends one set button whose menu lists the sets and the set commands (with Reset in place of the duplicate "(modified)" entry), plus binding on the key itself (right-click menu with Bind Text… for runs, drag from Characters, a dot on edited keys).
  - Going with B and right-click binding, without Bind Text… or a per-key reset. Fleshed out, with a working prototype, in https://claude.ai/artifact/CJ7wji3FBFwV2WiLX8RFoe. Open: placement, one or two lines on the button, mark modified or copy on edit, a dot on edited keys.
- paint bucket - do we need match if we have affects, what does continuous do?
  - Explored in https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx: Match is needed (it decides where the fill stops, Affects decides what it writes); proposal is Match as toggles and Contiguous as a Touching/Layer segment, plus a hover preview of the region.
  - The Touching/Layer segment is built, as Reach, with the options bar rework. Match is still a dropdown.
- Title bar buttons: two flat buttons side by side (the preview's menu and Hide, a panel's dock and close) have no edge between them.
  - Mockups in https://claude.ai/artifact/T1j9Z6YhmXR8JzzGefemHm. Leaning to thin raised buttons (the bar's one-pixel bevel on each, full height, touching) with the groove after the grip taken out; the page now shows that on every title bar beside how it is now. Dialogs keep their raised close.


## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- Performance on large canvases (see https://claude.ai/artifact/Gbga69N3zcwgKm2PC7CWF4, suite on branch `perf-testing`): every brush step recomposites the whole plate, the blink check scans every cell on each render, the preview redraws every cell, undo snapshots whole plates, and a dense 1000 × 5000 plate fails to save. Quick wins first, or cap the canvas at about 1M cells
