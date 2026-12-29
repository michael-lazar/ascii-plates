# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Appearance in Settings ▸ General picks light, dark or the system's. Ctrl+Alt+Shift+D steps the character wells through with the chrome, black on white (dark only), and with the chrome with the hotkey keys in the brush's colours; the key is temporary (src/ui/appearancePreview.ts). Dark is direction B of https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf: surfaces in tiers, one-pixel bevels, flat tool buttons with a blue latch, and the options bar's latched controls pressed into the dark.

## Open Issues

- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Or a third: the rest with the chrome, and a bound hotkey key in the brush's foreground and background (in light too), so it shows what pressing it paints; a see-through background shows as the plate's default. All three are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`) and, for the third, `--brush-fg` / `--brush-bg` set on the hotkey row, stepped by Ctrl+Alt+Shift+D through `data-character-wells` (`chrome`, `paper`, `brush`); pick one, then drop the others and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.

## Parked Issues
