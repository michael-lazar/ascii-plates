# Changelog

All notable changes to Ascii Plates are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- The Reference tool's options have a _Show_ checkbox, as the Spline tool's do.
- Click a ruler to add a mark, or drag along it to add a span.
- Cmd+Shift+' shows splines and Cmd+Shift+; shows ruler marks.
- The Crop tool has a _Fit to content_ button, which moves the crop area to the art without cropping.
- A floating Characters panel can be resized.

### Changed

- Tool tooltips show only the tool's name and shortcut.
- The preview window goes anywhere in the app, resizes freely, and zooms and pans as the canvas does.
- Ascii Plates is out of alpha: plates you save will keep opening in later versions.
- The status bar no longer names the brush's attributes; its character shows them.
- The Font Browser shows only the cell's ratio, as _Ratio: 1 : 1.99_.
- Right-click the Guides button to show them or choose a 2 × 2 to 5 × 5 grid.
- Grid, guides and the other overlays are in View ▸ Show.
- The Grid switch is renamed Cell Grid.
- Show Preview is renamed Show Preview Window.
- Canvas View is renamed Display Mode.
- Show Layer Mask is in the Layer menu, and Mask the Frame only on the Frame panel.
- Convert Default Colors to Palette is renamed Replace Default Colors…, and shows which colors the defaults become before you change them.
- Updated the color palette UI.
- Updated the hotkey bar UI.
- The status bar's character is drawn black on white in a two-column box.
- The status bar's display mode is labelled _Display_, and the canvas size, zoom and display mode light up under the pointer to show they can be clicked.
- The brush starts loaded with the letter "a" rather than a full block.
- A thin gray line marks the canvas's edge.
- Exports to ANSI are saved as `.utf8ans`, since they are UTF-8 rather than the CP437 of a classic `.ans`. The app no longer opens `.ans` files.
- The Amiga hotkey set is renamed Latin-1.
- The sidebar collapses and expands from a strip across its top, rather than a switch at the end of the options bar.
- A floating panel no longer leaves a sunken bar in the sidebar.
- A single click changes a color in the Theme Editor.
- The hotkey bar is labelled _Hotkeys_, and its _Edit…_ button is gone.
- Spaces in typed text let the layer below show through, as pasted text does.
- Dragging an ellipse shows its curve again, without a size tag.
- Underline, strikethrough and reverse run across the gaps between words in a selection.
- Picking a color with a selection recolors it.
- Shift snaps spline points to 15-degree steps.
- Frame is a separate panel at the end of the sidebar.
- On the Spline tool's options bar, _Visible_ is now _Show_, _Delete spline_ is now _Delete_, and _Clear all_ stands apart at the end.

### Removed

- The PETSCII, Dingbats and Roguelike hotkey sets.
- The Monokai theme.

### Fixed

- The status bar no longer flickers or shows old instructions when a button is clicked.
- The Crop tool's shade and the canvas's shadow suit the dark and light backdrops.
- Text dragged off the canvas no longer shows the checkerboard behind it.

## [0.1.0] - 2026-12-11

First release.

[unreleased]: https://github.com/michael-lazar/ascii-plates/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/michael-lazar/ascii-plates/releases/tag/v0.1.0
