Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Explore a greyscale view, to check a plate's values without its colours. Maybe also flip the view horizontally, to see a composition fresh. (see the feature survey, https://claude.ai/artifact/DXCUofZviGYAxxDpy17hjb, and the report, https://claude.ai/artifact/QV6NRkFigiqNdEmRdXJmKn: Greyscale, Flip Horizontal and Flip Vertical in the preview's menu, View > Greyscale on the canvas, the canvas flip later. Decided: the flips are image flips, glyphs drawn backwards, and there is no shortcut for now)
- Explore whether the theme commands (save, import, export and the rest) and other panel-only commands should also be reachable from the menu bar.
- a theme browser that shows the palettes like the import theme window does.
- move hotkey set selection back to the right, use "Group" instead of "Set" for wording.
- We need to be able to affect attributes

## Parked Issues

- Import terminal themes in other formats: iTerm2 `.itermcolors`, Alacritty TOML, and kitty, Ghostty and Xresources through one reader. Built and then taken out to keep the scope to Windows Terminal schemes; the readers and their tests are in commit e223376 (see docs/done.md).
- Import Lospec `.hex` and GIMP `.gpl` palettes into Swatches: append, skip colors already there, stop at 32 (see the report on the formats, https://claude.ai/artifact/G5QHy5UY2ZLxG5QoXMYjbJ). They are any length and in no ANSI order, so not into the sixteen slots.
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
- Sweep over the web build (see https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN, work in progress on branch `web-parity`)
