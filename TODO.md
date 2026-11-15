# To do

Current work. Add items here; what is parked waits under "Not yet but
likely next", and what is finished moves to [docs/done.md](docs/done.md).

Always commit changes as you go.

This application is alpha level! You can break compatability without migrations.

## Open

- Should be able to click and drag on the 256 color slider, like the true color slider works.
- Do a pass over the UI for options for tools
- text cursor should be an underline or blink (see moebius/javE)
- Add a bit more padding/emphasis to submenus in the chracter picker, for example emoji categories.
  - Should scale with 2x size
- Clear Margin (Document menu and panel): should be show/hide instead of an erase
- Should be able to delete a layer with the del key
- For the canvas size input, I would like to include "width" and "height" labels (or rows/cols) next to the boxes. Same for border margin.
- In the browser build, Ctrl+9 picks the ninth tool (Select) instead of Fit to Window, which the
  menu bar and the Pan tool's Fit to window tooltip both promise. The desktop menu's accelerator
  catches it first, so only the browser is affected.
- Paste modes: the options bar says "Under", both menus say "Underneath". Pick one.

## Parked

- Revisit all of the help dialogs and their wording.
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md))
- Search for a unicode character by drawing it.
- Do a sweep over hotkeys