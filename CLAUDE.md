Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- Explore whether the theme commands (save, import, export and the rest) and other panel-only commands should also be reachable from the menu bar. A Colors menu is drawn in https://claude.ai/artifact/GGufmmMSTjh5Rc9AMGEZzz#colors-menu, tabled until the new Colors panel and Themes window ship.
- Review how the app marks something as changed and make it one rule in docs/style/copy.md. The Themes window now says "· edited" and "· active" after a theme's name, but the Colors panel's theme menu shows "Ink*" with a "(modified)" tooltip, the window title and the hotkey sets use an asterisk, and the old theme list said "(not saved)". Decide on one word and one form (asterisk, "· edited", "(edited)") for edited, modified, not saved and in use, write it into the style guide, and apply it everywhere.
- Make the tabs one style across the app. Settings draws its own (`.tab-strip`, `.tab` and `.tab-sheet` in `src/ui/styles.css`), a little taller, while the Color dialog, Character Lookup and the Themes window share another (`.tabs` and `.tab-body`). Keep the Color dialog's, move Settings onto it, and give the tabs one set of keys (Settings' move with the arrows, the others do not).
- explore showing saved above built-in as a general rule

## Parked Issues

- Import terminal themes in other formats: iTerm2 `.itermcolors`, Alacritty TOML, and kitty, Ghostty and Xresources through one reader. Built and then taken out to keep the scope to Windows Terminal schemes; the readers and their tests are in commit e223376 (see docs/done.md).
- Import Lospec `.hex` and GIMP `.gpl` palettes into Swatches: append, skip colors already there, stop at 32 (see the report on the formats, https://claude.ai/artifact/G5QHy5UY2ZLxG5QoXMYjbJ). They are any length and in no ANSI order, so not into the sixteen slots.
- A flipped canvas. Grayscale and the preview's flips are built (see done.md); flipping the canvas itself was left out, since every gesture, the rulers and the Text tool would have to work in mirror (see https://claude.ai/artifact/QV6NRkFigiqNdEmRdXJmKn).
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Flip and rotate a selection with a mirror map (`┌`↔`┐`, `/`↔`\`, `◀`↔`▶`), then symmetry drawing built on the same map (see [docs/roadmap.md](docs/roadmap.md) §3). Rotating by 90° is its own question, since a cell is about 1:2.
- A gradient tool (see the feature survey). The roadmap rules out dithering and generated effects, so this needs a version that stays hand-placed, such as a character or colour ramp laid across a selection.
- SAUCE metadata on ANSI export, and importing XBIN and CP437 binary text (see [docs/roadmap.md](docs/roadmap.md) §5)
- Select Similar or a magic wand: select cells by the parts they share (character, foreground, background) and by reach (touching or the whole layer), then fill, delete or recolour the selection. Covers the partial-match fills dropped from Fill (see https://claude.ai/artifact/2goN8v2qDZqoNSmEH7kpSx, option C): recolour every `#`, a shaded blob as one region.
- Layer features from the Photoshop comparison (see https://claude.ai/artifact/74TxirMiSq4gxA35fntVtk): fill that sees every layer, select a layer's contents, copy merged and flatten, lock empty cells, clip to the layer below, a colour layer
- An `install.sh` one-liner for macOS (`curl -fsSL .../install.sh | sh`) that downloads the release zip into `/Applications`. curl does not set the quarantine flag, so the ad-hoc signed app opens without the Gatekeeper dialog. Signing and notarization need the paid Apple Developer Program and are not planned; keep the ad-hoc signing in `build/afterPack.cjs`, since without it Apple silicon reports the app as damaged.
- Sweep over the web build (see https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN, work in progress on branch `web-parity`)
