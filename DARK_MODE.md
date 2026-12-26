# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, Ctrl+Alt+Shift+D switches dark's character wells between dark and black on white, and Ctrl+Alt+T steps dark's greys through cooler tints. The keys are temporary (src/ui/appearancePreview.ts). Dark is Near-black; Charcoal and Graphite were dropped.

## Open Issues

- A redesign rather than a recolour: tiered surfaces (frame darkest, panels a step up, menus higher), one-pixel soft bevels instead of two-line lit edges, tool buttons flat until hovered, plain panel title bars, a lighter fill for the latched tool and a muted selection blue, all derived in OKLCH from one hue and chroma. Three directions (A two-line refined, B one-pixel, recommended, C flat) on the real chrome: https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf. Pick one; it would replace the trial tints and Ctrl+Alt+T. B and C break the design's "bevels keep their shapes and widths", and a tint goes against chrome.md's neutral greys (keep the backdrop and colour wells neutral).
- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Both are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`), switched by Ctrl+Alt+Shift+D through `data-character-wells`; pick one, then drop the other and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.
- The dark greys read too warm. Cool tints are in for trying, through `data-dark-tint` (Ctrl+Alt+T): Neutral (none), Cool, Steel, Frost, Slate and Blue, from least to most. Each keeps every grey's OKLCH lightness and adds a little chroma at one hue, so the bevel steps hold; the text, the black line, the highlights and the backdrop are untouched. Pick one, then fold it into the dark tokens and drop the rest and the key.
- The options bar's Affects and paste mode icons read worse in light than in dark: Bg's black hash on mid-blue, Fg's half-pixel bar, Transparent's off-grid teal dash. Five sets compared in light and dark, the shipped line icons, the line icons retuned, the old pixel icons as they were and re-inked, and pixel icons in the text colour with one hue. The direction is the old pixel icons re-inked (set F): pick its Fg (D's cell, or a hash over a bar), its Transparent (D without shading, or an outlined box with diagonal teal lines), whether the paste sheets keep their shading, and dark's keyline and paper: https://claude.ai/artifact/DRKejzR6Tgqkce5pxLALqo.

## Parked Issues
