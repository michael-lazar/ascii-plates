Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- consider default hotkeys
- consider default character sets
- iphone switched to landscape has a bunch of margin on the sides, expected?

## Parked Issues

- Import Lospec `.hex` and `.json` palettes as themes, in the file's
  order, with the darkest colour as paper and the lightest as ink (see
  https://claude.ai/artifact/QffhQWeohjvfRtrfCD3QF8, first draft). Five
  Lospec palettes are built in instead.
- Warn before saving over a .plate that changed on disk since it was opened.
- A history list: a window of the undo steps' labels, click to jump back several.
- A stroke in progress, a paste being moved and the fill preview are still laid over the art, so the corners of a glyph that runs to its cell's edges can show past them. The brush under the pointer was fixed by drawing it through the scene's `overlay` (e478045); these could go the same way.
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Add a splash screen / welcome dialogue of some sort
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Also covers find and replace (every `─` to `━`; `core/find.ts` already matches cells). Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
