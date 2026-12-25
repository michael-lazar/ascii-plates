# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, and Ctrl+Alt+Shift+D switches dark's character wells between dark and black on white. Both keys are temporary (src/ui/appearancePreview.ts). Dark is Near-black; Charcoal and Graphite were dropped.

## Open Issues

- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Both are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`), switched by Ctrl+Alt+Shift+D through `data-character-wells`; pick one, then drop the other and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.

## Parked Issues
