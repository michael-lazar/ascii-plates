Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Explore a greyscale view, to check a plate's values without its colours. Maybe also flip the view horizontally, to see a composition fresh. (see the feature survey, https://claude.ai/artifact/DXCUofZviGYAxxDpy17hjb)
- Explore importing and exporting terminal themes as palettes: iTerm2 `.itermcolors`, Windows Terminal schemes, Xresources, Alacritty/kitty. Perhaps Lospec `.hex` and GIMP `.gpl` into Swatches. (see the feature survey)
- Signing and notarization. The packaging is configured for it and falls back to ad-hoc; a Developer ID certificate and an app-specific password turn on a distributable build. Without them a downloaded DMG is blocked by Gatekeeper.
- An accessibility audit. The canvas is reachable and typable and the controls are labelled, but the panels' focus order has not been checked and not every control can be reached from the keyboard.

## Parked Issues

- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- Sweep over the web build (see https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN, work in progress on branch `web-parity`)
