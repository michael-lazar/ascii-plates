Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- A Fonts window in the spirit of the Themes window (see https://claude.ai/artifact/1mPReNtY4KWxfZXGHuziVy): the installed monospaced fonts in a list, and the selected one as a sample on the grid, its coverage by category, and the document drawn in it. The fonts stay the system's: a line of help and a button that opens Font Book, with no saving or loading of font files. A Faces line lists the faces the font really has, with Bold and Italic toggles for the preview, and it zooms to 100%, 200% and 400%. A list row is the name over a strip of text, `AaBbCc 123 ┌─┼─┐ ░▒▓█ ←`, and the Sample tab is the artifact's mixed specimen with its three lines of text in two aligned columns. It opens from three dots beside the Font list in the Document panel, where Refresh was, and from Fonts… in the Document menu; Refresh moves into the window. The coverage bars are Box, Blocks, Shapes, Arrows and Symbols, each counting its whole category in the picker, and are not clickable; Braille and Legacy Computing were dropped, since almost no monospaced font has either. On the web the fonts need one click to raise the browser's permission prompt and none after it is allowed, so the three dots' own click asks, and the window's Refresh asks again if it was dismissed. The wording is settled and listed in the artifact, with "not installed" as a fourth state word for the copy guide.

## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
- Sweep over the web build (see https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN, work in progress on branch `web-parity`)
