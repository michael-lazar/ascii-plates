Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- How block elements and shades are drawn, as a choice in the document. Direction settled, nothing built yet; pick this up from here.
  - **Where it stands.** Block elements are left to the font for the moment (commit 42eb7b6), behind `setBlocksAsGeometry` in `src/render/blocks.ts`, which is off. That was a stopgap and is to be undone: on a line height above 1 a wall of blocks is striped, and neighbours show a pale seam. The rectangle table, `fillBlockGlyph` in `src/render/renderer.ts` and their tests are all still there; the tests turn the switch on for themselves.
  - **What is wanted.** Go back to the app drawing the blocks itself, to the whole cell, and draw the three shades (`░▒▓`, U+2591 to U+2593) itself too, as a pattern of our own that fills the cell, so a shade and a full block are the same height on any line height. That is what terminals do, checked in their source on 2026-11-27: kitty, Alacritty, WezTerm, Ghostty, Windows Terminal and VTE all draw blocks themselves to the full cell, on by default. Alacritty, WezTerm, Ghostty and VTE draw the shades as a flat tint at 25, 50 and 75%. kitty draws a dot pattern anchored to the cell, 12 square dots across with even counts so it tiles (`shade()` in `kitty/decorations.c`). Windows Terminal's D3D shader draws one anchored to the screen, with a dot of `max(cellW/12, cellH/24)` px. None uses a 1-pixel dither. Alacritty (`font.builtin_box_drawing`), WezTerm (`custom_block_glyphs`) and Windows Terminal (`font.builtinGlyphs`) let it be turned off; the other three do not.
  - **As a document setting.** Probably a choice beside the other font settings in the Document panel, saved with the document as the font is, and in Settings ▸ New Documents: the app draws blocks and shades, or the font does. To decide: its name and wording, whether it is one switch or two (blocks, shades), the default, and whether the format version goes up (`FORMAT_VERSION` in `src/core/format.ts`; alpha, so no migration is needed). The module-level switch would become something the scene carries, as `metrics` is, since two windows can have documents set differently.
  - **The pattern.** Not designed. It has to tile across cells with no seam at any zoom and at fractional cell widths (a cell is 9.63 by 19.2 px in Menlo at 16 px), stay a texture and not a flat tint (the reason the shades were left to the font in the first place, see _A solid fill is solid_ in [docs/done.md](docs/done.md)), and read as light, medium and dark. Candidates are side by side in _Shade Patterns_ (https://claude.ai/artifact/9LUyU4YvSEM9vN29pza7wN): the font's glyph, a flat tint, a device-pixel dither, a dither sized to the cell and anchored to the canvas, and one anchored to the cell. Pick one there before building.
  - **What was measured.** In Menlo at 16 px and a line height of 1, the font's shade glyph is 16.3 px tall and sits low: from 1.3 px under the top of the 16 px cell to 1.6 px past its bottom, which is why the cursor box looks a pixel high over a shade. The glyphs go on a fixed baseline, the middle of the cell plus 0.35 em (`measureCell` in `src/render/metrics.ts`). Other fonts differ: Hack's blocks run from -2 to 17.5, Courier New's from 0 to 18.5, Monaco's from 1 to 13.5. Drawing the shades ourselves makes this moot for them; for a document set to let the font draw, centring the three shades on their measured ink was the other idea, without stretching them.
  - **What else it touches.** The Fonts window's sample and its Mark missing (`drawnBlockRects` in `src/ui/FontsWindow.tsx`: what the app draws is never missing), the picker's `.char-block` cells, the previews in `src/render/preview.ts`, and PNG export, which shares the renderer. The list strip in the Fonts window is plain text and will keep showing the font's own shades.
  - **The record so far** is _Block elements are left to the font, for now_ in [docs/done.md](docs/done.md).

## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
- Sweep over the web build (see https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN, work in progress on branch `web-parity`)
