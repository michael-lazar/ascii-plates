# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, Ctrl+Alt+Shift+D steps dark's character wells through dark, black on white, and dark with the hotkey keys in the brush's colours, and Ctrl+Alt+L steps the latched look. The keys are temporary (src/ui/appearancePreview.ts). Dark is direction B of https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf: surfaces in tiers, one-pixel bevels, flat tool buttons with a blue latch.

## Open Issues

- How a latched button (a selected tool, a segment, an Affects switch that is on) should look. The blue fill reads as chosen but not as pressed in; light's checker carries both. Looks to try per kind of button (tool column, one-of-several segments, on/off switches): blue, soft blue, a lighter face, pressed into the dark, a lamp, three dithers and an accent ring, on the real chrome: https://claude.ai/artifact/AurcUEGcei4DkRVnkk6orE. Four are in the app, on every latched control at once: Ctrl+Alt+L steps `data-dark-latch` through blue (the default), blue tools with the lighter face on every other latched control (`mixed`), a lighter face (`lit`), pressed in (`well`) and the dark dither (`dither`). Pick one, then drop the rest and the key.
- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Or a third: the rest with the chrome, and a bound hotkey key in the brush's foreground and background (in light too), so it shows what pressing it paints; a see-through background shows as the plate's default. All three are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`) and, for the third, `--brush-fg` / `--brush-bg` set on the hotkey row, stepped by Ctrl+Alt+Shift+D through `data-character-wells` (`chrome`, `paper`, `brush`); pick one, then drop the others and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.

## Parked Issues
