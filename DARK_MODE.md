# Dark Mode

What still needs fixing or revisiting in the dark appearance. The plan is in [docs/design/dark-appearance.md](docs/design/dark-appearance.md).

Ctrl+Alt+D switches between light and dark, and Ctrl+Alt+Shift+D steps through the dark greys (Charcoal, Graphite, Near-black). Both keys are temporary (src/ui/appearancePreview.ts).

## Open Issues

- Near-black, being tuned in an artifact (_Dark buttons and icons_, https://claude.ai/artifact/KWhr3ASbH2g7rhLewUQ38x), which restyles a capture of the web build live:
  - The dialog title bar's blue (`--highlight`, #2b55c4) looks off theme. Options: a deeper blue, slate, or the grey raised bar a floating panel has; and whether the highlight (selected layer, menu item) follows.
  - Buttons are the panel's own grey, so they barely stand out from it, and the black lower edge under them is hard to see. Options: lift the button face over the panel, or brighten the light edges only, as Charcoal and Graphite effectively do.
  - The latched (pressed) state is a light checker, lighter than the buttons beside it, which reads as unnatural. Options: a dim checker, a solid sunken fill darker than the panel, or one tinted with the highlight.
  - Disabled labels (Reference's Opacity and Scale with no image, Swap, Reset) are too close to the panel: #5e5e5e on #282828 matches light mode's ratio but reads far fainter (APCA Lc 16 against light mode's 37).
  - The Affects (Char, Fg, Bg, Attr) and paste mode (Transparent, Over, Under) icons need redrawing: black keylines on the dark bar, and pixel art beside the Fluent tool column. Options: the pixel drawings re-inked, or redrawn in Fluent's line or filled style.
- Pixel icons keep their black outlines on the dark grey: the Fg, Bg and Attr toggles on the options bar, the Swap and Reset buttons, and the corner marks on the colour swatches. Consider Fluent icons for Fg, Bg and Attr in place of the checker icons, to match the tool column, or dark versions of the existing ones (see https://claude.ai/artifact/QF3Z7cyp8Cpv1L1gyZCf1w).
- The character previews (the character grid, the selected character, the magnifier, the status bar's character, the hotkey keys) turn dark with the chrome. The design meant them to stay black on white, as the canvas draws them (`--paper` / `--ink`).

## Parked Issues
