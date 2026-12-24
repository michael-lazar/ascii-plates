# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, and Ctrl+Alt+Shift+D steps through the dark greys (Charcoal, Graphite, Near-black). Both keys are temporary (src/ui/appearancePreview.ts).

## Open Issues

- The rulers stay white: their colours are written out in src/render/rulers.ts and cached once in CanvasView.tsx. Draw them from the tokens and redraw on a change.
- Pixel icons keep their black outlines on the dark grey: the Fg, Bg and Attr toggles on the options bar, the Swap and Reset buttons, and the corner marks on the colour swatches. Consider Fluent icons for Fg, Bg and Attr in place of the checker icons, to match the tool column, or dark versions of the existing ones (see https://claude.ai/artifact/QF3Z7cyp8Cpv1L1gyZCf1w).
- The character previews (the character grid, the selected character, the magnifier, the status bar's character, the hotkey keys) turn dark with the chrome. The design meant them to stay black on white, as the canvas draws them (`--paper` / `--ink`).
- Focus rings (the dotted ring on a control reached by Tab, and the default button's outline) are drawn in `--chrome-dark`, which disappears on the dark face. The design gives them a `--focus` token equal to `--text`, as Windows 2000 drew the focus rectangle.
- The bevel greys as a whole: the shadow lines are near-black and the field sits between them, so the edges of inputs, wells and buttons disappear. Being tuned as one set in https://claude.ai/artifact/EwtBCWKGeM8UVhL3zxJqWk (strategies: Lit edges, Lifted face, Light wells), rather than control by control.

## Parked Issues
