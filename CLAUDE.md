Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- clicking a hotkey button should switch to the brush tool.
- Revisit hotkey bar UI again. Reviewed in https://claude.ai/artifact/BgEaMbjcJAhY46HzmH85iE (_Hotkey Bar, Third Pass_), then built out part by part in https://claude.ai/artifact/6QTFzZYwccenYzoSqt8LRb (_Hotkeys in Detail_): a working mock of the bar, three directions for the window (a manager like the Theme Editor, a browser of rows, an editor with a picker), and every new string with alternatives to pick from. Settled: the list with Edit… before the keys, as the Theme row, keys centred in what is left; the glyph at 15px in a sunken white cell one column wide (two for a wide character), and the same cell in the status bar; a right-click menu on each key (Bind, Clear, the window); a click on a key picks the character as the Characters panel does, while the F-key still types; the tooltip is the panel's name and code point, then the instructions; New… starts blank and Clone goes; a key holds one character, never a run (the model's string bindings go); the status bar's character cell always reserves two columns so it never shifts; the name is plain Hotkeys on the bar and the window is the Hotkey Editor, a manager in the Theme Editor's shape (names only in the list, the keys in three rows of four, Reset, Rename…, Delete…, Use, Close; binding stays on the bar). An unbound key shows an en dash in its cell, as the status bar reads out nothing. In the editor the keys are a table on the chrome, one row per key: the key's name, a text field holding its character (type or paste one; Delete clears; right-click for Bind and Clear), and the character's Unicode name and code point beside it. Still to pick on the page: the copy.

## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
- Text Styles: a floating window, modelled on Character Lookup, that restyles typed text with one-to-one Unicode letterforms (script, fraktur, circled, upside down and so on) and places it on the canvas as a paste. Settled: the name, a text field over one flat list with no headings and no fit label, a _Spaced_ checkbox that is off by default, _Copy_ and _Place_, no hint bar. Still to be chosen on the review page before building: which of the 219 surveyed styles go in (a first pass is checked), the wording of each string, and seven points of behavior, among them whether styles that add characters (letter brackets, joiners, flourishes) belong in the list, on a tab of their own, or in a later version (see https://claude.ai/artifact/P7NDqm47gsQbWaX5KPoxYH; the measurements and mockups are in https://claude.ai/artifact/QDCu9vnP3iXtLAE4Hpzgfu).
