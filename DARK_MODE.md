# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, Ctrl+Alt+Shift+D switches dark's character wells between dark and black on white, Ctrl+Alt+T steps the strength of dark's blue tint, and Ctrl+Alt+L steps the latched look. The keys are temporary (src/ui/appearancePreview.ts). Dark is direction B of https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf: surfaces in tiers, one-pixel bevels, flat tool buttons with a blue latch.

## Open Issues

- How a latched button (a selected tool, a segment, an Affects switch that is on) should look. The blue fill reads as chosen but not as pressed in; light's checker carries both. Looks to try per kind of button (tool column, one-of-several segments, on/off switches): blue, soft blue, a lighter face, pressed into the dark, a lamp, three dithers and an accent ring, on the real chrome: https://claude.ai/artifact/AurcUEGcei4DkRVnkk6orE. Four are in the app, on every latched control at once: Ctrl+Alt+L steps `data-dark-latch` through blue (the default), a lighter face (`lit`), pressed in (`well`) and the dark dither (`dither`). Pick one, then drop the rest and the key.
- The secondary colours were tuned for the old dark greys and look off on the new ones: the rulers' marks and spans (`--ruler-mark`, `--ruler-mark-faded`, `--ruler-band`, now on a lighter ground, oklch 0.34), the pointer hairline and hot tag (`--ruler-marker`), the options bar's icon blues (`--icon-blue`, `--icon-blue-ink`), the dialog title bar and the focus ring. Revisit them together, probably derived in OKLCH as the greys are.
- The character previews (the character grid and its empty state, the selected character, the magnifier, the status bar's character, the hotkey keys): dark with the chrome, or black on white as the canvas draws them? Both are in, on `--paper` / `--ink` (and `--ink-secondary`, `--paper-rule`), switched by Ctrl+Alt+Shift+D through `data-character-wells`; pick one, then drop the other and the key. The Font Browser's grid, Character Lookup's results and pad and the Text Styles samples, which the design also listed, still follow the chrome.
- How strong the blue tint is. Every dark grey is an OKLCH lightness at hue 258 and one chroma (`--tint-h`, `--tint-c`); Ctrl+Alt+T steps the chroma through `data-dark-tint`: neutral, 0.010, 0.015, 0.020 (the default), 0.025 and 0.030. The canvas backdrop, the colour wells' seams and ground and the keylines round colour chips stay neutral. Pick one, then set `--tint-c` and drop the steps and the key. The hue could be stepped the same way if 258 is not right.

## Parked Issues
