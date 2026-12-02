Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

From the edge case review (https://claude.ai/artifact/MwnJ37w4YsZzxsHMavwHaL):

- Input methods: composing now works, but the text being composed is not shown on the canvas. How to show it is waiting on a choice on the review page.
- Tool hints for the new gestures (Shift-click, Shift on Line, Alt-click), and whether the pointer shows Alt-click will pick up a cell: wording and design waiting on a choice on the review page.
- Reselect: bring back the last selection that was dropped. Its name, key and what counts as dropping a selection are waiting on a choice on the review page.
- Painting on a hidden layer writes cells you cannot see. Refuse, and say why; the message, and whether a locked layer says the same, are waiting on a choice on the review page.

From the web saving and naming review (https://claude.ai/artifact/XrUYG9UbZC17G1ukqmsKVS), recommendations approved:

- In the browser, name a document: Download asks for a name while it is Untitled (N1), and File ▸ Rename… (N2, web only). Keep the open document in IndexedDB as you work, with Chromium's file handle, and reopen it on load (K1, closes N13); the asterisk stays until a download or save. The wording is waiting on approval at https://claude.ai/artifact/6EQT1hxVYw1qh2TnwzKr4c.

## Parked Issues

- Boxes and lines in box-drawing characters that join where they cross (`┼ ├ ┬`), as ASCIIFlow and Monodraw do. The Box tool stamps the brush character today (see https://claude.ai/artifact/MwnJ37w4YsZzxsHMavwHaL).
- Trim the canvas to the art: crop away the empty rows and columns round everything drawn, as Photoshop's Trim and Aseprite's Autocrop do.
- Warn before saving over a .plate that changed on disk since it was opened.
- A history list: a window of the undo steps' labels, click to jump back several.
- Open Recent in the browser: keep the last dozen documents in IndexedDB, not one, and list them (K2 in https://claude.ai/artifact/XrUYG9UbZC17G1ukqmsKVS). After K1 has been used a while.

- A stroke in progress, a paste being moved and the fill preview are still laid over the art, so the corners of a glyph that runs to its cell's edges can show past them. The brush under the pointer was fixed by drawing it through the scene's `overlay` (e478045); these could go the same way.
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Add a splash screen / welcome dialogue of some sort
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Also covers find and replace (every `─` to `━`; `core/find.ts` already matches cells). Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
- Text Styles: a floating window, modelled on Character Lookup, that restyles typed text with one-to-one Unicode letterforms (script, fraktur, circled, upside down and so on) and places it on the canvas as a paste. Settled: the name, a text field over one flat list with no headings and no fit label, a _Spaced_ checkbox that is off by default, _Copy_ and _Place_, no hint bar. Still to be chosen on the review page before building: which of the 219 surveyed styles go in (a first pass is checked), the wording of each string, and seven points of behavior, among them whether styles that add characters (letter brackets, joiners, flourishes) belong in the list, on a tab of their own, or in a later version (see https://claude.ai/artifact/P7NDqm47gsQbWaX5KPoxYH; the measurements and mockups are in https://claude.ai/artifact/QDCu9vnP3iXtLAE4Hpzgfu).
