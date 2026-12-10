# Changelog

All notable changes to Ascii Plates are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Convert Default Colors to Palette, Remove Colors and Remove Attributes, in the Document menu beside Clear Canvas. Convert paints every cell drawn in the default colors in the palette colors nearest them, Remove Colors puts every color back to the default colors, and Remove Attributes takes off bold, italic, underline, strikethrough, blink and reverse.
- Canvas View, in the View menu and the status bar: Standard, Grayscale to check values without colors, and Plain Text to see the picture as plain text, with no colors or attributes. Next View (Cmd+Shift+G) steps through them.
- Flip Horizontal and Flip Vertical in the preview's menu.
- A Font Browser, from the three dots beside the font list or Font Browser… in the Document menu: the installed monospaced fonts, each shown as a sample on the grid, by the characters it has, and with the document drawn in it.
- In the browser, the fish menu ends with a link home to ascii.mozz.us, in that site's title type.
- A Backdrop setting, on the General tab of Settings: dark behind a dark canvas and light behind a light one, or always one or the other.

### Changed

- The window's grays are lighter and neutral, in the manner of Windows 2000. The canvas casts a shadow in place of its black edge.
- Open Reference Image… and Remove Reference Image are in the Document menu rather than File, and View ▸ Reference Image shows and hides the image on Cmd+/.
- The status bar reads as the canvas, the zoom and the canvas view, the brush and its layer, then messages, all from the left.
- On a Mac the app is named Ascii Plates in Finder, rather than ascii-plates.
- A new app icon and .plate icon: the typed fish, white on ANSI blue, in place of the fish emoji on white. A plate's icon is a page carrying the app icon.
- About in the desktop app no longer shows when the build was deployed; the browser's still does.
- About shows the typed fish over the name in place of the icon. In the browser it shows when the build was deployed and its commit, each on its own line, in place of the version.
- A window narrower than 900 pixels no longer collapses the sidebar; it stays as you left it. Collapsing or expanding the sidebar, or turning a tablet, no longer refits the canvas.
- In the desktop app, a document dropped on a window opens in that window, as Open in Current Window does, after asking about unsaved changes. Holding Option is no longer needed.
- The drop label is one line: "Drop to open in the current window", and "Drop to replace the reference image" when there is one to replace.

- Block elements are drawn by the font again, as the shades are, so a full block is no taller than the shades beside it. Set the line height to 1 to close them up.
- Refresh for the font list is in the Font Browser, and the list is read again whenever the app comes to the front.
- Undoing typed text, Backspace or Delete puts the text cursor back where it was, and redo moves it on again.
- Undoing a move, paste, cut or delete puts the selection back where it was, and redo moves it on again.
- The canvas scrolls to keep the text cursor in view as you type or move it from the keyboard, and to show what an undo or redo changed.
- The text cursor is a still, dotted outline while a field, a dialog or another window has the keyboard, and solid whenever typing would land on the canvas.
- Select All, Invert Selection and a mask's To selection switch to the Select tool, unless Select, Lasso or Pan is in hand.

### Fixed

- The status bar no longer shifts by a pixel when the cursor position is at its longest.

[unreleased]: https://github.com/michael-lazar/ascii-plates/commits/main
