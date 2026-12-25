# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, Ctrl+Alt+Shift+D switches dark's character wells between dark and black on white, and Ctrl+Alt+K steps dark's chip keylines through black, grey and white. The keys are temporary (src/ui/appearancePreview.ts). Dark is Near-black; Charcoal and Graphite were dropped.

## Open Issues

- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Both are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`), switched by Ctrl+Alt+Shift+D through `data-character-wells`; pick one, then drop the other and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.
- The keylines round the colour chips (the Colors panel's two, the status bar's, the options bar's, Replace's) are `--keyline`, black in dark, where black and dark colours vanish into the chrome. Black, grey (#8a8a8a) and white are in, through `data-keylines`, switched by Ctrl+Alt+K; pick one, then drop the others and the key. Grey was the recommendation: white already means a mark on the art (the swatch corner marks).

## Parked Issues
