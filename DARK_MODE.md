# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, Ctrl+Alt+Shift+D steps dark's character wells through dark, black on white, and dark with the hotkey keys in the brush's colours. The keys are temporary (src/ui/appearancePreview.ts). Dark is direction B of https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf: surfaces in tiers, one-pixel bevels, flat tool buttons with a blue latch, and the options bar's latched controls pressed into the dark.

## Open Issues

- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Or a third: the rest with the chrome, and a bound hotkey key in the brush's foreground and background (in light too), so it shows what pressing it paints; a see-through background shows as the plate's default. All three are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`) and, for the third, `--brush-fg` / `--brush-bg` set on the hotkey row, stepped by Ctrl+Alt+Shift+D through `data-character-wells` (`chrome`, `paper`, `brush`); pick one, then drop the others and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.
- The backdrop in dark: Match canvas puts the light grey (#b8b8b8) behind a light canvas in dark chrome, where it clashes. Leaning to following the appearance, with Dark and Light as overrides (Illustrator's Match User Interface Brightness, verified), and the light grey moved toward middle grey (#777777, about 4.6:1 against both black and white) so it suits either canvas. That needs the inverse marks drawn in a fixed ink where they run onto the backdrop, and a darker canvas edge line on it. Rules, greys, wording and a Settings mock: https://claude.ai/artifact/JRyKkobJ3Eso5ts3bLqPeq.

## Parked Issues
