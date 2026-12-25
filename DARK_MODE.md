# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark. The key is temporary (src/ui/appearancePreview.ts). Dark is Near-black; Charcoal and Graphite were dropped.

## Open Issues

- The character previews (the character grid, the selected character, the magnifier, the status bar's character, the hotkey keys) turn dark with the chrome. The design meant them to stay black on white, as the canvas draws them (`--paper` / `--ink`).

## Parked Issues
