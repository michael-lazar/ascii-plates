# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, Ctrl+Alt+Shift+D switches dark's character wells between dark and black on white, and Ctrl+Alt+T steps dark's greys through cooler tints. The keys are temporary (src/ui/appearancePreview.ts). Dark is Near-black; Charcoal and Graphite were dropped.

## Open Issues

- A redesign rather than a recolour: tiered surfaces (frame darkest, panels a step up, menus higher), one-pixel soft bevels instead of two-line lit edges, tool buttons flat until hovered, plain panel title bars, a lighter fill for the latched tool and a muted selection blue, all derived in OKLCH from one hue and chroma. Three directions (A two-line refined, B one-pixel, recommended, C flat) on the real chrome: https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf. Pick one; it would replace the trial tints and Ctrl+Alt+T. B and C break the design's "bevels keep their shapes and widths", and a tint goes against chrome.md's neutral greys (keep the backdrop and colour wells neutral).
- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Both are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`), switched by Ctrl+Alt+Shift+D through `data-character-wells`; pick one, then drop the other and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.
- The dark greys read too warm. Cool tints are in for trying, through `data-dark-tint` (Ctrl+Alt+T): Neutral (none), Cool, Steel, Frost, Slate and Blue, from least to most. Each keeps every grey's OKLCH lightness and adds a little chroma at one hue, so the bevel steps hold; the text, the black line, the highlights and the backdrop are untouched. Pick one, then fold it into the dark tokens and drop the rest and the key.
- The options bar's Affects icons read worse in light than in dark: Bg's black hash on mid-blue and Fg's half-pixel bar. The direction is the old pixel icons re-inked for dark (set F): pick its Fg (the old cell, a thin hash over a keylined bar, or a bold hash over a solid bar) and dark's keyline and paper, then bring the pixel cells back into icons.tsx and move the line ones to the alternates. The paste modes dropped their icons; both their sets are in icons.alternates.ts. https://claude.ai/artifact/DRKejzR6Tgqkce5pxLALqo.

## Parked Issues
