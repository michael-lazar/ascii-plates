# Issues

Current work. Add items here; anything parked for later goes in
[TODO.md](TODO.md).

## Open

- There is a bug when drawing wide characters like emojis using the brush. When moving left/right it overwrites the trail and erases the line as it moves.

Not yet but likely next

- Add a spline tool that allows adding drawing guides above the canvas that and be repositioned, curved, deleted, etc.
- Docking with the tabs on the left. Each tab should have the ability to be dragged out and undocked, and dragged back in to redock.

## Done

- **A mark that has to be seen is the inverse of what it is on.** The tool
  cursor, the dashed outline of a line, box or ellipse in progress, the
  stamp's block, and the picker's hover and selection rings were each a
  pale mark and a dark one side by side, on the hope that one of them
  would land. They are drawn as the difference against the artwork
  instead — white differenced is 255 minus the backdrop — so a mark cannot
  come out the colour of the thing it is drawn on. On the canvas that is
  `globalCompositeOperation`, in the picker `mix-blend-mode`, and the only
  backdrop it cannot answer is an exact mid grey, which has no opposite.

- **The stamp is no longer pinned to where the clipboard came from.** It
  wrote through `edit`, which clips to the selection — and after a copy the
  selection still up is the one the block was lifted from, so every stamp
  landed back inside it. The stamp and the ghost under the pointer both go
  through `store.unclippedContext()` now, the same way the cells a move
  drag sets down do.

- **A new selection takes the old one's place as it is drawn.** The marquee
  only replaced on release, so the previous outline stayed on screen with
  the new one crawling over it. A replacing press drops it at once, which
  is what the gesture had already decided; shift and alt keep it, because
  adding and subtracting need something to add to.

- **Colours are picked as colours.** The canvas defaults, the border's two
  slots and the title and caption colours were dropdowns of slot names,
  which asks you to know what "Bright Yellow" looks like in a theme you may
  have just changed. `src/ui/ColorChooser.tsx` shows the chosen colour as a
  swatch and opens the palette under it, laid out the way the brush's own
  palette already is. Transparent shows the chequer rather than a word.

- **The installed fonts arrive on their own.** The button always worked;
  it just repopulated a closed dropdown and said nothing, which from the
  outside is a button that does nothing. The local font API is
  permission-gated and wants a user gesture, which is why it was behind a
  press at all — but Electron grants it outright, so the list is now read
  on launch and the control is a Refresh, for a font installed since. A
  browser that refuses without a gesture gets one from that same press.
  Either way the result is reported, and only the fixed-pitch families are
  kept: 81 of 363 on this machine. Monospace is measured rather than asked
  about, since nothing in the font list records it — `isMonospaced`
  compares the advances of four very different glyphs.

- **A family name is quoted before it reaches CSS.** An unquoted name is a
  run of identifiers and an identifier cannot begin with a digit, so
  `16px IBM 3270` is invalid and leaves the canvas on whatever font it had.
  That is no longer theoretical now that the installed list is offered.

- **The font settings can be put back.** One button for the family, size,
  spacing and line height together.

- **The zoom is a field rather than a readout.** Typed as a percentage,
  which is how the status bar says it and how anyone would name it.

- **The character picker is a preview, not a list.** The grid is set in the
  plate's own font and painted in the brush's foreground over its
  background, so a character is seen the way it will land. A transparent
  brush shows the canvas default, which is what is under it.

- **Characters this machine cannot draw are hidden.** A catalogue of
  identical empty boxes is not one you can pick from. `src/render/glyphs.ts`
  draws each character and compares the pixels against the box itself —
  measuring the advance would be cheaper and wrong, since plenty of real
  glyphs are exactly as wide as the box. It refuses to answer at all where
  the test cannot be trusted: no canvas, missing characters that do not
  look alike, or a box it cannot tell from a letter. Brought back by the
  Show Missing toggle, which disables itself in that case.

- **Recent characters are named.** The group was built without consulting
  the catalogue, so a tooltip read the code point twice over. The name
  index is shared with the plate's own characters now, and a character the
  catalogue has no name for — a range category, a private use area code
  point — says its code point once.

- **The tool size has room and a caption.** A bare number in a column of
  icons does not say what it counts. The toolbar's gaps and separators
  were opened up at the same time.

- **The status bar stopped jumping.** Its cells were sized to their
  contents and laid out left to right, so a coordinate ticking from 9 to 10
  shoved everything after it along. Each readout that changes is pinned to
  the longest thing it can say, in `ch` of the face it is set in — the
  coordinate and canvas cells from the plate's own digit count, so they
  widen with a bigger plate rather than being guessed at.

- **Adjustable tool size.** `src/core/nib.ts` turns a run of cells into the
  block a wider nib covers; the brush, eraser, line and shape outlines all
  go through it, and the hover cursor outlines the whole footprint. `[` and
  `]` step it. A filled shape has no stroke to widen, so the control hides
  rather than quietly doing nothing.

- **Icons for the rest of the chrome.** The layer row's eye, padlock and
  mask, the add/duplicate/delete/raise/lower row, the panel disclosure, the
  dialog close and the size steppers. Same hairline language, drawn on the
  same 20x20 grid with the stroke scaled so a 12px icon reads at the same
  weight as a 19px one.

- **Recent characters mean what they say.** They are recorded when a
  character is placed, not when it is picked out of the catalogue, and the
  group is shown in code point order so it does not reshuffle under the
  pointer. The stored order is still recency, which is what decides what
  falls off the end.

- **Toolbar icons.** The hairline set, drawn in `src/ui/icons.tsx`. The four
  sets that were offered are kept at
  <https://claude.ai/code/artifact/472fb1d8-64ef-4feb-98e6-b7974d48d333>
  if another one is ever wanted.

- **Dragging a character from the picker to the canvas is gone.** Clicking
  loads the brush and double-clicking places it, which is what the drag was
  a third way of doing. The drag media type went with it.

- **The character grid no longer spaces its rows out.** The grid is a fixed
  height, and auto-sized tracks were stretching into whatever was left over
  — worst in Recent, which is short. `grid-auto-rows` plus
  `align-content: start` pins each row to a cell's height.

- **Box and ellipse tools.** `src/core/shapes.ts` turns a drag's bounding
  box into a stencil, and an outline is that stencil's edge, so the two
  styles never disagree about where a cell goes. Shift squares the box off.
  The drag is previewed dashed, the way the line tool previews its run.

- **A stamp tool.** Clicking puts the clipboard down at that cell, with the
  block ghosted under the pointer and clipped to what would really be
  written. Unlike Paste it leaves no selection behind, so the next stamp is
  not clipped to the last one.

- **The hotkey bar went to the top and came back.** It sits under the
  workspace again, which is where it reads better.

- **The hotkey bar stopped eating vertical space.** The app laid its rows
  out with `grid-template-rows: auto 1fr auto auto`, which assigns the
  stretching row by position. On the desktop the menu bar is the OS's, so
  there were only three children and the `1fr` landed on the hotkey bar.
  The app is a flex column now, and only the workspace grows.

- **A shift-drag squares a shape to the eye, not to the cell count.** A
  cell is about half as wide as it is tall, so equal rows and columns drew
  a tall rectangle and an oval. The constraint runs in screen space, with
  the cell's aspect carried on the drag so the preview and the committed
  shape cannot disagree.

- **A shape drag is no longer pinned to the canvas.** Carry it past the
  edge and the shape keeps growing, which is how an arc across a plate gets
  drawn — it is a slice of a much larger circle. `shapePoints` takes a clip
  and builds its stencil a row at a time, so a shape far bigger than the
  plate costs no more than the plate does.
