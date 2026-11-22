Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Do a sweep over the web build.
- paint bucket - do we need match if we have affects, what does continuous do?
  - Explored in https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx: Match is needed (it decides where the fill stops, Affects decides what it writes); proposal is Match as toggles and Contiguous as a Touching/Layer segment, plus a hover preview of the region.


## Parked Issues

- revisit tool bar again
  - the opacity slider is unstyled and doesn't match the UI.
  - the buttons inside of the size inputs to +/- are small and hard to see/click.
  - contiguous and match labels are next to each other
  - I like the toggle buttons like Affects, Nibs, and Paste. Those look great
  - The action buttons on the right are awkwardly aligned. And feel kind of awkward here, but it's hard to explain exactly why.
  - The buttons for reference image: Maybe we shouldn't have a clear button (could be a menu item), an open image button (already is a menu item), and fit could be "Reset" and do a full reset of size/opacity.
  - The "center" button could be removed from the pan tool, and "Fit to window" could be renamed to "reset".
  - Explored in https://claude.ai/artifact/PPmcRGPuphVQCGjJ9m18rC: a chrome trackbar for opacity, −/+ steppers outside the field (disabled at the limit), caption+control pairs spaced 12px apart, Fill's Contiguous as a Reach: Touching | Layer segment, commands moved into the line after a rule (no spacer), Reference down to Opacity + Reset + Clear (Remove renamed Clear, also File > Clear Reference Image; Open image… goes; controls always shown, all disabled with no image, help text in its own zone after the buttons), Pan down to Reset. Spline keeps its checkboxes.
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- Performance on large canvases (see https://claude.ai/artifact/Gbga69N3zcwgKm2PC7CWF4, suite on branch `perf-testing`): every brush step recomposites the whole plate, the blink check scans every cell on each render, the preview redraws every cell, undo snapshots whole plates, and a dense 1000 × 5000 plate fails to save. Quick wins first, or cap the canvas at about 1M cells
