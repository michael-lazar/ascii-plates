Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Explore a greyscale view, to check a plate's values without its colours. Maybe also flip the view horizontally, to see a composition fresh. (see the feature survey, https://claude.ai/artifact/DXCUofZviGYAxxDpy17hjb, and the report, https://claude.ai/artifact/QV6NRkFigiqNdEmRdXJmKn: greyscale and flip in the preview's menu, View > Greyscale on the canvas, the canvas flip later)
- Explore importing and exporting terminal themes as palettes: iTerm2 `.itermcolors`, Windows Terminal schemes, Xresources, Alacritty/kitty. Perhaps Lospec `.hex` and GIMP `.gpl` into Swatches. (see the feature survey, and the report on the formats, https://claude.ai/artifact/G5QHy5UY2ZLxG5QoXMYjbJ). Planned as option B, with the choices and copy reviewed: https://claude.ai/artifact/A68kcJwWBmVFkVatVbdyBd
- Explore whether the theme commands (save, import, export and the rest) and other panel-only commands should also be reachable from the menu bar.

## Parked Issues

- What is left from the keyboard audit (https://claude.ai/artifact/Gnbz5JJ7tWKqjAuWadhjG4), whose blockers and majors are done: Tab on the canvas still steps four columns, so focus cannot leave the canvas by Tab; panels are moved only by dragging, and a floating panel comes last in the tab order; the focus ring is faint on dark swatches and pressed buttons; the layer list tabs bottom-up; the toolbar is 25 stops. A key to jump between regions and screen-reader extras (a live region for messages, landmarks, naming the canvas's entry field) were set aside.
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
- Sweep over the web build (see https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN, work in progress on branch `web-parity`)
