# Done

What has been finished, newest first, and why it was done that way.
Current work is in [CLAUDE.md](../CLAUDE.md).

This is a record rather than a list to work from: nothing here is
pending, so nothing here needs reading before picking something up.

- **The title bar on macOS is the chrome's color in dark.** In light it
  was liked better as it was, so there the page copies the native bar's
  look (measured off an AppKit window). It is not the native bar: a
  window's title bar style is fixed when it is made, and Appearance can
  change while it is open. Electron cannot tint a
  native one, so it is hidden (`titleBarStyle: "hidden"`, which keeps the
  window buttons) and the page draws a 32px strip in its place, a native
  bar's height on macOS 26. Merging it into the options bar would have
  saved the height, but crowded the tool's name and left little to drag
  the window by. Given up: the proxy icon, and the folder menu a
  Command-click on the name gave. The strip goes in full screen, where
  the host tells the page (`window:fullScreen`). macOS takes every press
  on it, so floating panels and windows stop below it, and the page's
  smallest height is 652 there. Windows, Linux and the browser are
  unchanged.

- **Select's icon is a dashed square.** It was Fluent's `select_object`,
  whose corner handles read as a transform box and whose long lines read
  as solid at 20px. `square_hint` (Regular) is the marquee paint programs
  use (from memory) and pairs with the dashed Lasso: in the column, the
  solid Box and Ellipse draw and the dashed shapes under them select. It
  shares Box's outline, so the dashes alone tell the two apart; a wide
  marquee drawn for the app was the runner-up. Explored in
  https://claude.ai/artifact/5iQwWwD6LXYkuLooLECXrG.

- **An ellipse is dragged corner to corner, framed and tagged as a box
  is.** Its size tag went when it stopped sharing the box's frame, which
  read as a square round a round shape. Putting the tag back alone looked
  added on, because a drag from the center leaves nothing at the corners
  for a tag to belong to. So the drag changed instead. Krita's and GIMP's
  manuals both describe dragging an ellipse inside its bounding rectangle
  (verified), as Photoshop, Illustrator, Figma and Aseprite do (from
  memory), and none found starts from the center. The press and the
  pointer now hold the frame's corners, so the frame says what is being
  held, and the tag sits where every other one does. Even sizes became
  possible. Holding Alt once the drag has begun draws from the center,
  for a box too, as it does for the crop, the reference image and a
  ruler span; Alt before the press still picks up the cell. What was given
  up is the curve passing through the pointer. Shift and Alt now take
  effect on a shape with the pointer still; before, a key pressed without
  moving changed the shape only as it landed. Every size tag is held at
  the edge of the view when its corner is out of it. Explored in
  https://claude.ai/artifact/JtgY5mYHYD2RyCmt7Zp7LB.

- **No Deselect or Reselect command.** Select and Lasso had a button beside _Select
  all_ and _Invert_, the Edit menu an item, and both the key Cmd+D. Esc
  and a click off the selection do it, so all three are gone, though
  Photoshop has the key (from memory). _Reselect_ and its
  Cmd+Shift+D went with them, and so did the last selection the store
  kept for it: one let go of comes back only with an undo that restores
  it. Since deselecting goes back to the Text tool, pressing the button would have
  swapped the bar out from under the pointer.

- **Deselecting goes back to the Text tool.** A click off a selection
  already did, but Esc and _Deselect_ (Cmd+D, the menu, the bar) left
  Select or Lasso in hand with nothing selected. They share
  `clearSelection`, so all of them go back now, the cursor left where it
  was. With nothing selected the tool stays, or Esc would put away a
  Select just picked up; Pan stays too, since it only carries a
  selection along. Photoshop keeps the marquee tool on deselect (from
  memory), but there the next key is a shortcut and here it is text, and
  a drag under the Text tool selects again. Esc on a paste not yet placed
  goes back too: the paste had picked up Select, and throwing it away left
  Select with nothing selected. Delete and Cut keep the tool, and so does
  Esc on a marquee still being dragged or a move, which leaves its cells
  selected.

- **The backdrop's default is called Adapt to color theme.** _Match
  canvas_ promised the canvas's colour, but it only picks the dark or the
  light grey by the document's default background, which is the theme's
  _Bg_. _Adapt to theme_ could be read as following the appearance (the
  dropped _Match appearance_), so _color_ ties it to the Theme Editor's
  colours; _Dark or light by theme_ was the other option. The stored
  value stays `paper`. The browser's appearance kept _Match system_ over
  _Match browser_: a browser's own mode usually follows the system, and
  the font dropdowns already say _(system)_ there.

- **Fill outlines the cell it would match.** Fill had nothing under
  the pointer until a press, since the hover preview of its region went
  for flickering over the art and doing nothing for a finger. It is in
  `OUTLINED_TOOLS` again, reading the cell as the Dropper does
  (`wholeGlyph`): the glyph already there is what a whole-cell fill
  matches, so that is what is outlined, not the brush or its nib. The
  outline is dropped where a fill would write nothing, as the other
  writing tools' is, and the region is still traced only while pressed.

- **About credits no third party.** The Fluent line came out once
  every notice shipped in `licenses/`: the licenses ask for the text to
  travel with the app, not to be on screen, and About stays the app's
  own name, version, repository, license and copyright.

- **Every build ships its third-party licenses.** `licenses/` in the
  build holds the Fluent icons' MIT text, the Permanent Marker font's
  Apache 2.0 (moved there from beside the font, where it never reached
  the build) and `npm-packages.txt`, generated from the npm packages
  actually bundled (React, React DOM, scheduler) by a small Vite plugin
  rather than a dependency. A bundled package with no license file
  fails the build, so a notice cannot go missing as dependencies change.

- **The Fluent icons are the tool column's.** The picks of 24 December
  stand, the style switches included over the old pixel ones: they are
  inline SVG in `icons.tsx` now, in one ink (`.fluent-icon`, the dark
  grey-white they were judged in through the preview's 0.91 invert), a
  greyed one faded rather than embossed as the preview showed it. About
  credits Fluent under its MIT licence, whose text ships in
  `public/licenses`. The preview and its keys are gone; the pixel tool
  column is kept as data in `icons.legacy.tsx`, as the hairline set
  before it was. The Spline tool, with no button, has no icon.

- **The dark appearance is done, bar the character wells.** Its running
  list (DARK_MODE.md) went with the issue; polish goes on as it is
  noticed. Which way the character wells go is still open, with the
  temporary Ctrl+Alt+Shift+D to compare them.

- **Select a ruler mark and press Delete.** A click anywhere on a mark
  or span selects it, as a guide is clicked in Figma (from memory), and
  whatever a drag makes, moves or resizes is left selected, so a wrong
  one goes with one key. Delete and Backspace take it before the canvas;
  the cell selection stays, since it may have taken a lasso to make and
  the mark is cheap (Illustrator's one selection, guides included, from
  memory, was turned down for that). Esc, a press on the canvas, a tool
  change, hiding the marks and an undo let it go. It is kept with the
  list it is a place in (`rulerSelection`), so anything that puts a new
  list on the plate ends it without clearing by hand; a redo brings
  back the list and the selection with it. A click inside a span used to
  add a mark there and now selects the span: the add was confusing, and
  a span reads as one thing, band and all. Drawn navy on its ruler, a
  span washed on the canvas as while dragged; hover keeps the navy tag
  only. The bare ruler's hint lost _Right-click to delete_, which was not
  true of the bare ruler. A mark is _Ruler mark at 24_ in the status
  bar and a span _Ruler span from 8 to 19_, dragged, selected or not;
  a _(Delete to delete)_ after the selected one was tried and dropped,
  the navy and the menu's _Delete_ being enough. The span was _12 columns
  (8-19)_, which did not say what it was about, and its width is on its
  band already. The right-click
  menu's items can show a key (`shortcut` on `PopupItem`), and Delete
  Mark shows _Delete_. Moving the selected one with the arrows was left
  out: the arrows already move the cursor and a held block. Weighed in
  https://claude.ai/artifact/HYXwpFUGwPxjK9ZGKMANzS.
- **Settings opens on General, its first tab.** New Documents was first
  and opened, but General now holds what Settings is mostly opened for,
  the appearance and the backdrop, and art applications and Mac apps put
  their general pane first (from memory: Photoshop, Safari, Finder,
  Aseprite). It always opens there rather than on the last tab used:
  with two tabs, the same place every time.
- **Settings shows what can be seen as it changes.** The appearance,
  the backdrop, the text cursor and _Disable blinking text_ show in the
  window the moment they are changed, so the dark appearance can be
  judged before it is kept. OK keeps them; Cancel, Esc and the close box
  put them back, which is what Cancel means in a dialog that previews.
  The store shows them over the saved preferences without saving them
  (`previewSettings`, `endPreview`), so no other window sees them before
  OK, and a change saved meanwhile is saved without them. The rest of the
  settings wait for OK: they change nothing on screen, and two act at
  once (the agent bridge, the reopen list). Applying everything as it
  changes, with _Done_ alone or _Close_ and _Revert_, was weighed and set
  aside: Microsoft's guidance is a dialog that commits on OK or one with
  no OK and Cancel at all (verified), and Revert beside Restore Defaults
  would be two kinds of going back.
- **Fewer settings on the General tab.** The line under the Backdrop
  dropdown went: its choices say enough. Touch's _Pan with one finger_
  went too, leaving what it overrode: one finger draws until a pen first
  touches the canvas and pans from then on, kept as `penSeen` (read from
  the old `penOnly` when that was on). Always panning was weighed and set
  aside, since a touch screen without a pen could then not draw at all.
  _Animate blinking_ became _Disable blinking text_, ticked to stop it,
  since blinking is what happens unless asked otherwise.
- **Appearance in Settings, and Match canvas back for the backdrop.**
  _Appearance_ heads the General tab: _Match system_ (the default),
  _Light_ or _Dark_, shared by every window, replacing the temporary
  Ctrl+Alt+D switch (Ctrl+Alt+Shift+D stays for the character wells,
  still undecided). The page puts it on the root before the first paint
  and follows the system's mode under _Match system_; the desktop app
  sets the native menus and title bar from it and opens each window in
  its frame colour, from a copy kept beside the session. _Appearance_ is
  macOS's word for the setting; _Match system_ pairs with the Backdrop's
  _Match …_ choices. _Match canvas_, the backdrop's old default rule, is
  a choice again, stored as `paper`, so the old stored `canvas` can still
  mean the new default.
- **The backdrop follows the appearance.** _Match canvas_ drew the
  backdrop dark behind a dark default background and light behind a
  light one, which in the dark appearance put the light grey (#b8b8b8)
  inside the near-black chrome whenever the canvas was light: the
  brightest thing in the window. The default is now _Match appearance_:
  dark (#2e2e2e) in the dark appearance and light in the light one,
  whatever the canvas, with _Dark_ and _Light_ as before. It is what art
  editors do, checked rather than remembered: Illustrator's _Match User
  Interface Brightness_ and GIMP's _From theme_ follow the interface,
  Figma gives a new file the theme's canvas colour, and none of the apps
  checked matches the surround to the document. Photoshop's Default
  pasteboard could not be confirmed either way. The cost is black art in
  the light appearance, now on the light grey; _Dark_ is one setting
  away. A middle light grey that suited both papers was weighed and the
  shade kept: middle grey is the one the inverse marks cannot be seen
  on. Backdrop moved to the top of the General tab, where the
  appearance setting will go above it, and a line under its dropdown
  says what the chosen value does, which the tooltip alone did before.
  A saved _canvas_ reads as the new default. The canvas, the preview
  window, the Font Browser and the Theme Editor draw again when the
  appearance changes. Weighed in _Backdrop and appearance_
  (https://claude.ai/artifact/JRyKkobJ3Eso5ts3bLqPeq).
- **The selected character draws a built-in glyph.** The Characters
  panel's selected character was always set in the plate's font, so a
  character the app draws itself, such as a sextant, showed the font's
  missing-glyph box there while the grid drew it. It is drawn as the grid
  draws it now, with the character kept as clipped text.

- **Fluent icons, picked one by one, previewed in place.** After a sweep
  of sixteen icon sets, Fluent UI System Icons (MIT, 20px) were picked per
  button, Regular or Filled each, with Blink and Reverse drawn in Fluent's
  style since Fluent has neither. Fluent's 20px stamp is published as
  `classification`. The Guides switch was meant to stay dashed so it would
  not read as a second cell grid; `frame` was picked instead. The app opens
  on the picks through a temporary preview (`src/ui/iconPreview.tsx`) with
  keys to compare them with the old icons and to flip single icons between
  weights; the final choice and the preview's removal are parked in
  CLAUDE.md.

- **Enter moves the cursor down only in the Text tool.** It did so under
  every tool, as it had since the first version, so a held Enter that
  finished a spline or applied a crop went on repeating, brought the text
  cursor out and walked it down the canvas. The arrows still move the
  cursor under any tool, since it is where a paste lands and Shift and
  the arrows select from.

- **Esc deselects a spline.** Under the Spline tool, with no spline being
  drawn, Esc let go of the cell selection and left the selected spline
  selected, so there was no key to let go of one. Now it deselects the
  spline, point and all, before it reaches the cells.

- **The Spline bar's Delete is _Delete spline_, and sinks for its key
  when the key does the same.** It had no key, by the rule that a button
  takes only a key that always means it: the delete key takes back a
  point while drawing and deletes a selected point, where the button
  deletes the whole spline. Now a command's `shortcut` can depend on the
  state, and this one is the delete key only while a finished spline is
  selected by its line. Renamed so the button no longer reads as
  deleting the selected point. Making the button follow the key, deleting
  a selected point too, was offered and not chosen.

- **A click with the Stamp on nothing picks up nothing.** It used to
  load a stamp of one empty cell, which under Transparent, the default,
  landed nothing while the tool looked loaded, and under Over only did
  what Erase does. Now a click whose glyph shows nothing (`showsNothing`,
  the test Transparent skips by, exported from `src/core/paint.ts`) is
  refused in `grabStamp`: the stamp keeps what it held, a cut lifts
  nothing and makes no step, and the status bar says _Nothing to pick
  up_ (`STAMP_NOTHING_MESSAGE`), worded as _Nothing selected_ and
  _Nothing to undo_ are. A drag is taken however empty, since its empty
  cells hold a block's shape and Over lands them. Refusing an all-empty
  drag too, a message naming the layer the cells are on, trimming empty
  edges and dropping the outline over empty cells were offered in
  https://claude.ai/artifact/S9UuBiHjWfBcECch5Xb5Ks and not chosen.
  Photoshop refuses Copy and Define Brush on an empty selection (from
  memory). This app's Copy still copies empty cells, left alone since an
  empty paste can be cancelled.

- **The canvas has its own pointers, and they say what a held key does.**
  Alt with a painting tool changed only the outline, so it was easy to
  miss. The inventory (https://claude.ai/artifact/BvWrKKN17saNDbuk1CPBak)
  found held keys mean five things, and only keys can be shown before a
  press, since the button is not known until it goes down. A ring for
  Alt (https://claude.ai/artifact/QagmFRntNLJxSDErKQ1bpK) could say one of
  them; badges were chosen instead, the convention for add and subtract
  in Photoshop, Illustrator and Figma (from memory). The crosshair is our
  copy of `NSCursor.crosshair`, measured from it, so the others built
  from its ink, halo and shadow always match it, on every platform. A
  slim pipette, hot spot at its tip, shows picking up, with the Dropper
  and with Alt on the painting tools: a whole pointer, as Photoshop's
  eyedropper is, since picking up is another act and not a variant of
  drawing. Small + and - badges, 7 points and past the arms' tips, show
  Shift and Alt with Select and Lasso, and Alt over a Spline's line or
  point. A scissors badge for the Stamp's cut was tried and dropped: it
  needed more than 7 points to read, and the Copy/Cut switch already
  shows Alt. A ring round the crosshair's middle while the Stamp would
  pick up, after the Clone Stamp's sampling pointer, was built and taken
  out again: it was not liked. Shift-straight and the right-drag are left unmarked. The
  pictures are drawn once into CSS custom properties
  (`src/ui/pointers.ts`); the choice is `canvasPointer` in
  `src/state/interactions.ts`, marked as `data-pointer` on the canvas.
  Not yet checked: whether Electron changes the pointer the moment a key
  goes down, or only on the next mouse move, as some Chromium versions
  have done (from memory).

- **The right button does nothing with the tools that don't draw.**
  Select, Lasso, Dropper, Spline, Reference and Crop used to treat it as
  the left button, a fallback no editor chooses: pixel editors (Paint,
  Aseprite) give it the second colour, and Photoshop, GIMP and Krita a
  menu (from memory). Ignored outright, before a block in hand is set
  down, it is free for a canvas menu later. The drawing tools keep it
  for erasing, and the Text, Pan, Fill and Stamp tools are unchanged.
  `RIGHT_DOES_NOTHING` in `src/state/interactions.ts`.

- **The desktop window no longer scrolls at its smallest.** Electron's
  `minHeight` is the whole window's, so the 620 it was given left the
  page 32 short of the 620 `.app` is held to (588 under macOS's title
  bar), and the page scrolled. The frame's size is measured once the
  window is made and added to the minimum. `useContentSize` would have
  done it too, but it also makes the saved and restored bounds mean the
  page's, so a window would have grown by a title bar on every launch.
  An e2e test in `windows.spec.ts` shrinks the window and checks the
  page is 620 high with nothing to scroll.

- **The Stamp is back, and picks up its own cells.** The old Stamp was
  dropped because it could only lay the clipboard down, which made it a
  slower Paste. This one is filled from the canvas: a click takes the glyph
  under it (both halves of a wide one), a drag takes exactly the box, by
  Copy's rule for a wide glyph the edge cuts through, and Esc empties it.
  That is Petmate's brush, and the custom brush of Deluxe Paint, GrafX2 and
  Aseprite; Tiled calls it a Stamp Brush. It is a tool rather than a mode
  of the brush because a block is the clipboard's kind of thing, not the
  brush's: it ignores the nib and Affects, lands by the paste mode, and
  has an empty state the never-empty brush cannot. Cut is a _Copy_/_Cut_
  switch on the bar, with Alt flipping it and the flipped segment shown
  pressed while Alt is held: the switch makes a run of moves possible
  without a key held, and Alt is the quick way, Tiled's and the
  pixel editors' habit (they cut on the right button, which here
  erases). Cut cells ride `floating`, flagged `stamp`, so the cut and the
  landing are one _Move cells_ step, as Moebius and PabloDraw float a
  moved block; they follow the pointer by their middle with no selection
  round them, and Esc, Undo and a change of tool put them back rather
  than drop them where the pointer last was. After a cut lands the stamp
  is empty, so a click and a click is a move; a copy stays loaded, for
  laying out of a palette. A block is held by its middle, as the brush's
  nib is, and a drag lays it once per block on a lattice from where it
  began, so it tiles instead of smearing. Function keys and the
  Characters panel load a one-cell stamp under it. The icon is the old
  teal one; teal is also the paste modes' hue, which fits the tool that
  lands blocks by them. The column was reordered round it: the eight
  tools that write to the canvas come first and take Ctrl+1 to 8 (Text,
  Brush, Erase, Fill, Stamp, Line, Box, Ellipse), and the Spline, which
  writes nothing to the canvas, gives up its number to sit beside the
  Reference, both being things to compose against. The Dropper pairs
  with the Pan, the two tools that only look, each with a key held for
  it under other tools. Proposal: [design/stamp.md](design/stamp.md).
- **The Frame panel has a Reset and two groups.** _Use frame_ was a
  checkbox heading the panel and _Mask the frame_ another at its foot,
  the same widget at the same weight, so only the graying told the
  switch from a setting. The settings are now two group boxes, as the
  Document panel's Canvas and Font: _Border_ (Style, Margin, the mask,
  Reset) and _Title and caption_, with _Use frame_ above them and
  outside both, so it reads as heading them. A checkbox before the
  panel's name on its title bar, as an effect's is in Photoshop's Layer
  Style or a Develop panel's in Lightroom, was built and dropped: it did
  not look right on the bar. Margin is one row,
  _[4] cols [2] rows_, in shorter boxes with the options bar's 12px
  between the pairs; a unit after each box keeps the first from reading
  as the second's label, which was why they had a row each. _Mask the
  frame_ became _Hide art on the border and margin_, with no tooltip,
  since the label now says which cells. _Reset_ (`resetFrame`) puts the
  border, margin and mask back to the New Documents frame and leaves the
  switch, the title and the caption: the built-in default is off, so
  following it would gray out the panel, Reset included, and the text is
  the document's words, which no other Reset deletes. Weighed against
  keeping the switch as a row, folding an _Off_ into the Border list
  (beside None, which means something else) and laying the rows out in
  canvas order, in https://claude.ai/artifact/2wCkZZbomJNRFgpMq9R3Uj.
  Settings' Frame group matches. The switch's tooltip is _Frame the
  canvas_, since the old one left out the title and caption.
- **Fonts are read once the window can be seen.** On the desktop the
  Characters panel's list for Menlo offered _Allow font access_, which
  the desktop never needs. Chromium refuses `queryLocalFonts` with
  "Page needs to be visible." for a minimised or hidden window, and a
  window that read its fonts then took the refusal for want of
  permission, and kept that answer until something read the fonts
  again. `installedFonts` now waits for `visibilitychange` before asking
  where the page is hidden. Playwright makes every page report itself
  visible, so the end-to-end suite cannot show this; it was confirmed
  with a bare Electron window minimised and hidden, and the component
  test stands in for it.
- **A lasso being drawn is one inverted line, solid where traced and
  dashed where it closes.** The lasso's outline was black dashes alone, so on a
  black plate nothing showed until the ants appeared on release. Its
  traced path is now a solid 1px line drawn as the difference against
  what is under it, as the Line, Box and Ellipse previews already were,
  and the line back to the start is the same line dashed, since it is
  only proposed. A black line on a white underlay, as an edited spline
  is drawn, was tried first and read as a double line. Making the line,
  box and ellipse previews solid to match was tried and reverted: they
  stay dashed, as a drag in progress is everywhere else. Inverting fails
  only on exact mid grey, which the backdrops avoid.
  An audit of other chrome drawn in a fixed colour without a contrasting
  edge found the composition guides, grid lines and idle splines (mid
  grey), the ruler marks (cyan), the preview wash (blue) and the mask
  wash (red); each can vanish on art of its own colour. They were left
  as they are.
- **A wide character's right half refers to the character, except
  where a character is written.** A stroke that keeps the character
  (_Char_ off, or _Replace_) composed its cell from the right half's
  `WIDE_CONT` marker, and `setCell` writes that marker back as an empty
  cell, which cleared the character: coloring the right half's
  background erased it. `runPositions` now sends a cell that would write
  the marker to the left half, composed from the character there, so
  the brush, line, box and ellipse recolor the whole character from
  either half, as Fill and Erase already did. The two halves cannot
  usefully differ: the text and ANSI writers skip the right half and
  write the character in its left half's colors, as a terminal draws it.
  A stroke that brings a character of its own still writes it in the
  column under the pointer, and clears the half it leaves: redirecting
  it would make a stroke dragged across an emoji write the left column
  twice and leave the right empty.
  The stroke's wide-glyph lattice (`RunPhase`) now applies only to a
  glyph being laid, not to one the stroke keeps, so a recolor dragged
  across two emoji an odd number of columns apart recolors both; it
  used to skip the second.
  The hover outline does not follow the rule: it is the nib where the
  pointer is, clipped to it in `drawToolCursor` for a narrow brush, even
  where the stroke will recolor or erase a wide glyph whole. Widening it
  to every glyph it touched was built first, and gave a large nib bumps
  wherever its edge crossed one; the preview shows what will change, so
  the outline only says where the brush is. Erase has no preview and is
  left to its rule. The Dropper outlines the whole glyph it picks up
  (`ToolCursor.wholeGlyph`), from either half; `ToolCursor.span`, the
  width of the glyph under the pointer, went. The preview
  of a write that covers half of a wide character now shows the other
  half cleared (`clearOtherHalves`, from `plateCellCleared`, what the
  plate shows with the layer's cell cleared); it used to leave the
  emoji's left half drawn beside the new character.
  The Text tool's cursor was left as a cell cursor: it steps a column at
  a time and can rest on a right half, where typing writes in that
  column, as a brush with _Char_ on does. Stepping over the whole
  character, as text editors do, was weighed and set aside: those
  editors' text flows, and the Text tool only types over cells, so a
  cursor that skips the right column only takes away the way to type
  into it. Backspace and Delete still take the whole character.

- **The unavailable checker is lighter.** The Swatches' empty wells
  and an unbound hotkey's well wore a checker of `--chrome-shadow` and
  `--chrome`, which was the darkest thing in the chrome and drew the eye
  to what was not there. Its dark half is now its own token,
  `--chrome-stipple` (#a0a0a0), still dark on grey so it is not taken
  for a pressed face's white checker. A pixel of shadow in every two by
  two was tried first and dropped.

- **Reference opacity and scale step onto multiples of 5, and a
  disabled step button stays still.** `NumberField` takes `snap`, which
  steps to the next multiple of the step (`snapStep`), so 37 goes to 40
  or 35 rather than 42 or 32. The opacity and the scale both snap, the
  scale now in 5s from a floor of 5 (`REFERENCE_SCALE_STEP`), and `[`
  and `]` step the scale the same way. A number typed is still taken as
  it is. The step buttons stepped on `pointerdown`, which Chromium sends
  to a disabled button though it withholds the click, so a greyed button
  still stepped; the press now checks the button is enabled, and the
  wheel checks the field is.

- **The reference image's opacity is a field alone, and its scale is
  measured from the fit.** The trackbar beside the opacity field said
  the same thing twice, so it went, and its styles with it; the field
  steps 5% at a time (`REFERENCE_OPACITY_STEP`), from the 5% floor.
  _Scale_ was a percent of the picture's own pixels at 100% zoom, which
  read some arbitrary number on loading; it is now a percent of the size
  the picture fits the canvas at (`referenceScale(ref, box, aspect)`,
  with the box from `referenceBox(plate)`), so it reads 100% on loading
  and after _Reset_. It is still worked out from the frame rather than
  kept, so the file format is unchanged; a canvas resized since reads a
  different scale for the same frame.

- **Commands that change the art stand behind a rule.** On the Select
  and Lasso bars _Delete_ is set apart from _Select all_, _Deselect_ and
  _Invert_, and on the Crop bar _Apply_ from _Fit to content_ and
  _Reset_. It is one rule: what only sets up the tool's own thing (the
  selection, the crop area) comes first, and what changes the document
  after, so the button that changes the art is never beside the one you
  meant. Grouping Reset with Apply, as the Esc and Enter pair (Photoshop
  sets cancel and commit apart together), was weighed and set aside:
  Reset also undoes a Fit to content, and grouping by keys does not carry
  over to the Select bar. The Spline bar's commands all change the art,
  so it keeps one group, with _Clear all_ apart at the end as before. The
  Spline tool's _Finish_ is _End spline_, a verb and its object, as
  _Select all_ is: _Finish_ said neither what ended nor that it was the
  spline, and its tooltip called it a path. _Done_ and _Leave open_ were
  weighed, and a Close button was turned down. Weighed in _Options bar
  commands_ (https://claude.ai/artifact/DniKmcKnrgYLasPnxuMR5s).

- **A click off a selection no longer greys its commands first.** A
  replacing marquee or lasso dropped the old selection on the press, so
  between press and release _Deselect_ and _Delete_ sat greyed out, and
  then the release went back to typing and took them away: a flicker on
  every click off a selection. The old selection now stays until the
  press leaves its cell (the marquee's `strayed`, the lasso's first
  step). A press that has not moved draws nothing, so there are never two
  selections on screen, which is what dropping it on the press was for.

- **A floating Characters panel resizes.** It is the one panel with
  more to show than room to show it in. Every edge and corner resizes it,
  as the preview window's do, and a size grip goes in the bottom-right
  corner, over the space beside the chosen character's name, which keeps
  12px clear of it. The grip is three diagonal ridges, light over shadow,
  the title grip's ridge turned to the corner, as Windows' size grip
  stood at the end of a status bar. The size is kept as how much wider
  and taller the panel is than docked (`growX`, `growY` on its
  placement), so docked it is the sidebar's width with nothing to undo,
  and the size comes back with the next float. `resizePanel` grows it in
  whole steps: a column of the smallest cell across and a row down, at
  2× as well. It never goes smaller than docked, which is the size its
  rows are laid out for. The grid's height is now measured, not the fixed
  196px, wherever it reckons what is in view: windowing, revealing a
  character and Page Up/Down. The edges' class became `.window-edge`,
  shared with the preview. The other panels and the preview window got
  no grip, by choice.

- **A tool's tooltip is its name and number alone.** It used to carry
  the hint too, which the status bar already shows when the tool is
  picked, so hovering the column read as a wall of instructions. The
  Reference hint also lost _or Shift-drag a corner to keep its
  proportions_, which every resize handle teaches; it is listed with the
  unhinted gestures above `TOOLS`.

- **The preview window floats anywhere, as the panels do.** It was in a
  layer of its own inside the canvas's grid area, stopped at the canvas's
  edges and sat under every floating panel. It is now portalled into the
  body, `position: fixed`, and kept by its top left in viewport pixels
  (`previewPosition`), held as a floating panel is: all of it on screen
  across, and down as far as its title bar (`placePreview`). It stacks
  with them through `windowZ`: in front of the panels until one is
  pressed (`previewBehind`), and in front of Character Lookup or behind
  it by which was pressed last (`frontWindow`). Its size gives way to the
  app's window rather than the canvas, and a bottom edge already off
  screen is not pulled up by a resize. Until it is moved it opens in the
  canvas's bottom right, measured from the empty `.preview-layer` left
  over the canvas (`firstPreviewPlace`). The corner and offsets it was
  kept by are dropped, so a window put somewhere before opens in the
  canvas's bottom right once more. Holding to the canvas's nearest corner while over it and
  the app window's otherwise, snapping flush to the canvas's edges, and
  keeping all of it on screen were weighed in _Preview Window Anywhere_
  (https://claude.ai/artifact/1MX8zmJCSH5VsxoLUv8g1S) and turned down
  for behaving as the other floating windows do. Aseprite keeps its
  preview inside the program window unless Preferences ▸ Experimental ▸
  _UI with multiple windows_ is on; Krita's Overview docker floats as a
  window of its own. A window of its own, for a second display, and
  docking it in the sidebar were left for later.

- **Clear Canvas has a group of its own in the Document menu.** Beside
  the three whole-document colour and attribute edits, which are rarely
  used, it read as one of them. Replace Default Colors stays first of
  those three, the group running least to most destructive.

- **Replace Default Colors…** Convert Default Colors, renamed: the
  command swaps one colour for another rather than turning cells into
  something else, and "Replace" is the word art apps use for that. The
  dialog's title, its button and the status line say Replace too.

- **An ellipse drag traces its curve again, untagged.** The dashed box
  and size tag the ellipse shared with the box read as a square round a
  round shape. The ellipse's guide is its own curve once more, dashed
  through the middles of its outermost glyphs (a whole cell in for an
  emoji), and it has no size tag. The box keeps both.

- **The Font Browser's picture is held as the canvas is, and the Theme
  Editor's Canvas tab sits on the backdrop.** The Font Browser panned
  without limit, where the canvas and the preview window keep some of
  the plate in view (`clampViewport`). It keeps its zoom and pan, which
  are for looking at joins close up; the Theme Editor's Canvas tab
  stays fixed, but is drawn fitted on the backdrop with the canvas's
  edge, as the Font Browser opens, rather than shrunk onto flat grey.
- **The preview window and the Font Browser edge the plate as the canvas
  does.** Each drew the plate on the backdrop with nothing round it, so
  a paper near the backdrop's grey had no edge, the reason the canvas
  has its line. Zoomed out or panned, both now draw the canvas's edge
  line and shadow (`drawSheetEdge`, shared with the canvas). Fitted,
  the preview's plate meets its well, which is edge enough.
- **The preview's picture sits in a sunken well.** It sat flat on six
  pixels of frame, the one picture of the plate not in a well, which the
  style guide asks of every well holding the canvas. The well's lines
  tell the picture from the frame whatever the paper, so the frame went
  back to a dialog's three (`PREVIEW_FRAME`). A thin sunken edge, a
  black line, an etched groove, a louder window edge and a size grip
  were weighed in _Preview Window Frame_
  (https://claude.ai/artifact/V3czCqKPY2RfV9KSdbnHGH).
- **The hotkey bar centres on the canvas.** The set and the keys
  together are centred under the canvas area rather than in the bar,
  measured in `useRowCentredOnCanvas`, so the row follows the canvas as
  the sidebar opens and closes. Centring the row in the bar, anchoring
  it all at the left, and anchoring only the set at the left with the
  keys on the canvas were all tried first.
- **The hotkey bar is one line of wells.** The _Hotkeys_ label sits
  beside the set list rather than over it, with no etched rule, and the
  keys follow on the same line: each its name and then its character in
  a 26px sunken well, two columns wide whatever it holds, the twelve
  evenly spaced and packed in the middle rather than stretched in banks
  of four. Moebius and PabloDraw both put the name before the character
  in cells of one width, ungrouped; Moebius also makes every cell two
  columns. The bar went from 43px to 31. A key is a bevel-less button,
  as the Characters panel's selected character is, and pressed its well
  sinks as that one does. A ring on the key holding the current
  character, as the Characters panel marks it, was tried and dropped, as
  were the stipple either side of a narrow character (it read as an
  unbound key, which is stippled) and a single strip with the names
  underneath (barely shorter than before). The gap between keys closes
  from 8px to 2 by the window's width (`.hotkey-keys`), so the row still
  fits at 744. Explored in
  https://claude.ai/artifact/TguGt191Ju9PaatzKx8yTR.

- **The preview window goes anywhere, any shape, and zooms.** Dragged by
  its title it is let go anywhere, and keeps its distance from the canvas
  corner nearest its middle (`settlePreview`, `placePreview`), so it stays
  put when the sidebar or the window changes size: the rule the corners
  had, without holding the distance to the margin. Old settings read as a
  window flush in its corner. Every edge and corner resizes it, to any
  shape, Shift keeping the plate's (`resizePreview`), with only the
  pointer's arrows to show it: the edges no longer light with the drag
  mark. A null
  `previewHeight` is the plate's shape, which is what a window saved
  before this has. The picture zooms and pans as the canvas and the Font
  Browser's do, held by the canvas's own `clampViewport`, fitted until it
  is zoomed or moved, with the canvas's
  backdrop round it. Fit to Window, the four-corners button on the title
  bar, its menu item or a double-click, fits it again, and is greyed
  while fitted, as the Font Browser's is. Its mark is the only title bar
  mark in whole pixels; see "Fit to Window" in
  [style/icons.md](style/icons.md). The zoom is not saved and fits
  again for another document or a resized canvas. A zoom or a pan only
  scales the full-size picture already drawn (`reuseSource`), which is
  drawn again a doubling of the zoom at a time (`sourceZoom`). The menu
  lost its four corners and Hide, which the close button already does.
  Its title bar runs the full width, and the picture sits in six pixels
  of frame under it, twice a dialog's: with three round both,
  it was a thin light bar between the canvas behind and a white plate,
  and the left edge all but disappeared. A margin of backdrop round the
  fitted picture was tried first.
  Free placement, snapping to edges and measuring from the top left were
  weighed in _Free Preview Window_
  (https://claude.ai/artifact/BnNQxigcmoopAXhcZY6P6F). Aseprite's and
  Procreate's floating previews were the model, from memory and not
  checked.

- **A line round the canvas.** The soft shadow alone marked the edge,
  and failed two ways: on the dark backdrop a paper near its grey, such
  as Sweetie 16's or Island Joy 16's, had no edge at all, since a black
  shadow on #2e2e2e adds almost nothing; and it darkened the backdrop
  beside the edge cells, so black ones ran into it and a border drawn
  round the art looked heavier along the bottom, where the shadow falls.
  A line about a CSS pixel wide (`dotPitch`) now runs round the canvas,
  touching it, as Aseprite's does (`Editor::drawBackground`, a black
  line and a second row under the bottom), in a grey set off from the
  backdrop rather than black, which a black canvas would swallow
  (`canvasEdgeColor`). The shadow stays outside it. A one-pixel gap
  between the line and the plate was weighed and set aside, as were
  printer's crop marks at the corners, no mark at all, and stepping the
  backdrop away from a paper close to it. Weighed in _Canvas Edge_
  (https://claude.ai/artifact/Rk7ZsvDsLkbpdCqMjCuxRY).

- **Out of alpha: older .plate files keep opening.** Every format
  version from now on reads every earlier one. The guard is a frozen file
  per version in `src/core/fixtures/` -- `v10.plate`, written by the
  v0.1.0 tag's own serializer, and `v11.plate` from main -- the same
  small picture using every field, opened by `format.test.ts`. The newest
  must also be written back byte for byte, so a change to the file's shape
  without a version bump fails, and a bump without a new fixture fails
  too. Only documents are promised: settings, presets and recovery copies
  can still change shape freely.

- **Convert Default Colors…** Bake In Default Colors, renamed and given
  a dialog (`ConvertDefaultsDialog`). A row a channel: the default, the
  Replace legend's arrow (now `LEGEND_ARROW_ICON`), a picker of the
  sixteen and the Swatches, and the cells it reaches
  (`countDefaultColors`). Each row starts on the slot holding the
  default exactly (`defaultTargets`), and otherwise on the default
  itself, which joins the Swatches on Convert, rather than the nearest
  slot by eye as before: an imported scheme's default no longer shifts.
  The dialog is what earns the ellipsis: a dialog that only confirmed an
  undoable command would go against the Mac's guidance and against
  Remove Colors and Remove Attributes, which act at once. It always
  opens, with Convert greyed and a line saying why when nothing uses
  Default, so the command never seems to do nothing. The picker is
  placed `position: fixed` under its row, since the dialog's body clips.
  Proposal at https://claude.ai/artifact/39ggvrbcpF6kbuNNUPw4fE.
- **Bake In Default Colors.** Convert Default Colors to Palette, renamed
  (the store's `bakeDefaultColors`, and the menu's command). _Bake_ is
  the graphics word for turning a value that is looked up into one that
  is stored, which is what the command does to a cell's Default; the old
  name read awkwardly, and _Replace Default Colors_ did not say with
  what.
- **Guide divisions, View ▸ Show, and the switches without buttons.**
  The guides divide the art into halves, thirds, quarters or fifths
  (`guideDivisions`, an app setting, thirds by default), chosen from a
  right-click on the Guides button, marked with a corner triangle as
  Photoshop marks a tool with more behind it, or from View ▸ Composition
  Guides. A count rather than a spacing: lines every so many cells (8 × 4
  and the like, as Moebius has) were judged not worth having, and odd
  places are what ruler marks are for. Folding the guides into the grid
  was proposed and dropped: the cell grid is solid and on every edge,
  the guides a few dashed lines that may fall inside a cell, they work
  differently, and apart each keeps its key. The overlays went one level
  down, into View ▸ Show, as Photoshop's and Aseprite's are, so View
  stays one length however many there are. The ruler marks and splines
  took Shift on the guides' and the grid's keys (`Cmd+Shift+;`,
  `Cmd+Shift+'`); `Cmd+R` reloads a browser tab, and `Cmd+Shift+/` is the
  Mac's Help search. They, and the layer mask's wash, have no button:
  `VIEW_TOGGLES` in ToolBar.tsx defines all seven with their icons and
  `WITH_BUTTONS` picks the four shown, so giving one a button is a
  one-line change. Show Layer Mask moved to the Layer menu, beside Show
  Layer and Show Background, since it is about the active layer. Clear
  Ruler Marks is on the rulers' right-click menu only, with Show or Hide
  Ruler Marks. Mask the Frame left the Document menu for the Frame panel
  alone. The windows in View say Show or Hide, as a Mac app's Show
  Sidebar does, since a bare _Sidebar_ with a tick read as a heading.
  Proposals at https://claude.ai/artifact/9eZ3tSucBJ1ZiyWUy1SFUk and
  https://claude.ai/artifact/PHMzJ9wHfuM626HitgMwbQ.
- **Ruler marks and spans.** Each ruler takes marks (one cell edge, a
  line across the canvas) and spans (a run of whole cells between two
  edges, with its width in cells written in its band). A click adds a
  mark, a drag along the ruler sweeps a span (Alt from its centre, as the
  shapes grow), and a drag out onto the canvas pulls a mark out, as
  Photoshop's guides are. Marks are taken hold of on the ruler only:
  every tool writes the cell under the pointer, and the cell beside a
  mark is where a stroke drawn against it is aimed. Drag one off the
  ruler's outer side to delete it, as a word processor's tab stop is, or
  right-click it. A span is numbered by its cells (_8-19_), as the status
  bar counts them, rather than by its edges (_8-20_, which reads as
  thirteen). Its middle is shown on the ruler, a cell for an odd width
  and an edge for an even one, since text of the other parity cannot be
  centred exactly. Ranges came from the tools that measure in whole units
  (a word processor's margins, a DAW's loop region, Figma's selection
  extent on its rulers) rather than from image editors, whose rulers hold
  only lines. Kept in the .plate (`rulerMarks`, format version 11) like
  the splines, and never exported; showing them is a session setting
  like the splines', so they cannot seem lost. A crop carries them with
  the art; unlike a spline, one carried off the canvas goes, and a span
  cut through is shortened. Clear Canvas leaves them, as it leaves the
  frame. Turned down: a per-ruler clear (it read as the same command as
  Clear Ruler Marks), named spans, spans across both rulers (that is a
  selection), grabbing marks on the canvas, locking, and snapping tools
  to marks (everything already snaps to cells). Code is `rulerMarks.ts`,
  not `marks.ts`, which holds the _· edited_ suffixes. Weighed in
  https://claude.ai/artifact/9eZ3tSucBJ1ZiyWUy1SFUk, which also has the
  grid and guides rethink left for later.
- **Shift snaps splines to 15-degree steps.** Placing a point with Shift
  held puts it on the nearest multiple of 15 degrees from the point
  before, measured on screen (a cell is about twice as tall as wide), at
  whatever distance the pointer has gone; the trailing dashed stretch
  shows the snap before the press. Dragging a point or a whole guide with
  Shift moves it at a 15-degree step from where it started, replacing the
  old hold to a row or column (which are two of those steps), as
  Illustrator and Figma constrain a moved point. The Line tool's stairs
  were considered and turned down: a guide is for tracing a picture or
  sketching proportions, not for marking where glyphs go. The accel-key
  snap to cell centres went at the same time, for the same reason. A
  point just placed carries an `anchor` on its drag, the point before it.
  Weighed in https://claude.ai/artifact/1PGyRbTULJLodk9PdcTz8C.
- **Frame is a panel of its own again, last in the sidebar.** The
  Document panel had grown long with Canvas, Font and Frame, and the
  frame is turned to far less often than the size and font, so it
  splits off to fold or float on its own, below Document (`FramePanel`,
  `PANEL_IDS` gains `frame`). With the panel's title saying Frame, its
  group box goes: _Use frame_ heads the panel, and the settings under it
  are still the borderless `frame-settings` fieldset that greys them out.
  This undoes the earlier merge back into one Document panel, which
  counted a slot more in the sidebar as the cost.
- **Styling a selection reaches the gaps, and picking a color recolors
  it.** Underline on pasted text underlined the letters and left the
  gaps bare, because a gap is an empty cell and an attribute belongs to a
  character. Now underline, strikethrough and reverse turn each empty
  cell between two selected characters on a row into a space carrying
  the attribute, in the ink of the character before it; before the first
  and after the last, and across a cell the selection leaves out, they
  leave the layer alone. Bold, italic and blink still skip empty cells,
  since they draw nothing on a space. Picking a color (a click on the
  grid or a swatch, or OK in the Color dialog) recolors the selection as
  the attribute switches restyle it, through `pickColor` and
  `recolorSelection`: the foreground only where there is a character,
  the background everywhere. Swap, Reset and the dropper only load the
  brush. Undo names _Recolor foreground_ and _Recolor background_ were
  picked from three. A Fill command applying the brush through Affects
  was considered and left for later. Worked out in _Styling a Selection_
  (https://claude.ai/artifact/NzcHiHqJCZLUmfxryo3J4a).

- **A plain space is a gap on every layer.** A typed space was
  invisible and opaque at once: Crop to Content, ANSI import and paste's
  Transparent mode all took it for nothing, but compositing let it hide
  the glyph on the layer below, so typed text knocked a hole in the
  picture between its words where pasted text did not. Now a space
  covers what is under it only when it draws something (underline,
  strikethrough, reverse, or a background of its own), the way a pixel
  editor never lets something unseen hide what is under it. The rule is
  `coversGlyph` and `isBlankGlyph` in `grid.ts`, and compositing, Merge
  Down, Crop to Content, paste and ANSI import all go through it. A
  space with a background still covers, so a label keeps a clean ground.
  The cost is that typing spaces no longer knocks out the layer below.
  Done first, so that styling a selection can fill the gaps between
  words with spaces and have them do no harm once the style is off.
  Chosen from three options: show blanks, this, or letting underline,
  strikethrough and reverse sit on empty cells (no editor does that, and
  whose foreground colors the line is unclear).

- **The hotkey bar is labelled, and Edit… is gone.** Worked out in
  _Hotkey Bar, Fourth Pass_
  (https://claude.ai/artifact/LmJ78RWNit8HPTuDd42qK7). The list sits under
  a _Hotkeys_ label in the title bars' type, flush with the list's bevel,
  the pair centred in the bar and 120px wide whatever the sets are called,
  so a long saved set's name no longer moves the keys. The label ends in
  an etched rule, not a title bar's ridges: the ridges are a grip, and
  the bar cannot be dragged. The upright rule before the keys went, since
  with the label's rule it made two sides of a group box; a 16px gap,
  twice the banks', sets the keys off instead. The Hotkey Editor opens
  from the Document menu and a key's right-click menu. The caption above
  the list that read as unbalanced in an earlier pass was a word alone;
  the rule gives it a line's length.

- **The sidebar's switch is a strip across its top.** The tab on the
  seam stood across three regions and belonged to none: 14 pixels out
  over the frame's margin, the well's bevel, the ruler's end and the
  backdrop, 44 tall, with a foot that lined up with nothing, and,
  collapsed, a second raised button beside the first slot. It is now a
  flat strip a control's height across the top of the sidebar's
  column, over the panels and the scrollbar, and the whole strip is the
  button, chevron at the seam end; collapsed, it heads the slots. It is
  out of the box that scrolls, in a new `.sidebar-column` that also
  carries the seam, so the scrollbar starts under it, two pixels down,
  level with the first panel (flush, it ran against the strip's line),
  and two pixels in from the window's right edge. No grip, since it
  cannot be dragged, and no caption, since the tooltip names the move.
  A panel floated beside the sidebar no longer steps round the tab.
  Weighed in _Sidebar Tab Fit_
  (https://claude.ai/artifact/672hDNgKwDkYhKEeGNXymL) against the tab
  cut down to a cap at the ruler's end, a thin grip bar the seam's
  length that clicks or drags, a one-touch splitter (Swing), a thin
  strip with a » (Photoshop), a header with a chevron at the seam end
  (Outlook, the look this takes) and a pin in each title bar (Visual
  Studio). The era's apps keep the switch in a bar or on a splitter;
  only web apps hang it over the content. The chrome guide's rule that
  a column has no bar of its own gains the exception.

- **The Swatches' hint is a sentence.** The line under the Swatches
  says _Double-click to edit a swatch_, in the Theme Editor's form, in
  place of _Double-click: edit_. The copy guide asks for no colon
  before an explanation, and the noun says the palette above is not
  what it edits.

- **A click edits a color in the Theme Editor.** Its wells opened the
  Color dialog on a double-click, a gesture carried over from the Colors
  panel, where a single click picks the brush color. In the Theme Editor
  a single click did nothing once the clicked ring went, so it now opens
  the dialog, as a macOS color well, iTerm2's and Windows Terminal's
  color settings and the Colors panel's own chips do; Space opens it as
  well as Enter. A well sinks while held, the bevel's inner lines inside
  its thin edge, since a press that opens a dialog and shows nothing
  reads as one that missed. Keeping the well sunk while its dialog is
  open was weighed and left out, the dialog opening centred over the
  wells. The hint is _Click a color to change it_, in the user guide's
  word for it. Designed in an artifact
  (_Theme Editor Wells_, https://claude.ai/artifact/1TGRyEN3yChBrHVoivfwFC).

- **The footer's messages all behave alike.** A paste waiting to be
  placed and the crop frame kept their instructions standing in the
  footer under any message, so a press that let a message go showed the
  instructions through until the next one came. Now both are said once,
  as a message, the paste's as it lands and the crop's as the tool is
  taken up, and go at the next click or key press like any other. A
  press on a button lets the message go at the click rather than on the
  way down, since a button acts on the click: let go on the way down,
  the footer stood empty while the button was held, then the button's
  own message came in after the gap. A press anywhere else still lets
  it go on the way down, since the canvas acts there.

- **The Theme Editor's wells are not marked when clicked.** A click
  ringed the well in black and white as the chosen one, but nothing
  acted on the choice: a double-click or Enter edits a well, and the
  ring only said which had last been touched. It went, with the rule
  that drew it. The keyboard's focus ring stays. The hint under the
  wells says _Double-click to edit a color_.

- **A floated panel goes to the top right, and cascades.** The float
  button and a collapsed slot put a panel beside the sidebar, level
  with where it had been, so one from low in the column landed low on
  the screen, and its right edge ran under the sidebar's tab. It now
  goes to the top of the sidebar's column, against its left edge and
  clear of the tab. Where a floating window's title bar is already in
  that spot -- a panel, Character Lookup or the preview -- the new one
  steps down to just below it, as the era's cascade did, so the first
  can still be taken hold of. Down only: a step across too would walk
  it away from the sidebar.

- **A picked character is typed in the Text tool.** A click on a
  character in the picker, in Character Lookup, or on the selected
  character under the grid loads the brush and, from a tool that would
  not draw with it, reaches for the Brush. From the Text tool that took
  someone mid-sentence out of typing; a character map inserts at the
  caret, so in Text the click now types it at the cursor and the tool
  stays. A double-click there adds nothing more, the two clicks having
  typed it; elsewhere it still places it at the cursor. A character
  dragged onto the canvas is put down once and loads the brush, as
  before. The selected character's click now does what a click in the
  grid does as well as showing it in its category, so it is one gesture
  wherever the character is.

- **The magnifier no longer says what a click does.** Hovering the
  selected character in the Characters panel showed the magnified card
  with a last line, _Click the character to jump to its category_, under
  an etched rule. It went: the card is about the character, and the
  click still shows it in its category.

- **Monokai is no longer a built-in theme.** It was an editor theme with
  no sixteen of its own, and its bright row repeated the normal one, so
  half its palette was wasted. A plate that names it keeps its colours
  and shows the theme as not saved; save it as a theme of your own to
  get it back in the list.

- **Colours and the selected character tried as buttons, and left as
  they were.** A thin raised bevel on hover was tried on the Colors
  panel's palette, Default and Swatches and on the selected character
  in the Characters panel, then a thin sunken one on the colours while
  held. Both were dropped: the colours read best flat, a tile reading
  as a colour rather than a control, and the glyph keeps the look of
  its well, sinking further only while pressed.

- **A floating panel leaves no slot behind in the expanded sidebar.**
  It left a sunken bar with its name and the dock mark, a third way to
  dock it beside its own button and a drop, and a heading that looked
  pressed. The column now closes up. Folding was taken out with it and
  put back: it is the one way to shorten a docked panel without moving
  it. The collapsed sidebar keeps a slot for every panel, sunken while
  it floats, so no name moves under the pointer after a click.

- **The sidebar's switch is a tab on its seam.** It ended the options
  bar, a latch a slot wide in the window's top-right corner, which was
  the same place at both widths but on a bar over the sidebar rather
  than on the thing it moves, and the sidebar read as something that
  happened under it. It is now a handle at the top of the sidebar's
  own left edge, level with the first slot (it was tried under the
  ruler, clear of the well's top, and the top of the seam was better),
  14 pixels out over the backdrop and 44 tall, raised on
  three sides and open to the sidebar, wearing the fold chevron turned
  to the seam's axis: right while the sidebar is expanded, since
  collapsing it takes the seam to the window's edge, and left while it
  is collapsed. A handle says which way it pulls, so it is a push button
  named for the move, _Collapse the sidebar_ (`Ctrl`/`Cmd+.`) and
  _Expand the sidebar_, the one show-or-hide that is not a latch; the
  chrome guide's rule says so. It goes where the seam goes, 262 pixels
  between widths, so a second press means moving the pointer, which the
  old corner never asked; and it covers 14 pixels of backdrop, or of
  art scrolled under it. The options bar ends at its last option, and
  the pixel drawing of the sidebar is gone with the latch. It is laid in
  the sidebar's grid cell after the sidebar and pulled left by its own
  width, since the sidebar's box scrolls and clips at its edge. Its two
  free corners are cut by a two-pixel step, the tab control's own
  corner, done with a stepped clip so no half pixel blurs: square, the
  tab stopped against the sidebar rather than turning into it. Weighed
  in _Switch on the Sidebar_
  (https://claude.ai/artifact/S2kanAWgfzuXokU1zSAmSV) against a latch
  heading the sidebar's scrollbar gutter, which keeps every rule and
  the fixed place at the price of a 22-pixel scrollbar; a band of the
  sidebar's own, which the first version had; and the foot of the
  sidebar, where the tool column keeps its latches. The survey behind
  it: Apple's apps keep the toggle in the window's toolbar, Photoshop,
  Office and the IDEs put it at the pane's head, Blender and the web
  hang a tab on the edge, and the paint programs mostly have none.

- **The Colors panel's swatches are tiles in a well.** Each colour had
  a thin sunken bevel of its own and a pixel of chrome either side, so
  five lines of grey and white stood between two colours, the white
  edge ran into pale ones, and a swatch stretched to 30 by 18 read as a
  button rather than a colour. MS Paint drew its colour box that way;
  Paintbrush, Deluxe Paint, Aseprite and the ANSI editors kept the
  colours together in one frame. The bevel now goes round the group
  (`.swatch-well`), with a seam of the darkest chrome grey between
  tiles: the sixteen in one well, still two rows of eight with the
  bright under the normal, and Default and Transparent in a second,
  since they are not slots. The palette's tiles are square and as large
  as nine fit across the panel's body, measured with a container query,
  since a docked panel is as wide as the sidebar rather than
  `--panel-width`. The Swatches keep eight to a row at their old 18px,
  stretched to the panel's width so their well ends level with
  Default's. Empty wells fill out the row the plus is in, outlined by
  the seam. Leaving them bare was tried, since outlined they can pass
  for grey swatches, and taken back. The seam is drawn by each tile, as
  a shadow filling the gap, rather than by the well's background
  showing through. The plus is a flat cell with the tiles' seam, and
  hot-tracks as the status bar's cells do: a thin raised bevel under the
  pointer, a thin sunken one while held. As a raised button it was the
  one thing standing up in a flat well; with the seam outside its bevel
  the dark line doubled along its foot, and without one its foot stopped
  a pixel short of the empty well beside it. Kept raised but a pixel
  larger, flat with no hover, moved to a button on the heading as
  Photoshop and Aseprite place it, and every empty well adding were
  weighed in an artifact (_The Swatches Plus_,
  https://claude.ai/artifact/JSieKHfaJAGTDvbPzPMjAC). A chrome seam, black, no seam, and square Swatches that wrap were tried
  and set aside, as were a single strip of
  sixteen and stretched palette tiles, in an artifact (_Palette Tiles_,
  https://claude.ai/artifact/T6CM4eFuHiDEv7daDpmo94). `.swatch` keeps
  its own bevel elsewhere: the Theme Editor and the options bar.

- **The crop area is drawn as the canvas it will become.** Crop had been
  tuned against the #808080 backdrop and the black outline, and looked
  wrong once both went: the shadow ringed the old canvas, cut-away part
  included, and fell into the room the crop added, which showed as
  backdrop; and the 45% black wash, which on white paper had come out
  nearly the old backdrop's gray, made a dark slab of a light canvas and
  showed nothing on the blank cells of a black one. While a crop is
  framed the crop area now casts the shadow (`RenderScene.sheet`), the
  room it adds is paper or checker, which is exactly what a cell with no
  source becomes, and the wash is the backdrop's own colour at 75%
  (`CHROME.cropShade`), Photoshop's crop shield, so what goes fades into
  the surround on either backdrop. Going back to an outline was weighed
  and set aside: it mended the shadow's two faults and not the wash, and
  a black line is lost on a black canvas. Weighed in _Crop and the
  Canvas Shadow_ (https://claude.ai/artifact/VeHJuPmPtLyQayyW761pnC).
- **The Crop tool's _Fit to content_.** A button on the crop bar, before
  Reset and Apply, that fits the crop area to what Crop to Content would
  crop to (`framedCanvas(contentBounds)`, the frame laid round the art)
  and crops nothing, as GIMP's Auto Shrink does. Crop to Content stays in
  the Document menu: it acts on the document without the tool in hand,
  which is why it was kept off the bar, but fitting the area is part of
  the tool's own gesture, and replaces cropping to the content and then
  letting the edges back out with an undo step between. Named _Fit_,
  the app's word for moving a frame to a target (Fit to Window, Zoom to
  fit), over _Shrink_, which is wrong when the area grows (the frame
  reaching past the canvas, or an area already pulled in), and _Trim_,
  Photoshop's name for cropping at once. Always enabled, as Crop to
  Content is, saying so on the status bar when there is nothing to fit.

- **ANSI exports are `.utf8ans`, and `.ans` no longer opens.** An `.ans`
  is the scene's file: CP437 bytes for ANSI.SYS, usually with iCE colours
  and SAUCE, which ansilove and 16colo.rs read byte by byte. The app
  writes UTF-8 with `38;5` and `38;2` colours, which those viewers
  garble, and reads every file as UTF-8, so a scene `.ans` with box or
  shade bytes opened wrong. Both exports now suggest `.utf8ans`, the
  name Moebius's UTF-8 export uses and ENiGMA½ (which sends a
  `.utf8ans` to UTF-8 terminals over an `.ans` of the same name),
  text0wnz and Phosphor read. Open, a drop, Finder and the `plates`
  command take `.utf8ans` in its place, and the file association moved
  with it, so the app does not appear to read `.ans` files it cannot.
  `.utf8.ans` was passed over: everything goes by the last extension
  and would take it for CP437. File ▸ Open's _All Files_ still reads an
  `.ans` as UTF-8 text when asked to. `.asc`, `.nfo` and `.diz`, which
  the scene also writes in CP437, still open.

- **The status bar's canvas view is captioned _View_, and its clickable
  cells hot-track.** The canvas size, the zoom and the view answered a
  click but were drawn as the readouts beside them, so only a tooltip
  or a press gave them away. Under a pointer that hovers, their sunken
  border now turns thin raised, as the web menu titles do; at rest the
  bar is unchanged, and the view keeps its sunken latch in Grayscale
  and Plain Text. The view's name alone, _Standard_ above all, did not
  say what it chose, so it has a _View_ caption, in the options bar's
  quieter grey with a drawn colon; the size and the zoom say what they
  are and stay bare. Picked in _Status Bar Controls_
  (https://claude.ai/artifact/V2ivGiFyxaQzCumrhSPDLm), which also tried
  a dropdown arrow on the view, raised buttons at rest (taken out of the
  bar once before, for the Grayscale switch), and the lighter face
  grey, with _Canvas view_ and _Display_ for the caption.

- **The status bar's character sits in a plain well.** The character
  was drawn in the brush's colours on a field exactly as wide as its
  columns, with its own bevel, inside a cell kept two columns wide. A
  wide character filled the cell, but a narrow one left a strip of the
  bar's grey either side, framed twice over. The cell is now the well:
  white, pinned to two columns, with the character's columns centred in
  it and no inner bevel. And the character is black on white, as the
  magnifier is, since the chips beside it already show the colours, and
  a dark character on a dark background, or an emoji on a bright one,
  all but disappeared; reverse swaps the black and the white. The
  well no longer says whether a narrow character covers one column, so
  a one-column █ shows as a bar in the middle. Weighed in _The Character
  Well_ (https://claude.ai/artifact/HxNEuY3LEN7LNwtccE9DHJ) against a
  cell as wide as the character (which shifted the bar), a dotted
  outline around the character's cell, a left-seated character with the
  spare column hatched, and column ticks. The hotkeys keep their field
  the width of the character, since their grey is the key's own face.
  Grouping the brush's parts into one captioned cell was mocked up in
  _Brush in the Footer_ (https://claude.ai/artifact/1cbw8fnxpmF3rfSYbqZVHN)
  and not taken up yet.

- **macOS builds per architecture.** The universal app carried Electron's
  framework for both chips, 474 MB of a 498 MB app, and a 228 MB `.dmg`.
  One build each for `arm64` and `x64`, as Slack, Discord and Obsidian
  ship, halves both, with Chromium's locales cut to English as the app
  is. The names use electron-builder's own arch names, `mac-arm64` and
  `mac-x64`, and `install.sh` picks one by the chip, read from
  `hw.optional.arm64` so a shell under Rosetta still gets arm64. The 0.1.0
  release's universal files were replaced the day it shipped. An LZMA
  `.dmg` (a further quarter off) and Tauri (10–15 MB, at the cost of the
  Electron host and Chromium) were weighed and left.

- **`install.sh` for macOS.** The 0.1.0 `.dmg`, ad-hoc signed and not
  notarized, is quarantined when a browser downloads it, and Gatekeeper
  refuses it with "Apple could not verify…", which only System Settings ▸
  Privacy & Security ▸ Open Anyway gets past. curl sets no quarantine
  flag, so a one-liner that fetches the release zip opens like any app,
  the usual answer for unsigned Mac tools until there is a Developer ID.
  The zip rather than the `.dmg`, since `ditto` unpacks it in one step
  and keeps the signature; Homebrew was passed over, as it is dropping
  unsigned casks and `--no-quarantine`. The release's file names carry
  `mac-universal`, the platform beside the arch, since a release page may
  one day carry Windows and Linux builds too.

- **Convert Default Colors to Palette, Remove Colors and Remove
  Attributes.** Three whole-document commands, grouped with Clear Canvas
  in the Document menu after the crops, least to most destructive. They
  replace the parked "No color, then convert" mode, in which a new
  document had no color until the first palette color asked to convert
  it: a mode is Photoshop's Image ▸ Mode, a limit on what a document can
  hold, and Default is a value a cell holds, so these are one-shot
  commands like Desaturate and Aseprite's Replace Color, one undo step
  each. They are lossy in both directions, and Undo is the way back.
  Convert takes each default to the nearest slot in OKLab, ties to 7 and
  0, and leaves Transparent alone, so the paper stays the terminal's own
  background; ANSI import stays faithful, reading a reset as Default,
  where the mode would have read it as 7 on 0. Remove Colors sets
  backgrounds to Transparent rather than Default, the pair Reset gives.
  Every layer is changed, hidden and locked ones too, as Clear Canvas
  does: a lock guards against painting, and a conversion that skipped one
  would leave Default behind. Always enabled, as the crops are, with the
  count on the status bar, since a converted canvas often looks the same.
  _Default colors_ rather than _Default_ in the name, as the terminal term
  in Title Case reads as a description; _No color_ and _Plain_ were
  weighed for the swatch and set aside, Default being the ANSI word. The
  Default look-alike quirk in Fill and Replace stays. Weighed in _Convert
  and Remove Colors_ (https://claude.ai/artifact/AyjBajcLEaKCKZmUpwKwxF).
- **Neutral grays, and a backdrop that suits the canvas.** The chrome
  took Windows 2000 Classic's two moves on Windows 95's design, lighter
  faces and a #404040 darkest line in place of black, in neutral grays
  (#d4d4d4, #e6e6e6, #8a8a8a) rather than its warm #d4d0c8, since a
  tinted surround shifts how the palette looks. The backdrop had been
  #808080, Windows' own `AppWorkspace` gray: brighter than most text
  art, whose ground is nearly always black, and the one gray the
  inverse marks cannot be seen on. It is now dark (#2e2e2e) behind a
  dark default background and light (#b8b8b8) behind a light one, two
  fixed grays rather than one worked out from the paper, which would
  come back to the middle gray for a middle paper. _Backdrop_ on the
  General tab of Settings keeps it _Dark_ or _Light_ instead, after
  Photoshop's and GIMP's pasteboard settings; the name is _Backdrop_
  rather than the guide's earlier _pasteboard_. The canvas casts a soft
  shadow on it in place of its black outline, which vanished against a
  black canvas on the dark backdrop. Weighed in _Chrome Grays_
  (https://claude.ai/artifact/48RpHBSLZ5XUqNpVGAYYm5).
- **A new browser tab starts empty.** A tab with no copy of its own
  took up the newest copy no tab held, and every closed tab leaves one,
  so each new tab opened on whatever the last one closed had been
  drawing: a snapshot following you about, where Excalidraw and tldraw
  at least keep their one canvas in step across tabs. A tab is now a
  window of the desktop app. Its own copy comes back after a reload, a
  crash or Reopen Closed Tab, and a new or duplicated tab is a new
  document. A copy no tab holds (by `navigator.locks.query`) is deleted
  on load once it is a week old, long enough for the browser to restore
  tabs it loads only as they are chosen. With nothing else to bring a
  closed tab's work back, the leave warning is back whenever there are
  unsaved changes, so a reload asks too: `beforeunload` cannot tell one
  from a close. The reload message is _Restored unsaved changes to
  harbor_, and a copy that was saved comes back without one. The tab's
  session is unchanged, as it was only ever put back in the tab's own
  reload. Weighed in _A New Tab Starts Empty_
  (https://claude.ai/artifact/GebyBp98K4EAM4qede9gH2).
- **Box and Ellipse start filled.** _Fill_ is the default shape style
  and comes first on the bar, before _Outline_, so the size field is
  greyed until an outline is chosen.
- **Replace, a mode for the painting tools.** _Mode_ on the brush,
  line, box and ellipse is _Paint_ or _Replace_. Replacing changes
  each color under the stroke that is the background color to the
  foreground color, in the parts _Affects_ looks at, and leaves the
  character and attributes alone. It is Moebius's Replace Colour brush
  mode, which runs under its line and shape tools the same way, and
  Photoshop's Color Replacement tool with Background Swatch sampling:
  the swatch pair, rather than a color sampled where the stroke begins,
  since a cell holds two colors and a press could not say which one was
  meant. Scoped in an artifact (_Replace Mode_), with a live copy of the
  bar to judge widths at the minimum window.

  - **A mode, not a tool.** The four tools compose every cell through
    `brushCell`, so the mode is one branch there, and nibs, straight
    strokes, the hover ghost, the preview window and undo all came for
    free. Fill is left out: every cell it reaches is the same, so a
    replace inside it is a plain fill or nothing. Its relative, replacing
    a color across a layer, belongs to Select Similar.
  - **A dropdown.** It holds any number of modes at one width, for when
    Moebius's other modes come. Checkboxes, an icon switch, icon
    segments, the tool column and word segments were all mocked up;
    scrolling the bar instead of fitting it was tried and dropped.
  - **The bar trims itself.** While replacing, _Char_ and _Attr_ leave
    _Affects_, and a legend takes their place: the background color, an
    arrow, the foreground color, with the tooltip _Replace Blue with
    Bright Yellow (X to swap)_. The Colors panel is untouched. Every
    painting tool fits at 780 in both modes.
  - **Shape lost its caption.** _Outline_ and _Fill_ say what they choose
    under a tool that is a shape. The copy guide now says when a setting
    gets a caption, rather than only what one looks like.
  - The mode is _Replace_ rather than _Replace color_, which widened the
    dropdown by about 35 pixels; the legend beside it says what is
    replaced. The undo label keeps the longer _Replace color_, in the
    sentence case the other labels use, since the Edit menu has room:
    _Undo Replace color_.

- **The nib's size field is two digits wide.** It shared the stepper's
  width with the crop size and the reference's percentages, which need
  three or four digits, and a size of at most 16 stood in a well of
  white. It is 22 pixels now, as wide as "16" and its padding, which
  gives the painting tools' bars 14 pixels back. Noticed while measuring
  the bar for the replace mode.

- **A browser tab comes back from a reload as it was.** Since the browser
  began keeping the open document, a reload brought the same drawing
  back with everything round it started over: the Text tool, the default
  brush, the view fitted, the reference image shown again. The survey of
  what resets is at https://claude.ai/artifact/CwpZffHXHkFEyLy8J6voc3.
  The session preferences were left unkept because each surprised a
  later launch, and a reload is not one, so there is now a third
  lifetime, the tab: the ten `SESSION_PREFS`, the tool and its settings,
  the view, the cursor, the sidebar, the folded panels, the character
  picker's category and size, and Fancy Text's draft are written to
  sessionStorage (`src/state/tabSession.ts`) a moment after they change
  and as the page is left, and put back only when the page reopens the
  tab's own copy. A new tab, a duplicated one and a tab that took up a
  copy another left start over. Which panels are folded and the picker's
  category moved from their components into the store for it. The canvas
  fits a plate that is opened, so a restored view travels with a `hold`
  view request, which marks the plate as fitted already. Undo history,
  the selection, the app's clipboard and open windows are still not
  kept. Desktop is unchanged: it has no reload.
- **A block being moved is no longer lost from the kept copy.** A lifted
  block is held outside the plate until it lands, and the copy was
  written from the plate alone, so a reload (or, on the desktop, a crash)
  while the ants were still crawling brought back the hole without the
  cells. The copy is now written from `settledPlate`, the plate with the
  block set down where it is, and carrying the block counts as a change
  worth a copy. The editor's own plate and the block are untouched.
- **A new document starts with the frame off.** The built-in default for
  _Use frame_ is now off, in New Documents and so in every new plate;
  the border, margin and lettering keep their settings for when it is
  turned on. A default already saved in Settings is not changed: Restore
  defaults there takes the new one. A `.plate` file that does not say
  whether it has a frame is from when every plate did, and still opens
  with one.

- **The app icon is the fish alone, on ANSI blue.** The white plate and
  its ruled border are gone: they read as a placeholder in the Dock and
  as clutter at small sizes, and the icon leaned too hard on looking like
  a plate in the app. Fifteen app sketches and six document sketches were
  compared at every size, and in a Dock among other art programs' icons
  (https://claude.ai/artifact/W6X3SCRs4ZQ3DUgj5tz7Wj). The fish with a
  block cursor after it came second: it shrank the fish and sat too close
  to a terminal's icon. The `.plate` icon is a page carrying the app
  icon's tile, as macOS draws one for an app that supplies none; it is
  still drawn here, since Windows needs the `.ico` anyway and the drawn
  one carries _PLATE_ and looks the same on both. The bare fish on the
  page was too abstract without the blue, and a square outline brought
  the clutter back.

- **The fish menu links home to ascii.mozz.us.** In the browser, under a
  separator at the foot of the fish menu, _ascii.mozz.us_ opens the site
  in a new tab, so the plate stays open. It is set in the site's title
  type, Permanent Marker in red with a yellow shadow, at the menu's own
  row height, and lit in the site's DOS blue rather than the menu's navy;
  it keeps those colours in every theme, as a sign for somewhere else.
  Five treatments were mocked up (the AA mark in the gutter, this one, a
  Start-menu banner, a balloon cat, and the birds flying through the row);
  a blue row at rest and the `https://` were tried and dropped. The face
  is cut down to the address's letters, about 3 KB, in `src/ui/fonts`
  with its Apache 2.0 license. The item is an `href` on a `MenuNode`,
  drawn as an anchor, and only the browser's own fish menu has one.

- **The Font Browser lists a font's characters under its name.** _All_
  at the head of the Characters tab's categories is now the font's name,
  as the Characters panel lists the plate's font, with _(not installed)_
  after a document's font this machine lacks. The browser's generic
  _Monospace (system)_ has no name and no file to read, so it has no such
  entry, and the tab opens on the first category instead.

- **The Theme and Hotkey Editors are Editors again.** Renamed back from
  _Theme Browser_ and _Hotkey Browser_, and the buttons beside the theme
  and hotkey lists that open them read _Edit…_ again rather than
  _Browse…_. The Hotkey Editor's _Apply_ is _Use_ again.

- **The Font Browser's character grid draws only the rows in view.**
  _All_ lists every character a font has, ten thousand buttons for a
  large one. The grid now lays its rows out from its measured width, a
  wide character taking two cells, and draws only those in view and
  80px past each edge, as the Characters panel does. It is one tab stop,
  and the arrows, Page Up and Down, Home and End move by place in the
  list, scrolling a row not drawn into view before the focus follows.

- **The Font Browser's Characters tab lists the font, not counts.** The
  five bars under the tabs (Box, Blocks, Shapes, Arrows, Symbols) and the
  _11 of 128_ beside the category are gone: fluff beside the grid that
  shows the same thing. The category list is now the Characters panel's,
  under the same group headings, less _Recent_ and _Used_, which are
  about the document. At its head is _All_, the default: every character
  the font has, as the panel lists a font under its name, the ones no
  category holds last. A font whose file cannot be read says so in the
  empty grid, where the bars' row used to. The panel's helpers for this
  moved to `src/ui/characterShelves.ts` so the two list alike.

- **The font lists say what to press.** Where the browser had not yet
  been allowed to list fonts, the lists read _Font access not allowed_,
  which says what is wrong and not that a press fixes it; the Document
  panel's button beside its list is only an icon. The notes now name the
  button: _Press ↻ to list installed fonts_ in the Document panel, _Press
  Allow Font Access to list installed fonts_ in the Font Browser. Once
  the site has been blocked from fonts the browser does not ask again, so
  _Font permission denied_ became _Allow fonts in site settings, then
  press ↻_ (or _Refresh_), and in the Characters panel, which has no
  button there, _then reload the page_.

- **The Theme and Hotkey Editors are Browsers.** Both are mostly for
  looking through themes or sets and choosing one, with editing done
  along the way, and they share the Font Browser's frame: a list, the
  chosen one beside it, and a button that applies it. The windows and
  their menu items are now _Theme Browser_ and _Hotkey Browser_. The
  _Edit…_ buttons beside the theme and hotkey lists that open them are
  _Browse…_, short of the Font Browser's _Browse fonts…_ since the hotkey
  bar and the Colors panel have no room for more. The Hotkey Browser's
  _Use_ is _Apply_, as the others apply; not _Apply Set_, where _Set_
  reads as a verb.

- **About shows the typed fish, and the browser shows its build without a
  version.** Mocked up in _Ascii Plates About Dialog_
  (https://claude.ai/artifact/XjiAwdZmq5eRgb4nde1vbd). The icon over the
  name is gone; `[><((('>]` sits there in the dialog's own font, hidden
  from a screen reader, which reads the name under it. The browser's build
  is deployed rather than installed, so it shows _Deployed 2026-12-06
  22:24 EST_ and _Commit 99961a0_ on two lines in place of the version;
  the desktop app shows only its version. The tagline has its period back.
  The generator no longer writes `app-icon-large.png`, which only About
  used.

- **The app icon is the canvas in its frame.** Explored in _Ascii Plates
  Icon Studio_ (https://claude.ai/artifact/Fcayd1uqrXEaJCJiYy4JaL). The
  emoji fish between corners on a white tile read as a placeholder beside
  other Mac apps, and as an emoji rather than an editor. The icon is now a
  white plate with a ruled black border, the frame being what sets this
  editor apart from a text editor, with the typed fish `><>` in JetBrains
  Mono Bold on it, laid on a deep-water gradient. The `.plate` icon carries
  the same plate on a block of the water. No icon uses an emoji, so Noto
  Color Emoji is no longer fetched.

- **The Mac app is Ascii Plates.app, About's build stamp is the web's,
  and the tagline is shorter.** electron-builder names the `.app` after
  `executableName`, not `productName`, so the lowercase `ascii-plates`
  kept for Windows and Linux executables made Finder show
  _ascii-plates_; `mac.executableName` is now the plain name. About's
  _Deployed on …_ line shows only in the browser, since a desktop build is
  installed rather than deployed. The tagline is _A modern Unicode art
  editor_. Packaging also empties `release/` first, so an old build can't
  sit beside a new one under the same bundle id and lend it its icon.

- **A narrow window no longer collapses the sidebar.** The sidebar
  stays as it was left whatever the window's width: a window narrower
  than 900 pixels no longer starts collapsed, and narrowing or widening
  past 900 no longer collapses or opens it. Only _Collapse the sidebar_
  in Settings and the user collapse it. Collapsing or expanding the
  sidebar, or turning a tablet, no longer fits the canvas again either:
  the view stays where it was.

- **The Characters panel lists the document font's own characters.**
  Explored in _In-Font Characters_
  (https://claude.ai/artifact/8woLpGz2SP47pFRdTdJQyb), worded in _In-Font
  Copy Review_ (https://claude.ai/artifact/9LUfejSW9tHWu49ueSXKQL) and
  traced through each browser in _Font List Flows_
  (https://claude.ai/artifact/L6D9ZR1Rk1KehqjsVc6d8V). A third list under
  Recent and Used, named after the family, holds every character the
  font's character map has: jgs*Font's 433 on one scroll, where they were
  spread over twelve categories. It has the categories' headings and no
  heading of its own, as a search does. A character filed only in a view
  (CP437) is listed there; one no category holds is listed last under
  \_Uncategorized*, the magnifier's word for it. There is no size limit,
  so Menlo's 2,638 are listed too, rather than an entry that comes and
  goes. In place of the list: _Loading…_, an _Allow font access_ button
  alone, _Font permission denied_, _jgs_Font is not installed_ (the
  entry then reads _(not installed)_, as the Document panel does),
  _jgs_Font could not be read_, or in Firefox and Safari _This browser
  does not allow font access_. The browser's generic face gets no entry.
  At the same time the button that asks for font access is named for it
  everywhere: the Document panel's refresh button and the Font Browser's
  Refresh read _Allow font access_ until it is allowed, and the lists'
  note says _Font access not allowed_ rather than _Press Refresh to allow
  font access_.
- **The Hotkey Editor keeps its height between sets.** An unbound key
  had no line under its name, so a set with blanks was shorter than one
  without and the window jumped when switching. Unbound now sits centred
  over a hidden strut of two empty lines, as tall as a name and its code
  point.
- **The built-in hotkey sets, recast.** Workshopped in _Hotkey Sets,
  Recast_ (https://claude.ai/artifact/3XzyXGkH9tiipCZNJenxb9), which read
  the twenty sets TheDraw, PabloDraw and Moebius share and surveyed the
  other scenes (PETSCII, semigraphics, Teletext, Braille, roguelikes).
  Each set now comes from one tradition: _Latin-1_ first and the default
  (the JavE Karabiner keys `¯ · ² ³ ¹ ¬ ° ¢`, then `´ ¿` and `¡` on F12,
  F11 unbound), _Blocks_ as the ANSI editors' set 6 with F11 and F12
  blank, _Box Drawing_ in TheDraw's order with ┼ on F12 and F11 unbound,
  then _PETSCII_, _Dingbats_ (CP437 1-15, after Pablo's set 7) and
  _Roguelike_ (CP437 map characters). Shapes and the emoji Scene went:
  emoji are two columns and take no palette colour, and ★ ☆ are of
  ambiguous width. Quadrants and Double Lines were left out. The Topaz
  DEL hatch was tried on Latin-1's F11 and dropped, since its nearest
  character, 🮙, is in few fonts and the app does not draw it.
  Then Latin-1 was renamed _Amiga_ and Blocks _CP437_, and Box Drawing
  was dropped.
- **A character is described the same way everywhere.** An audit
  (https://claude.ai/artifact/2kepPrKZrEsgakKiAnwfir) found ten places
  naming a character in four formats. `describeCharacter` now gives
  them all the name, then the code point and what draws it after a
  middle dot, the code point first since it is always there and the font
  is not. Lines (the Characters panel's and Font Browser's selection,
  the Hotkey Editor) and the magnifier name the font; tooltips over grids
  do not, since that would ask about every cell; the hotkey bar's do,
  so a key's tooltip matches its row in the editor. `useDrawnBy` says
  _Built-in glyph_ for a block the app draws, which the Characters
  panel's line had named the font for while the magnifier over it said
  built in. The magnifier's code point is in the UI font like the rest,
  the status bar's label reads "Name, U+2500" instead of brackets, and
  the Lookup's status line gives the code point too. The generator's
  title case had left every word of two letters or fewer in lowercase
  ("Box Drawings Light up And Right", "Latin Capital Letter a") and
  acronyms as "Ocr" and "Cjk"; it now raises every word but the joining
  ones, keeps acronyms in capitals and gives a lone letter the case its
  name says, and emoji names go through the same rule. 6,633 names
  changed; the Unicode version and the entries did not.
- **The layer mask shows by default.** With the wash off, a mask over
  empty cells could not be seen, and a brush over a hidden cell did
  nothing with no sign why: the very problem the wash was made for, left
  in place until _Layer Mask_ was found. A plate with no mask shows
  nothing, so the wash costs nothing until there is a mask to see. The
  setting is still kept between sessions, so turning it off stays off.
- **The hotkey bar opens the Hotkey Editor from Edit… again.** The
  square button of three dots goes back to the word, and `MORE_ICON`
  with it.
- **The Hotkey Editor keeps its shades in their fields, and a key's code
  point goes under its name.** A shade is drawn on an SVG with no
  viewBox, whose auto height is 150px, so it ran down over the keys
  below; the drawing is now given the field's height.
- **CJK Pieces, Phonetic, and the Latin, Greek and Cyrillic extensions
  in the picker.** The audit's list of blocks left out was measured
  against the fonts on one machine (833 files, 466 families, read by
  `cmap` with `coverage.ts`): what is worth shelving is what something
  draws. The CJK pieces draw whole from Apple's CJK fonts and are the
  texture characters of Unicode art, so _CJK Pieces_ under Text holds
  Kangxi Radicals, CJK Radicals Supplement, Enclosed CJK Letters and
  Months and CJK Compatibility. The phonetic and extended letters draw
  whole too, Menlo included, so _Phonetic_ (IPA Extensions, Phonetic
  Extensions and its Supplement) joins Text, Latin gains Latin Extended
  Additional, Greek and Coptic becomes _Greek_ with Greek Extended, and
  Cyrillic gains its Supplement and Extended-B. Left out after the same
  measure: Musical Symbols (14%, barlines and clefs only), the
  pictographs the Emoji category does not reach (4%), Latin Extended-C
  to G (partial, user fonts only, or nothing), the notation and numeral
  blocks (0%). Three listed blocks draw nothing on that machine, Chess
  Symbols, Ornamental Dingbats and Supplemental Arrows-C, and were left
  as they are for machines that have them.
- **CP437 in the picker, and what the app draws is listed and drawn
  there.** An audit of the character sets
  (https://claude.ai/artifact/7aXThC8C5y6Tw2egsCPbYA) found the picker's
  categories to be 51 whole Unicode blocks plus the emoji groups, complete
  under the generator's standalone rule, with the 794 characters the app
  draws itself scattered over four categories and no way to see them as a
  set; and that the picker's filter for what no font draws never asked
  `isDrawnByApp`, so the octants went missing on a machine without a
  Unicode 16 font. Now a catalogue category can be a _view_
  (`CharCategory.view`): a second filing of characters that have a block
  of their own, listed in another order. One ships: _CP437_, under a new
  Code Pages group, the code page in its own order; 254 of its 256 codes,
  NUL and the no-break space being no characters for a cell. A view's
  entries come after every block's, so a character's first filing stays
  its block: `characterPlace` says the block, `blockShelf` and
  `blockNames` do not look in a view, and a search passes over a view's
  entries unless a term named it or the search is of it alone, so "full
  block" answers once and "cp437" answers with the code page. Revealing a
  character goes to its block, the place the magnifier names, never to a
  view: staying in the open view when the character was there was tried
  and dropped, so that the click always does what the help text says. The
  picker now keeps a character
  the app draws for the document whatever the fonts have. Keeping it
  whatever the document's _Block drawing_ setting was tried first and
  dropped: with the setting on the font, the canvas would draw the
  box the picker had hidden. Showing them turned up that the grid set
  every cell as text in the panel's font, so a sextant no font has was
  a box there while the canvas drew it; the grid now draws such a cell
  with `CellGlyph`, as the keys and the status bar do, at about the
  font's glyph size, with the character kept as clipped text for
  whatever reads the cell. A _Built-in Glyphs_ view, the drawn set laid
  out by the renderer's kinds and checked against `drawn.ts` when
  generated, shipped for an hour and was dropped as redundant: once the
  grid draws those cells, they stand out in their own blocks. Code pages
  are not laid out at the chart's width; the grid wraps as it always
  has. User palettes, the audit's option D, are parked.
- **Crop to Content and Crop to Selection lay the frame round the art.**
  With the frame on, the area they crop to becomes the frame's inside
  (`framedCanvas`): the canvas reaches past it by the margin, plus the
  line when a rule is drawn (with none, the line's cells are the art's),
  and grows for art on or past the frame. Art a masking frame hides is
  left out of `contentBounds`, a wide glyph reaching the frame with
  either half included. The Crop tool first went the same way, its area
  the frame's inside with the canvas laid round it (`a3ddeb3`), but
  dragging from inside the frame felt backwards, so it went back to
  dragging the canvas edge. What it had lacked was seeing the frame: a
  faint outline now marks where the frame's inside will fall on the
  cropped canvas (`framedInside`), the margin cut back as the crop would
  cut it.
- **Every preview is drawn as part of the art.** A line or shape in
  flight, a block being moved and the fill preview were laid over the
  finished scene, each cell repainting its own rectangle, so a glyph
  whose ink runs past its cell (Menlo's `▲`) left its corners beside
  the cell covering it, and a neighbour's ink that runs into a covered
  cell was painted out. Inside a straight run the next cell hid the
  corner; at a run's ends, down a diagonal's steps and round a fill's
  edge it showed. They now go the way the brush went (`e478045`):
  `previewCells` gathers all of them into the scene's `overlay`, later
  sources over earlier, and the preview window passes the same map to
  its scene. Only chrome is still laid over: the dashed path and box,
  the outlines, the erasing wash and the wash on blanks a paste will
  clear, which would need the other layers composited without this one
  to show truly. The part of a held block hanging off the plate is
  drawn laid over too, since the scene draws nothing out there; the
  overlay's keys stop at the plate's edges, where `y * width + x` would
  wrap onto another row. A fill's cells are cut to the screen as its
  glyphs were. The ants no longer need putting back over a held block.
  A blinking cell in a preview now blinks with the scene instead of
  showing lit. Weighed in _Ghost Corners_
  (https://claude.ai/artifact/BnqAcMfpdRbk69m7HJ6XjA).
- **A phone held sideways keeps Safari's bands down the sides.** In
  landscape Safari fits the page inside the safe area, leaving a strip
  the notch's width down each side, the plain side too, since iOS
  reports both insets alike. Filling the screen with `viewport-fit=cover`
  and padding the edge controls by the insets was tried (`351f825`,
  reverted): a column of controls stands at each side either way, so
  the canvas gained nothing and the strips only became wider grey
  columns, while the 744 pixel floor plus the insets pushed the window
  past the screen and cut off the sidebar's button. The bands are
  expected and stay.
- **An unbound hotkey has no cell.** The key's sunken white cell is
  hidden when nothing is bound, its room kept so F1 to F12 stay on one
  line. An empty cell looked exactly like a key bound to a space, which
  is a real brush. Chosen from six versions in _Unbound Hotkey Keys_
  (https://claude.ai/artifact/2s79JRvoWG1tgSouAu6Gsw): an empty cell, a
  hidden one with the name centred (the names jumped along the row), a
  grey cell (read as disabled), a dotted slot (read as focused) and a
  marked space (the key no longer showed what it draws).
- **Monokai is the original Monokai.** The built-in was the base16
  port, whose shape is eight greys and eight accents: it had base16's
  own yellow (`#f4bf75`) for Monokai's (`#e6db74`) and no slot for the
  orange. Monokai Pro's sixteen were tried first (`b101484`), then the
  2006 colours as Monokai Pro's Classic iTerm2 scheme has them, both
  pasted in as plists and converted. The bright row repeats the normal
  one but for the grey, and the orange holds the Blue slot: that is how
  the scheme is arranged, and it is kept as given. The name and id stay
  `monokai` so plates that name it keep resolving.
- **Five themes from Lospec.** Commodore 64, Macintosh II, PICO-8,
  Sweetie 16 and Island Joy 16 join the built-ins, chosen from Lospec's
  542 sixteen-colour palettes by downloads and by how well each fills
  the ANSI slots (proposal: https://claude.ai/artifact/QffhQWeohjvfRtrfCD3QF8).
  A Lospec palette orders its colours as the artist did and names no
  paper or ink, so each was arranged into ANSI order by hand, every
  colour placed once: the darkest in Black, the lightest in Bright
  White, the rest by the hue nearest the slot's, and the comment on each
  says which colour stands in where the palette has none (no cyan in
  PICO-8 or the Mac's; Sweetie's navy grey in Yellow). Keeping the file
  order was weighed and dropped: the slot names describe the SGR codes a
  slot exports as, and a built-in should let a plain `.ans` degrade
  sensibly in a stock terminal. The default pairs are the machines'
  where there was one, light blue on blue for the C64 and black on white
  for the Mac, and the lightest on the darkest otherwise. Ink stays as
  it is: it was written for the app in the first commit, not taken from
  anywhere, but it is the light default and no Lospec palette has light
  paper. Importing `.hex` files, the issue's original wording, was
  proposed in the same artifact's first draft and is not needed for
  this; it stays parked with the Swatches import.
- **Fancy Text is in the Edit menu, and only there.** It had a row in
  View, among the windows shown beside the canvas with a tick each,
  where a dialog was out of place. Its end is a paste, so it is in Edit,
  in a group of its own after Cut, Copy, Paste, Paste Mode and Delete,
  rather than between Paste Mode and Delete, which split that group. The _Fancy text…_ button on the Text
  tool's options bar went with the move, for now.

- **Text Styles is called Fancy Text.** The button is _Fancy text…_, the
  dialog _Fancy Text_ and the View menu item _Fancy Text…_. _Text
  styles_ sat beside the attribute switches on the Text tool's bar and
  read as more of them; _Fancy text_ is the name the web converters use
  for the same thing. The code still says `textStyles`.

- **Thirteen more Text Styles are gone,** leaving 61: Double underline,
  and the Tacks, Quill, Curly, Image, Half circles, Dotted angles,
  Binding, Angle, Stroked arrows, Wave arrows, Loop arrows and Fish
  tails brackets.

- **Text Styles spaces only the styles that need it, and has no Spaced
  or Copy.** The _Spaced_ checkbox spaced every style alike: it fixed
  the circled and squared letters and doubled every style that already
  fit, reshaping the whole list as it was toggled. Now a style is spaced
  when nine in ten or more of the characters it draws are wider than
  their cells in the document's font (`needsRoom`, measured on a canvas
  once per font). In Menlo that is the five enclosed styles, every
  character of which is about 1.66 cells; the nearest below are Bold
  script and Tacks at two in three, and Bold at under a third. Spacing
  the math alphabets for their wide _m_ and _w_ was tried and dropped:
  Bold came out twice as wide for a letter that might not be typed.
  Those letters still touch their neighbours; drawing over-wide glyphs
  smaller on the canvas would fix that, and is a decision of its own.
  _Copy_ went too: Cmd+C on the held paste does the same. The footer is
  _Place_ and _Cancel_, as Canvas Size's is. The options were compared
  on https://claude.ai/artifact/Px7PC6KPh4Wzpg95a9kJRz.

- **Text Styles' list scrolls sideways rather than cutting a line
  short.** The whole list scrolls as one, so the rows stay in step, and
  the names are pinned at the left so each still says which style it is.

- **Fifteen of Text Styles' ornaments and _Clap between words_ are gone.**
  Of the ornaments round a line, only _Shade ramp_ and _Shooting stars_
  are left.

- **Text Styles is a modal dialog.** It had floated beside the canvas
  like Character Lookup, but Place ends the job: what is left to do is
  on the canvas. As a dialog it matches the Font Browser and the Theme
  Editor, opens from _Styles…_ on the Text tool's bar and _Text
  Styles…_ in View, closes on Esc and on Place, and needs no stacking
  against the floating panels. The text, the style and _Spaced_ are kept
  in the store (`textStylesDraft`) for the session, so reopening it
  picks up where it was left. It is as wide as the Theme Editor, and its
  rows are taller so the styles do not run together.

- **Text Styles' list is two columns, as the mockup has it.** Each row
  is the style's name in the chrome's type at the left and the text in
  that style beside it, small and laid out cell by cell as the canvas
  lays it out: set as a run of text, characters the document's font
  lacks were drawn proportionally by the fonts that have them, and
  looked nothing like what lands. The name column is as wide as the
  longest name, and a line past the list's edge ends in an ellipsis
  between two cells. Every style is
  named in words: the brackets and ornaments had been named by their
  symbols. The options bar's switch is _Styles_, without an ellipsis: it
  shows and hides a window, which the chrome guide makes a latch, and
  the ellipsis is for a button that opens a dialog before acting.

- **Text Styles.** A floating window, opened from View or the Text
  tool's options bar, that shows typed text in 90 Unicode styles (74 after later trims) and
  holds the one chosen over the canvas as a paste (`placeText`, which
  leaves the clipboard alone) or copies it. The styles, their names, the
  strings and seven points of behavior were chosen on a review page
  (https://claude.ai/artifact/P7NDqm47gsQbWaX5KPoxYH) from 219 surveyed
  in five web converters, three libraries, a launcher extension and the
  Unicode data. What was settled there: one flat list, familiar first,
  with the styles that add characters (brackets, joiners, ornaments)
  after the one-for-one letterforms rather than on a tab; each row
  plain-named until something is typed; a one-case style borrows the
  other case; a style's digits are only its own, so bold script leaves
  them plain rather than borrowing bold's; styles a machine cannot draw
  are shown as they are. The window frame Character Lookup had is now
  `FloatingWindow`, shared by both, and the two trade places on a press.
  The tables are in `src/core/textStyles.ts`.

- **_Block drawing_'s choices are _Override Font_ and _Use Font Glyphs_.**
  _Built in_ and _Font glyphs_ did not say that the first one sets the
  font's own glyphs aside. Only the labels changed; the saved values are
  still `app` and `font`.

- **Select and Lasso carry a Delete command.** It clears the selected
  cells, or a held block, and deselects, the way the Delete key does,
  for when there is no keyboard to hand. It sinks with Delete (Backspace
  on a Mac) and is off with nothing selected.

- **`plates chars` lists and draws whole blocks; `plates glyphs` says
  where the ink is.** An agent picked shapes from memory, and a
  character's name says nothing of how it sits in a cell. `chars` takes
  `--block NAME` (a Unicode block or emoji group: by its name, by words
  every matching block's name holds, or by words shared between the
  block's name and the characters', so "Halfwidth Katakana" works) or
  `--category NAME`, narrowed by a query, paged with `--skip` and
  `--limit`. A last argument ending `.png` draws them through
  `renderScene`, dark on white in the plate's font, each in its outlined
  cell under its code point, sixteen to a row and at most 256 to a sheet.
  `glyphs` draws each character the same way with a clear cell all round
  and reads the pixels back (`src/agent/ink.ts`): a box as fractions of
  the cell, how much of it is inked, whether ink spills past it, and with
  `--bitmap` the cell at eight samples a column. The `chars` reply is now
  an object (`chars`, `total`, `blocks`, `from`/`to`) rather than a bare
  list.

- **The pointer stays up through a Space pan.** macOS hides the pointer
  at each key typed into a field until the mouse moves, and the canvas
  keeps the focus on its unseen entry field; a held Space repeats, so the
  pointer went on and off all through a pan. The field is read-only while
  Space is held outside the Text tool, as it already was under a pencil,
  and a read-only field is not one being typed into. The first press
  still hides it, since the system decides before the page sees the key;
  keeping the field read-only under every tool but Text would stop that,
  at the cost of Emoji & Symbols and input methods loading the brush, so
  it is left as a known issue (see the user guide, On macOS).

- **The wheel is still while a pan drag is under way.** Holding the
  wheel down to pan, it was easy to tilt it a little, and the sideways
  scroll that sent moved the view as well. The wheel now does nothing
  while `drag.kind` is `"pan"`, which covers the middle button,
  Space-drag and the Pan tool, and rolling it as well as tilting it.

- **E clears a selection.** As Delete and Backspace do, for the
  eraser's letter. Space was tried as well and dropped, since it is
  already held to pan.

- **Unbound hotkeys are blank.** A key with nothing bound showed a
  dash, on the bar and as the Hotkey Editor field's placeholder, which
  read as a binding to `–`. Now the key's cell is empty.

- **The text cursor setting is a list.** Settings ▸ General chooses the
  text cursor from a dropdown rather than four radio buttons, as the
  other settings with several choices (border, font) do.

- **A held block is copied, cut and deleted as it is held.** Copy set
  the block down first and copied off the plate, which cut away whatever
  hung over the edge and dropped a block carried wholly off; Delete and
  Backspace went by the selection, which such a block no longer has, so
  they did nothing. Copy now takes the block's own cells and leaves it in
  hand; Delete, Backspace and Cut throw it away in one step
  (`deleteFloating`), where Delete had been a landing and a clearing.
  And a press beside the canvas no longer takes hold of a selection
  running along that edge: `grabsSelection` held the press to the plate
  before asking whether it was inside.

- **A dragged block goes wholly off the canvas.** The move went by the
  pointer held to the plate, so the block stopped when the pointer
  reached the edge, and how far it went off depended on where it was
  grabbed. It now follows the pointer anywhere, as the arrow keys already
  let it and as Photoshop and Aseprite do; what is off the plate when it
  lands is lost, in a step that undoes. A held block is grabbed by its
  own outline, so the part hanging off, or a block parked wholly off,
  can be taken hold of again. Chosen over keeping a row or column on the
  canvas, which would have left no way to drag something off.

- **The ants follow a held block off the canvas.** A block being moved
  or pasted is outlined from its own shape (`floating.shape`, placed at
  `floating.at` through the scene's `selectionAt`) rather than from the
  selection, which is a stencil the size of the plate: the ants stopped
  at the edge, and went altogether with the block carried wholly off it.
  The selection itself is still cut to the plate, as what is selected.

- **Crop to Content.** Document ▸ Crop to Content cuts the canvas to
  the rectangle round everything drawn (`contentBounds`), as Photoshop's
  Trim and Aseprite's Autocrop do. A plain space with no background is
  empty; a background, or an underlined, struck or reversed space, is
  not. Hidden layers count, since the crop cuts them too. A menu item
  rather than a button on the crop tool's bar: it acts on the document
  without the tool in hand. It is always enabled, as Clear Canvas is,
  since working out whether there is anything to crop means scanning
  every layer, and the menu state is sent on every pointer move; with
  nothing to do it says so on the status bar.

- **The arrows go on carrying a block set down with Enter.** Enter
  lands a held block and keeps its selection, and the arrows then moved
  the text cursor instead, which is drawn only under the Text tool: the
  ants sat still while something unseen moved, and the next paste
  landed wherever it had got to. Under Select or Lasso, with a selection
  up, the arrows now lift its cells and carry them (ten with Shift), as
  while they were held; Shift still grows a selection the keys are
  making. Chosen over deselecting on Enter, which would have lost the
  quick Cut or Delete after placing, and over moving only the outline.
  And under any tool, a cursor the keys have moved is drawn
  (`cursorShown`) until a press on the canvas or a change of tool, since
  it is where a paste lands and Shift and the arrows select from.

- **An end-to-end sweep of the web build, and 37 of its findings
  fixed.** Playwright drove the production web build in Chromium,
  Firefox and WebKit, and four audits read the code the suite reaches
  least; the 49 findings, with steps and a suggested fix each, are at
  https://claude.ai/artifact/Qk5TiRi1g6ihwVunUNMwCB, and the ones
  picked there were fixed.

  - _Gestures and the history._ Undo and Redo do nothing while a stroke
    or a guide is in hand. Changing tool, pasting, lifting a selection
    or changing layer mid-stroke lands the stroke as its own step, where
    it had been left outside the history (and a later Escape erased
    it). Undoing an earlier structural step keeps the layers' eyes,
    locks and names, which are off the history. A pasted block hanging
    off the plate keeps its outline when moved; a move carried away and
    back is not a click; Escape on a marquee puts the old selection
    back; the crop frame's far edge stays still at the size limit; a
    zoom taken mid-pan sticks; a pen's eraser end erases and Back and
    Forward leave the canvas alone. Fill reuses the plan its press made.
  - _Wide glyphs._ A wide glyph belongs to a selection or mask only
    when both halves are inside it, as the left edge already had it:
    one cut by the edge is not copied, cut, moved, erased or written
    through. A lasso's block keeps its shape as holes, so moving or
    pasting it in Over mode no longer clears the rest of its bounding
    box. Fill clicked on either half fills from the glyph.
  - _Import._ The ANSI reader skips whole every escape it does not
    use (character sets, OSC titles and links, private CSIs), where
    their text and raw ESC had landed in the art; a lone CR returns to
    column 0; `ESC[s`/`ESC[u` and `ESC[K` work; a file with no line
    breaks wraps at 80 columns. A file's final newline no longer adds a
    row. Text opens at the new plate's ambiguous width, and the
    clipboard and a held block are laid out again when it changes.
  - _Files and the kept copy._ The browser copy counts as kept only once
    IndexedDB commits it, so a full disk still warns before leaving.
    Ids come from `getRandomValues`, which plain http has. Browser
    Revert asks leave to read; desktop Revert checks the file it read.
    A loaded frame inset is clamped to the plate, theme files keep
    commas inside strings and read `#rrggbbaa`, and the desktop strips a
    byte order mark.
  - _The chrome._ Canvas sizes and margins are whole numbers everywhere,
    and a plate is made whole whatever it is given: a width of 80.5 in
    Settings had blanked the window. A render error now shows a message
    with Save As and Reload. A click on a checkbox, slider or dropdown
    hands the keys back to the canvas. Menus draw over floating windows;
    the Preview's menu closes with it and a right-press no longer leaves
    its title bar mid-gesture; Escape and Enter wait for an input method;
    focus goes back where it came from when a menu closes. Canvas Size
    reads `1e3` as a thousand.

- **Drawn characters line up at every zoom.** Reviewing
  `test-plates/drawn.plate` turned up two faults. The eighth just past
  the middle (`🭳` `🭹`) vanished in some cells at most zooms, and the
  others at some: a part between the edges had its start counted from
  one cell edge and its end from the other, and the two could meet. Such
  a part is now never thinner than it measures on its own. And tiled
  rules and braille were spaced unevenly, because cell edges went to the
  shades' dot grid and a cell is not a whole number of dots wide, so
  some columns came out a dot (two to five pixels) wider than others.
  Cell edges now go to device pixels, counted from the plate's corner,
  so columns differ by a pixel at most; rules and braille are placed by
  the cell's unrounded size (`CellDots.width`, `height`), so they sit in
  the same place in every cell. A shade's dot that straddles a cell edge
  is cut there, and the cell beside it finishes it if that is a shade.

- **The app draws the characters terminals draw.** `_` and `‾` do not
  join from one cell into the next, which raised the question of drawing
  them as the blocks are. A survey of twelve terminals' source (Ghostty,
  iTerm2, kitty, WezTerm, Alacritty, Windows Terminal, foot, Konsole,
  VTE, xterm, Contour, Rio; see
  https://claude.ai/artifact/SsTc2qJDSiudX9mMCBnSzp) found that none
  draws those or any other punctuation line, and that what they do draw
  is a common set: box drawing, the block elements, the sextants, wedges
  and eighths of Symbols for Legacy Computing, the octants, braille, and
  in some the corner triangles. Under _Block drawing_'s _Built in_ the app
  now draws all of those. The sextants, octants and eighths are more
  rectangles in `blocks.ts`. The rules (`boxes.ts`) are on the shades'
  grid of dots: light one dot, heavy two, double two lines of one with a
  dot between, in three slots round the middle so a light rule runs
  through the gap of a double; each character is four arms, and where an
  arm stops short of the middle depends on what it meets there. The
  wedges and triangles (`wedges.ts`) are polygons whose corners are
  rounded as the sextants' edges are, and braille (`braille.ts`) is
  square dots. A part of a cell that touches neither edge, the middle
  row of a sextant, now has each edge counted from the nearer cell edge,
  so it meets the rows beside it. The magnifier's _Built-in block_ became
  _Built-in glyph_. `_` and `‾` stay with the font; the user guide points
  to `▁ ▔ 🭻 🭶` instead. `npm run generate:drawn-plate` writes
  `test-plates/drawn.plate` to look them all over, with the ones other
  terminals draw that the app does not.

- **Closing the on-screen keyboard opens no list.** On an iPad, putting
  the keyboard away brought up the Theme list's picker (the Hotkey Set
  list's while the app still resized for the keyboard). Both are the next
  field after the canvas's entry field in the page, so Safari is taken to
  be passing the focus on as its next-field arrow does, and a list that
  takes the focus there opens. On a touch screen, a field that takes the
  focus straight from the canvas with no press, Tab or shortcut behind it
  now gives it up again (`strayFocus.ts`). Not yet seen on a device.

- **The window no longer resizes for the on-screen keyboard.** The app
  was made shorter by the keyboard's height while it was up (see "The
  canvas ends where the on-screen keyboard begins" below), and on a
  tablet the whole layout jumped about as the keyboard came and went.
  Taken out: `onScreenKeyboard.ts`, the height and minimum-height rules
  that read it, and `interactive-widget=resizes-content` in the
  viewport, which had Chrome on Android do the same. The keyboard lies
  over the foot of the window, as the browser leaves it.

- **The sidebar's switch ends the options bar again.** At the foot of
  the tool column it was the window's width from the sidebar, and one
  more row in a column the modifier keys had made too long. It is back
  in the top-right corner, a slot wide, after a rule that stands on the
  collapsed sidebar's seam: collapsed, the seam runs up into the rule and
  the switch heads the slot column, as the tool's name heads the tool
  column. Expanded, the rule is the end of the options. View ▸ Sidebar
  and `Ctrl`/`Cmd+.` stay.

- **The modifier keys fit the tool column.** On an iPad on its side in
  Safari (about 1024 by 698) the column with Shift, Alt and Cmd at its
  foot was 29 pixels longer than its row, and the keys ran on over the
  hotkey bar. Where the keys are shown the view toggles now go two to a
  row, as the tools do, which gives back two rows (three since the
  sidebar's switch left the column). A column still too long for its row (the
  window's 620 floor is 46 short) scrolls under a finger with no bar, and
  the keys stay at its foot over it, since a thumb finds them by where
  they are. The second rule above the keys, a fieldset's frame, went too.

- **Shift, Alt and Cmd on a touch screen.** What the modifier keys do on
  the canvas (a line on from the last point, a square, a shape from its
  centre, adding to or taking from a selection, picking up a cell), and
  Shift on the swatches and the hotkey keys, was out of reach without a
  keyboard. Three keys now sit at the foot of the tool column, under the
  thumb of the hand holding a tablet, shown only where there is a touch
  screen (`any-pointer: coarse`). Held, a key is down while the finger is
  on it; tapped, it stays down for the next stroke and comes up after;
  tapped again first, it comes up unused. A key held while something was
  drawn comes up on release rather than latching. Down either way, it is
  pressed in. They are store state (`heldKeys`), which the canvas's
  `describe()` folds into the press as the keyboard's own keys, so no
  tool changed. Cmd is `ACCEL`, so it reads Ctrl on Android. The foot of
  the column was chosen over the right end of the options bar, mocked up
  side by side on the touch review page
  (https://claude.ai/artifact/3AXc1jUKRibKuqSRZKXT3b).

- **A narrow window collapses the sidebar.** On an iPad mini held
  upright (744 wide) the page was cut 36 pixels short, F12 and the right
  of every panel with it, and the open sidebar left the canvas about 400
  wide. Below 900 pixels the sidebar now starts collapsed, as its strip of
  names; the store decides that as it starts, so the first fit is made
  for the wider canvas. `useNarrowWindow` collapses it when the window
  narrows past 900 and, if that was what collapsed it, opens it again as
  the window widens, without ever writing _Collapse the sidebar_.
  Collapsing or expanding the sidebar, by hand or by width, and turning
  the device fit the canvas again, since the space it was fitted to has
  gone. `.app`'s minimum width goes from 780 to 744; every tool's options
  end by 613 pixels and the hotkeys fit, so nothing else changed. The
  desktop window still stops at 780. Mocked up first, on the touch review
  page (https://claude.ai/artifact/3AXc1jUKRibKuqSRZKXT3b).

- **A second finger always takes the stroke back.** It took back only a
  stroke under 250 ms old and finished an older one, so as not to lose a
  stroke drawn a while. Now it takes back the stroke under way however
  long it has been drawing, as Procreate does: one rule to learn, and a
  pinch never leaves a mark behind.

- **_Expand the sidebar_ became _Collapse the sidebar_.** The Startup
  setting reads the other way round, off by default, so the box is ticked
  only to change what a new window does. The preference is now
  `collapseSidebar`; an old `sidebarExpanded` is dropped.

- **The magnifier names the font that drew the character.** It sits on a
  line of its own under the code point, found the way the Characters
  panel finds it: on the desktop Chromium is asked, so a character the
  plate's font lacks names the fallback, and a browser names the plate's
  font where its character map has the character and nothing otherwise.
  The magnifier draws on a canvas, which cannot be asked, so the card
  carries the character as text off to one side for the question. A
  block or shade the app draws is no font's, and says _Built-in block_;
  _Drawn by Ascii Plates_ was tried and put the app where a font goes.
  _Block drawing_'s choices were renamed to match, _Fill the cell_ and
  _Use font glyphs_ becoming _Built in_ and _Font glyphs_. The options
  were mocked up in https://claude.ai/artifact/XNts7TZko4LjDpafrFXtBs.

- **A touch spec in the end-to-end tests.** `e2e/touch.spec.ts` drives
  the packaged app with touch events through the DevTools protocol, since
  Playwright's own touchscreen only taps: a tap with the Brush paints and
  leaves the entry field focused with `inputmode="none"`, the Text tool
  asks for `text`, a pinch changes the zoom and paints nothing, and a tap
  of two fingers undoes. Everything else touch does is in the unit tests
  of `touchGestures.ts`. Safari on an iPad is still to be tried by hand
  (see web-issues.md).

- **The browser version can be added to a home screen.** Safari's
  address and tab bars take about a tenth of an iPad's height, which the
  editor needs. `public/manifest.webmanifest` (`display: standalone`, the
  chrome grey as its colours) and the `apple-mobile-web-app-capable`
  metas make a home-screen copy open on its own, full height. Its icons
  are the AA mark's 180 and 32 pixel files; Chrome on Android wants 192
  and 512 before it offers to install, and the mark's sources stop at
  180, so it is added from the menu there instead. The content is left
  inside the safe area, so nothing goes under the status bar.

- **The canvas ends where the on-screen keyboard begins.** With the Text
  tool on a tablet the keyboard came up over the bottom of the editor,
  and Safari on iOS does not make the page shorter for it, so a cursor
  low on the canvas was typed into blind. `useOnScreenKeyboard` reads the
  visual viewport and takes the keyboard's height off `#root` through
  `--keyboard-inset`, lifting `.app`'s 620 px minimum meanwhile (a
  `data-keyboard` attribute on the root), puts back the scroll Safari adds
  to show the focused field, and once the canvas has its new size scrolls
  the cursor into what is left. A page pinched larger shrinks the visual
  viewport too, so nothing is taken off while the scale is not 1. Chrome
  on Android is told `interactive-widget=resizes-content` in the viewport
  and makes the page shorter itself; the cursor is still brought into
  view. Not yet tried on a device.

- **The magnifiers show while a finger is held.** The status bar's
  magnified character and the Characters panel's beside its chosen glyph
  open on hover. A touch sends its pointer's enter on the press and its
  leave on the release, so a finger held on either already showed it,
  once a press and hold stopped bringing up Safari's callout (seen in
  Chrome with touch events). Both now have `touch-action: none` as well,
  so a finger that wobbles is not taken for a scroll that ends it.
  Tooltips, which touch never shows, are left for now.

- **Fill previews on press and fills on release.** The region a fill
  would reach was drawn under the pointer whenever the Fill tool was in
  hand, which flickered over the art as the pointer crossed it, and a
  finger has no hover to show it before the tap anyway. Now a press shows
  the region, as it would turn out, and the fill lands on release, for a
  mouse and a finger alike. Moving out of the region before letting go
  fills nothing, and moving back in fills after all, so a fill that would
  leak through a gap can be seen and let go. The fill is planned once, on
  the press, and carried on the drag (`kind: "fill"`); the hover's own
  cache of plans went with the hover preview.

- **The Spline tool has a Finish button.** A path ended only with a
  double-click or Enter, and a finger with no keyboard has only the first,
  which is easy to miss by a few pixels. _Finish_ sits at the right of
  the Spline tool's options as the default button, as _Apply_ does for
  the crop, and is greyed out with no path in hand.

- **Fingers pinch, pan, undo and pick; a pen draws alone.** The canvas
  took one pointer at a time, so a second finger started a second stroke
  over the first's. Fingers now go through `src/ui/touchGestures.ts`
  before the tools see them, and a pen and a mouse go straight on. A
  finger's press is held back 120 ms: a second finger in that time makes
  a pinch with nothing drawn and nothing to undo, and a finger that moves
  first is handed on from where it landed. A second finger landing later
  takes back a stroke under 250 ms old and finishes an older one, since a
  stroke drawn a while was meant (Procreate takes it back either way,
  which loses work). Two fingers zoom about their middle and pan by how
  far it moves. A tap of two fingers undoes and of three redoes, the
  convention of every iPad drawing app, if it is quick (350 ms) and
  nothing moved. A still press of half a second with a tool that picks
  with `Alt` picks instead; with those tools the press waits the half
  second rather than 120 ms, so a pick never paints first and is then
  taken back. Two taps within 300 ms and 24 px are the canvas's double
  click, for the Spline tool's end and the crop, and the browser's own
  dblclick after a touch is ignored so it does not happen twice. The
  first pen on the canvas turns on _Draw with a pen only_ (a new
  preference, shared by every window, null until then so turning it off
  in Settings stays off), under which one finger pans and two pinch.

- **A submenu opens with one tap.** A finger's tap is the pointer
  entering and the click at once: entering opened the submenu and the
  click, finding it open, shut it again, so Zoom Level or Canvas View
  could not be opened by touch. A submenu's item now opens on hover only
  for a mouse. Moving between the bar's menus was already one tap.

- **Touch screens keep their taps and drags.** Four things the browser
  did with a finger before the editor could. Safari on iOS zoomed the
  page in whenever a field under 16px took the focus, which is every
  field here and the canvas's own entry field: the viewport now says
  `maximum-scale=1`, which stops that and, on iOS, still lets the page
  be pinched. A quick double tap zoomed the page rather than reaching
  the Pan tool's button, a swatch or the crop frame: `touch-action:
manipulation` on the root. A press and hold selected the chrome's
  words and brought up the Copy bubble: under `(pointer: coarse)` the
  app is not selectable and has no callout, fields excepted, so with a
  mouse labels still select as before. And a drag on a panel's grip or
  slot, the Preview window's edges, the Color dialog's layers well or a
  stepper could be taken for a scroll part way, cancelling the pointer:
  each has `touch-action: none` now, as the canvas and the colour
  strips already had. A docked panel's title therefore no longer
  scrolls the sidebar under a finger; the rest of the panel does.

- **No on-screen keyboard but for the Text tool.** Every press on the
  canvas focuses its hidden entry field, which is what macOS's Emoji &
  Symbols window inserts into; on a phone or tablet a focused field
  raises the on-screen keyboard, so any tap on the canvas brought it up,
  with the brush as much as with Text. The field now has
  `inputmode="none"` for every tool but Text. It still takes the focus,
  so a hardware keyboard on an iPad still reaches the hotkeys and the
  shortcuts. The first of a touch sweep
  (https://claude.ai/artifact/3AXc1jUKRibKuqSRZKXT3b).

- **Ambiguous width changes without asking.** The Document panel's
  _Ambiguous width_ used to ask first when the change would overwrite
  characters or push them off the edge. It no longer does: the change and
  the art laid out again are one undo step, so Undo is the way back. The
  other confirmations were looked over and kept, since each guards
  something Undo cannot reach: unsaved changes, Revert (which drops the
  history), text cut down to fit on opening, and deleting or resetting a
  theme or hotkey set (preferences, which are not on the history).

- **Document ▸ Clear Canvas.** Empties the plate in place, in the same
  window and under the same name, which New could not do: on the desktop
  New opens another window, and in the browser it drops the undo history
  and the file. Everything drawn goes (the layers fold to one empty
  _Layer 1_, the guides, title and caption are cleared), and the sheet
  stays: size, font, palette, frame, swatches and the reference image,
  kept so the same picture can be traced again. One snapshot step and no
  confirmation, since Undo reverses it. Locked and hidden layers are
  cleared too. It is not greyed out when the plate is already clear,
  since telling would mean scanning every cell on each menu update; it
  says so in the status bar instead. In the Document menu rather than
  File, because File's commands act on the file and the window. Weighed
  in _Clear Canvas_ (https://claude.ai/artifact/QLyRBXtHF7JoRosE9jsi4k),
  option B. The agent bridge has it as `plates clear`, which sends a run
  of `store.clearCanvas()`, so it reports, dry-runs and undoes as any run
  does and works on a file with no app. A run that changes the title or
  caption no longer says its cells are outside the frame: the composite it
  compares has the frame's lettering in it.

- **The browser's menu titles hot-track.** A thin raised bevel under the
  pointer and a sunken one while the menu is open, as Windows 98's did,
  in place of the navy fill, so the menu bar answers the pointer as
  nothing else on the window does. The menu bar was the page's top edge
  with nothing to frame it, and read as a twin of the options bar under
  it. Weighed in _Menu Bar Emphasis_
  (https://claude.ai/artifact/QaBsePvZEeJMTAyvLamZfR). A title band above
  the menu bar carrying the document's name, in caps and then as spelt
  with `.plate`, was built and taken out again, as was the same hover on
  the buttons at the end of panel and window title bars; the name stays
  in the middle of the menu bar.

- **The browser warns before leaving only when it cannot keep the work.**
  With the document kept in the browser, a reload or a closed tab loses
  nothing, so the leave-page warning was noise. Its `beforeunload`
  handler now keeps any change not yet copied, in localStorage, and warns
  only when that fails or the last copy to IndexedDB did: storage turned
  off or full, a plate too big for localStorage, or a page that has not
  yet found its copy. Firefox's private windows keep the copy only for
  the window's life and are not told apart. The Unsaved Changes dialog
  for New, Open and a drop stays, since those replace the copy.

- **The hotkey bar is centred, with no caption and a dots button.** The
  _Hotkeys_ caption went, since the F1 to F12 under the keys say what the
  bar is and the list keeps its spoken name. A caption in caps was tried
  above the list, where it sat on the opposite edge from every key's name
  and read as unbalanced, and under it, on the line of the keys' names,
  which was worse. _Edit…_ is a square button
  of three dots (`MORE_ICON`, brought back) named _Hotkey Editor…_ for a
  screen reader. The set and the keys are centred together in the bar
  once the keys reach their widest; centring the keys alone after the set
  had read as off-centre. Chosen from seven versions in _Hotkey Bar Set
  Picker_ (https://claude.ai/artifact/BxHKWzAwmGudyDS6GT1thU). The dots
  open a window here while the Theme and Font rows say _Edit…_ and
  _Browse…_, which the earlier rule (dots for a menu only) had avoided.

- **The browser keeps the open document, and can rename it.** Firefox
  and Safari had Download alone: no way to keep work between visits, and
  no name but Untitled (https://claude.ai/artifact/XrUYG9UbZC17G1ukqmsKVS,
  wording at https://claude.ai/artifact/6EQT1hxVYw1qh2TnwzKr4c). The page
  now keeps a copy in IndexedDB on autosave's schedule, which moved to
  `src/ui/autosave.ts` to serve the desktop's recovery copy and this one,
  and reopens it on load with _Reopened harbor from browser storage_. Unlike
  the desktop's copy it stays after a save and after the tab closes,
  since a page cannot tell Leave from a crash; a new document nothing has
  been done to lets it go. Each tab keeps its own under an id in
  sessionStorage, held with a Web Lock, and a tab without one takes the
  newest copy no tab holds. A copy due as the page is left goes into
  localStorage, written at once, since an IndexedDB write begun then is
  cut off with the page; the next load moves it across. In Chromium the
  file handle goes in the copy, so Save after a reload writes the same
  file. File ▸ Rename… (web only, as the desktop's file is its name)
  names the document and lets a Chromium file go. Asking for a name on
  the first Download was dropped: it downloads under the name it has.
  There is no message when the browser will not keep a copy. Only the
  extension of a file Open reads is now taken off a name, so _harbor
  v1.2_ downloads as `harbor v1.2.plate`.

- **The default canvas view is _As Drawn_, not _Color_.** Grayscale and
  Plain Text each name what they leave of the art; _Color_ named the
  unfiltered view as if it were a filter too, answered only Grayscale
  (Plain Text also drops the attributes), and reused a word that means a
  cell's colors everywhere else in the app. _As Drawn_ says it is the art
  untouched. The id stays `color`.

- **The reference image's commands moved to Document, and its switch has
  a key.** Open Reference Image… and Remove Reference Image sat in File
  between Open… and Open Recent, where they read as document commands and
  one was a row from the Open it is easily taken for. They are the last
  section of the Document menu now, since the image is kept in the plate.
  View ▸ Reference Image, the switch, stays with Grid and Guides and takes
  `Cmd+/`, beside their `Cmd+'` and `Cmd+;`
  (https://claude.ai/artifact/UAbqdCpWwSEnUVoGmpAb3s). Safari binds
  `Cmd+/` to its status bar; untested there, and if it keeps the key it
  moves to Alt in `webKeys.ts`.

- **The fish heads the menu bar, the plain name the tab.** The browser's
  menu bar opened with `[><((('>] Ascii Plates` and the tab title ended
  with it, so the name was on screen twice. The bar's first title is the
  fish alone now, labelled _Ascii Plates_ for a screen reader, and the tab
  title says _Ascii Plates_ without it.

- **Edge cases from a review against other editors.** A review of what
  Photoshop, Krita, Aseprite, PabloDraw and text editors get right
  (https://claude.ai/artifact/MwnJ37w4YsZzxsHMavwHaL) turned up these,
  each now fixed:
  - The zoom keys and menu items kept the view's offset, so they zoomed
    about the plate's top-left corner. They zoom about the middle of the
    window now; the canvas view tells the store how big it is, which the
    store had no way to know.
  - A press beside the canvas was clamped to the nearest edge cell, so the
    brush, the eraser and Fill acted there, and a stroke carried off the
    side ran along the edge. Painting tools go by where the pointer really
    is, and the cell helpers already skip cells off the plate. The Text
    tool and the selection tools still clamp, since a click beside the
    canvas meaning its nearest cell is what they want.
  - Shift-click with the brush or eraser strokes on from where the last
    stroke ended. Shift on the Line tool snaps down, across, or to a stair
    of one to eight cells a row. It went through two other versions:
    across, down or one cell a row, which had no 45; then every 15 degrees
    on screen, which looked even but drew runs of uneven length, since few
    of those angles fall on whole cells. A stair is drawn as its runs
    (`stairPoints` in `core/nib.ts`), not as a line between its ends,
    which would come out uneven too. Alt-click with a painting tool picks up
    the cell as the Dropper does.
  - The Text tool's entry field took and cleared its contents on every
    input, so a character still being composed landed half made, and the
    keyboard handler took Enter and the arrows from the input method. It
    now waits for compositionend, the handler stands aside while
    composing, and the field sits on the cursor so the candidates open
    there. The text being composed is shown only by the input method's
    own window, not on the canvas: chosen over drawing it underlined at
    the cursor, as text editors do.
  - Shift and the arrows select from the cursor and carry a held block ten
    cells.
  - A paste landed at the text cursor even when it was scrolled out of
    view. It goes to the middle of the view then. No Paste in Place: the
    cursor is where a paste goes when it can be seen.
  - Undoing back to where the document was saved left it marked changed.
    The store now remembers the undo step it was saved at, and counts the
    changes made outside the history, such as the font, which no undo can
    take back. A save takes its point when it writes the contents, so an
    edit made while the save is under way still counts.
  - Save wrote over the file in place. It writes beside it, flushes and
    renames, keeping the file's permissions and any symlink, the way the
    recovery copies already did; both use `electron/atomicWrite.ts`.
  - While Alt is held over the canvas, a painting tool shows the
    Dropper's outline instead of its brush, since a click then picks up.
    The tool hints were left as they were; the new gestures are in the
    user guide and the comment above `TOOLS`.
  - Reselect (`Cmd+Shift+D`) brings back the last selection that went
    away, by any route: the store notes a selection going to nothing as
    it notifies, so every way of dropping one is covered without each
    remembering to say so. The outline round a held block is skipped,
    since a paste thrown away was never a selection anyone made.
  - A hidden layer took strokes nobody could see, and a locked one
    refused them silently. Everything a person does that writes to the
    layer now asks `canWriteLayer` first and the status bar says why. The
    agent's own `store.edit` calls are left alone, since a script may mean
    to work on a layer that is hidden.
  - Text and ANSI exports end in a newline. A copy to the clipboard does
    not, since it is pasted into a line.
- **The canvas can no longer be scrolled off screen.** Panning had no
  limit, so the plate could be carried thousands of screens away. It may
  still go past the edge of the window, so its border can be worked on
  out from under a panel, but a large plate stops with half the window
  still on it and a small one stays whole, much as Photoshop and Krita
  hold it. The store does not know how big the view is, so the canvas
  view clamps (`clampViewport`) after every change of view and every
  resize, rather than each of the ways in to panning and zooming.
- **A Unicode test plate.** `test-plates/unicode.plate`, written by
  `npm run generate:test-plate`, is a 200 by 569 plate of awkward
  characters to look over by eye: whole blocks from Latin to legacy
  computing, the emoji with skin tones, flags, keycaps and real and
  made-up ZWJ sequences, width traps with the app's width printed after
  each, blanks between brackets, private use, colour ramps, attributes,
  running text in three dozen languages and layers stacked over wide
  glyphs. It is generated rather than drawn so it can grow, and laid out
  with the app's own `setCell` and widths, so what it shows is what the
  editor would do. Controls, lone surrogates and bidi overrides sit on a
  Hazards layer so they can be hidden.
- **The status bar's character no longer jumps, and a jump no longer
  rings the cell.** Clicking the status bar's character to show it in
  the Characters panel was too far from the panel it acted on, and
  awkward when the panel was folded or the sidebar collapsed, so it is a
  picture again and its magnifier has no help line; the panel's glyph,
  which sits under the grid it scrolls, keeps the click and the line.
  The heavier ring a revealed cell wore for a second stood out more than
  it helped and is gone: the cell is already marked as the chosen one.
  Opening a folded panel and a collapsed sidebar for a jump stays, since
  Character Lookup asks for one from outside the panel.
- **The character's magnifier says where it is filed, and both glyphs
  jump there.** The status bar's magnifier was the only way to read the
  current character at a size, and the Characters panel's glyph had only
  a tooltip. Both now show the same card on hover, which also names the
  category the picker files the character under, with the block where
  the category has several, as the grid's labels do, and ends with a
  line under an etched rule: _Click the character to jump to its
  category_. The line names the character because the card takes no
  pointer, and in the panel it opens away from the glyph, so a bare
  _Click to…_ read as an offer the card itself made. The panel's card
  opens to the left of the sidebar, or of the panel when it floats,
  rather than above the glyph, so the grid it is about to scroll stays
  in view; it is fixed in the viewport, because the sidebar scrolls and
  would clip it. The status bar's character became a button that does
  what the panel's does. Asked from there, the sidebar expands if the
  panel is docked in a collapsed one, and the panel unfolds and is
  scrolled into view, so the jump is never out of sight; the grid waits
  to scroll until it has been measured, since rows laid out for a folded
  panel are at the wrong offsets. A character the catalogue lacks is
  _Uncategorized_, with no help line, and the status bar's click does
  nothing; the panel's keeps its message that it is not in the list.
  The layouts and wordings were chosen on a mockup
  (https://claude.ai/artifact/T7Kpc79bJHCQm6dccRBRkr).
- **The top of the window, on the Mac and on the web.** The options bar
  read well under a Mac title bar and oddly under the web build's menu
  bar, where the bold tool name sat directly under the menu titles as an
  eighth, heavier one; the file name was only in the browser tab, cut
  short; nothing in the page named the program; and the sidebar's switch
  stood alone in the bar's corner. One rule settles it: the web's menu
  bar stands in for the two rows the Mac supplies, the system menu bar
  that names the program and the title bar that names the document, and
  under it the window is the same on both. So the browser's menu bar
  opens with _[><((('>] Ascii Plates_ in bold, a menu holding About and
  Settings as the Mac's application menu does, while Help and Edit keep
  theirs too, since the page is read on every desktop and each kind of
  user looks where their own taught them; and it carries the document's
  name centred in the span the titles leave, with the tab's asterisk.
  The tool's name on the options bar is set in the title bars' type,
  bold 10px caps with the caps tracking, so it heads the tool column as
  the panels are headed and is a different class of text from a menu
  title; every name fits the 65px cell, _REFERENCE_ with 3px over. The
  sidebar's switch left the options bar's end for the foot of the tool
  column, under Preview, as one more latch for what is shown, and its
  View row and `Cmd+.` came back with it, as its siblings have them;
  its icon is redrawn in the view switches' greys. Nothing is added on
  the Mac, where the system already names the program and the file.
  Weighed in _Top of the Window_
  (https://claude.ai/artifact/JeSorcVZbc9oyB6zN323CC): for the name's
  cell, bold, plain, the tool's icon flat, in a chip and over the second
  column with the fish, a _Tool:_ pair and an empty cell; for the mark,
  the fish alone, top right on either bar; for the file name, right
  aligned, after the mark, and the status bar; for the switch, a rule in
  the corner, the end of the web menu bar, no button, the slots
  expanding the sidebar, and the seam as a handle; and for the name's
  menu, moving About and Settings out of Help and Edit, and an inert
  label. The survey behind it: Electron and web editors put menus in a
  full row with File at the left, VS Code centres the title in that row,
  web editors put a mark top-left, and drawing apps keep the panel
  toggle on the panel or on a key.

- **Glyphs stay centred in their cells at every zoom.** Where the app
  draws the shades, a cell's edges are snapped to the dot grid, about
  eight dots to a cell, so at 1167% an edge moves by up to half a dot,
  several pixels. The backgrounds, the grid and the cursor moved with
  it; glyphs were set from the cell's exact edges and stood off to one
  side, which is what made `▲` look offset. `glyphOrigin` sets a glyph,
  and its underline and strike, from the snapped cell, moving it by as
  much as the cell's middle moved, so it changes nothing where the
  font draws the shades.
- **The cursor outline sits on its cell, and the brush hides what it
  covers.** Menlo's `▲` (and `■`, `●`) is inked edge to edge of its
  advance, so at a fractional cell edge its antialiased corners spill a
  device pixel into the next cell, on one side or both depending on the
  zoom. Two things made that show. The dotted outline was placed on
  whole CSS pixels while the fills are on device pixels, so on Retina
  each side could sit a pixel off the cell and the box looked shifted
  against the triangle; the dots are now counted in device pixels
  (`dotsInside`), still about a CSS pixel each. And the brush under the
  pointer was laid over the finished scene, painting only its own
  cell, so the corners showed past it; the scene now takes an `overlay`
  of cells drawn in place of the plate's, and the tool cursor's glyphs
  go there. Centring glyphs on the snapped cell was measured and did
  not help; clipping glyphs to their cells would cure the spill but cut
  italics and wide fallback glyphs, so it was left.

- **Clicking the selected character shows it in its category.** A
  character picked from a search, Recent, Used, a hotkey or the Dropper
  was out of sight of its relatives. The large glyph at the foot of the
  Characters panel is now a button, looking like the well it was (a
  raise on hover was tried and was jarring), that asks for the same reveal Character Lookup uses
  (`revealInPicker`). The found cell is ringed at 2px for a second, so
  the eye lands on it. An emoji in a skin tone is now found under its
  untoned entry, and a character not in the catalog says so in the
  status bar rather than doing nothing. Glyph only, not the whole line,
  so the name and code point stay text. Other ways in (a menu command
  and key, the status bar's character, right-click in the grid) were
  weighed in https://claude.ai/artifact/HRmGeJKveBB7j4kUaUqbVg and left
  for later.
- **A window opens with the sidebar expanded, and Settings can say
  otherwise.** Starting collapsed hid the panels from anyone who had not
  found the switch. _Expand the sidebar_, under Startup on the General
  tab, is on by default and shared by every window; the sidebar's own
  state is still never saved. File > New in a window now leaves the
  sidebar as it was rather than putting it back to the setting. The
  General tab is laid out in two columns, as New Documents is: Text
  cursor and Blinking on the left, Startup and Automation on the right.
- **The Font and Frame panels are one Document panel again, with the
  size fields back.** Both hold settings that belong to the file, and two
  panels for them was a slot more in the sidebar than the settings
  warranted. The panel has the three group boxes Settings' New Documents
  tab has: Canvas (width and height, growing or shrinking from the
  top-left as Canvas Size does), Font and Frame. Font's settings are one
  group again, as in Settings, rather than Metrics and Characters, since
  a group box inside a group box was one frame too many in a sidebar
  panel.
- **Emoji fitted to the hotkeys' cells.** At the keys' 15px, an Apple
  emoji is drawn about 21px square, past the 18 by 17 inside a key's
  cell. A key's character is now seated as the status bar's is
  (`useGlyphSeat`, moved to a module of its own): `seatGlyph` also takes
  a width, and ink wider than it is scaled down to it, with no margin,
  so a letter, whose ink stays inside its advance, keeps its size. The
  cell centres its character with no margin, since one made emoji and
  box-drawing rules smaller than they need to be.

  A glyph that fills its column, as Menlo's ◉ does, sat against the
  cell's left edge. The sunken bevel's right and bottom edges are as
  white as a key's field, so the window showed a pixel more on that side
  than the glyph's box. A key's cell is padded a pixel on the top and the
  left to even it out. The status bar's field is painted in the brush's
  background, which is not always white, so it is padded a pixel either
  side instead. Padding it to suit the colour was tried and taken out
  again as more machinery than a pixel is worth, and so was the colour
  chips' plain dark border in place of the bevel.

  Seated by the box the font reports at 15px, an emoji came out a fifth
  smaller than its cell: at chrome sizes the colour emoji report a box of
  1.4em around a picture of 1em. `measureGlyph` measures at 120px and
  scales down, which gives the picture's own box. And a block or a shade
  drawn by `CellGlyph` covers the key's padding, so it meets the dark
  edges as it did before rather than showing a white line beside them.

  A shade in `CellGlyph` was stretched to eight dots by sixteen whatever
  its box, which in a key's cell, wider than one by two, made the dots
  squat, packed the rows and blurred them into grey. Its dots are now
  sized as the canvas sizes them, square and a whole number of device
  pixels, about eight across, with as many rows as fit.

- **Canvas views, and the status bar reordered.** Reviewed in _Canvas
  Views_ (https://claude.ai/artifact/FyCDEmv2q1pm6okve4hnpK). Grayscale
  became one of three views, Color, Grayscale and Plaintext, chosen from a
  _Canvas View_ submenu in the View menu and a dropdown in the status
  bar. Plaintext is the art as a plain-text copy shows it:
  `plainGrid` keeps the characters and gives every cell the default
  colours and no attributes, and the store hands the canvas and the
  preview that grid (`shown`), so the scene and the preview under a
  gesture both draw from it. Emoji keep their colour in Plaintext, since
  they have it in plain text. The view is a session preference, as
  Grayscale was, so the app always opens in Color. Value Bands (Grayscale
  cut to three values), separate switches, a cycling cell, a row of
  buttons, and hold-to-peek were all mocked up and left out; the submenu
  won over radio items inline, and the dropdown over a popup from a
  labelled _View:_ cell. _Next View_, on `Cmd+Shift+G` (G for gray),
  steps through the three, round to Color.

  The bar was reordered on the same page: cursor and size, the zoom and
  the view, then the brush (colours, character, attributes) and its
  layer, and the message. Everything sits from the left: the page's
  pick put the zoom and the view at the right-hand end, and a bar split
  between its two ends read as two bars. The two cells whose width
  changes, the attributes and the layer, sit last before the message, so
  only the message gives way. A wider gap between the groups was mocked
  up and left out. Room for the window's rounded corner was tried twice, as a margin
  at both ends of the bar and as padding before the cursor position, and
  both were taken out. The pinned readouts are held by a width rather than
  a least width: the longest coordinates measured a sixty-fourth of a
  pixel over their count of `ch`, which grew the cell and made the
  border after the canvas size jump a pixel.

- **The preview follows the canvas's grayscale.** The preview had a
  Grayscale of its own in its menu, so the values could be checked in
  the corner while the canvas stayed in colour. With the switch always in
  the status bar, two grayscales were one too many: the preview now shows
  grey exactly when the canvas does, and its menu and title no longer
  mention it. The flips stay the preview's own.
- **Grayscale always in the status bar.** Reviewed in _Grayscale Status
  Switch_ (https://claude.ai/artifact/ASsrYnwaTmtK9MquSrr1Sr). It used to
  show only while on; now it is always there and a click turns it on or
  off. While off it is a readout, _Grayscale: off_, pressed as the zoom
  is; while on it is latched down with the checker, _Grayscale: on_, so a
  gray canvas is explained at a glance. A raised button while off was
  built first and taken out: it stood out of a bar of sunken readouts for
  a state that needs no attention. A caption in the quieter grey and a
  checkbox were mocked up too. The two words are stacked in one grid
  cell, so the readout is the same width either way.
- **The character magnifier.** Mocked up in _Character Magnifier_
  (https://claude.ai/artifact/UbXRCdaRWYowdCpcpxsJHn). Hovering the status
  bar's character shows it large on a raised card over the bar, with its
  Unicode name and code point, at once and in place of the tooltip, which
  made a wait of every look. The cell is drawn by the canvas's own
  metrics and routines (`CharacterMagnifier`), scaled to fill the well
  and dotted at its edges, so where a rule meets the next cell or how far
  a block reaches can be seen: the loupe's idea, on the card's layout. It
  is always black on white, since the brush's colours can all but hide
  the shape the magnifier is there to show. The block and column count
  under the name were mocked up and left out.
- **The hotkey bar, settled.** Reviewed in two pages, _Hotkey Bar, Third
  Pass_ (https://claude.ai/artifact/BgEaMbjcJAhY46HzmH85iE) and _Hotkeys
  in Detail_ (https://claude.ai/artifact/6QTFzZYwccenYzoSqt8LRb). The set
  leads the bar as the Colors panel's Theme row does: a _Hotkeys_ caption,
  the list and _Edit…_, then the keys past a rule, with any room left
  over at the bar's end. The set used to trail the keys at the right,
  where it sat wherever the keys stopped. Centring the keys in the room
  left to them was built and taken out: with the set before them, the
  middle of that room is past the window's, so they read as off-centre. The three dots went with their menu: they
  opened a menu here and a window from the Theme and Font rows, and a word
  opens a window everywhere now. Each key's character sits in a thin
  sunken white cell one column wide, two for a wide character, so a half
  block shows which half it fills and an emoji shows it takes two; the
  glyph stayed at 15px, since 19px in a cell ran two pixels into the key's
  bevel. The status bar's character field takes the same bevel and is
  exactly the character's columns, with no margin of its own either
  side, inside its status cell, which always keeps room for two columns
  so it does not shift. Where the document has the app fill the
  cell for block elements and shades, the key, the editor's field and
  the status bar draw the block as the canvas does (`CellGlyph`, the
  renderer's rectangles and shade dots as an SVG filling the cell), so a
  key shows what it will draw rather than the font's guess at it; in
  the editor the drawing lies over the field, whose own text is made
  clear while the caret and a paste still work. An unbound key shows
  the status bar's dash. A rebound built-in set is no longer marked
  _· edited_ in either list: its edits are simply kept, Reset is enabled
  while they differ from the shipped keys, and a saved set has no
  shipped keys to differ from, so the mark fell on one kind of entry
  only. A click on a key picks its character as a click
  in the Characters panel does (`chooseBrushChar`); it used to type in
  the Text tool and load the brush elsewhere, and so appeared to do
  nothing with the eraser in hand. The F-key itself still types. A
  right-click menu came back, _Bind “x”_ and _Clear F3_ with Shift-click
  and Alt-click named beside them: it was taken out once for repeating
  the modifiers, and that repetition is what makes them findable. The
  tooltip is the panel's name and code point, then the instructions. A
  key holds one character, never a run; the model's string bindings and
  the ellipsis label went. New, Clone, Rename, Reset and Delete left their
  five dialogs for the Hotkey Editor, in the Theme Editor's shape: names
  alone in the list, the chosen set's keys as a table on the chrome, the
  key's name, a field holding its character and the character's Unicode
  name and code point, since most of these characters are not on a
  keyboard and a field takes a paste. Keycaps in a well, fields in the
  keys' arrangement and keycaps with a field inside were drawn and set
  aside. New starts blank, and _Save As…_ saves the chosen set's keys as
  a set of your own, as the Theme Editor's does: that is how a built-in
  set, which can be changed in place but never itself saved, is kept.
  Saving one as your own moves its edits into the copy and leaves it as
  it ships. The word stayed _hotkey set_, after Keymap and Character set
  were weighed: the ANSI editors' own word, kept in prose and dialog
  titles and off the bar, where _Hotkeys_ names the keys.

- **The View menu sorted.** It had grown to sixteen rows in four groups
  that sorted by nothing: eight switches of three kinds in one run,
  Sidebar alone, then two settings. Now three groups: zoom, as before;
  what is drawn on the sheet, in the tool column's order first (Grid,
  Guides, Reference Image) then Splines and Layer Mask, with Grayscale
  last as the one that changes how all of it draws; and the two floating
  windows, Preview and Character Lookup. _Text Cursor_ and _Animate
  Blinking_ went: both are on the General tab of Settings, and a
  preference reached from two places is one more place to keep in step.
  _Sidebar_ went too, and its Cmd+. with it: the switch ends the options
  bar, always on screen in the same place, and the sidebar is collapsed
  once a session rather than flipped while drawing, so neither a row
  nor a key earned its place. The Edit menu's _Emoji & Symbols_ is no
  longer the template's: AppKit adds the same palette under the same key
  to any menu named Edit when an app has not, so the row is the system's
  now. It also adds Writing Tools and AutoFill there, which no setting
  keeps out, and Start Dictation, which the
  `NSDisabledDictationMenuItem` user default does; the main process sets
  it before the menu is first built, since there is nothing here to
  dictate into. Checked in the running app through System Events: Edit
  ends Writing Tools, AutoFill, Emoji & Symbols, and View ends with the
  system's Enter Full Screen. The first check showed neither the palette
  nor the full-screen row, because the dev shell's defaults domain
  (`com.github.Electron`) still held `NSDisabledCharacterPaletteMenuItem`
  and `NSFullScreenMenuItemEverywhere` from earlier attempts; a user
  default set with `setUserDefault` outlives the code that set it, and
  the packaged app's domain (`art.asciiplates.editor`) never had them.
  Both were deleted from the dev domain. Weighed in _View Menu Review_
  (https://claude.ai/artifact/Exjx9D3zWsABWvExL7aiQH) against moving
  the windows to a Window menu, which is the more Mac-native shape but
  needs one built by hand on both builds and a rule for which windows
  live there, and against a Photoshop-style Show submenu, which would
  shorten the menu by hiding its most used rows.
- **No rule before the sidebar's switch.** It was an ordinary zone rule,
  since the sidebar's seam moves with its width and a rule cannot stay
  on it, and so it stood just off the seam where the one on the left
  stands on the toolbar's. Close to aligned read as a mistake. The
  switch is set apart by its corner; eight pixels of margin keep clipped
  options from running into it when the bar is crowded.
- **The tool column goes in pairs.** Two buttons wide, it now pairs tools
  that belong together: Text and Brush, Erase and Fill, Line and Spline,
  Box and Ellipse, Select and Lasso, Dropper and Reference, Crop and Pan.
  The first four rows are Ctrl+1 to Ctrl+8, so Spline takes the number
  Stamp had and the selection tools stay unnumbered, as before.
- **The Stamp tool is gone.** It put the clipboard down wherever it was
  clicked, but it had no way to pick up a source of its own: the block
  had to be selected and copied under another tool first, which made it
  a slower Paste rather than a stamp. Ctrl+V and a drag covers the same
  ground. Its icon, its ghost under the pointer and its place among the
  numbered tools went with it, and the paste mode shows on the two
  selection tools' bar.
- **Web parity, worked through.** The `web-parity` branch had fallen
  319 commits behind; its fixes that still fit were carried to main and
  the rest of the first sweep's list taken up there, one item at a time,
  with what main had added since tried in Chrome, Firefox and WebKit.
  Every item is fixed, settled as by design, or left as a known
  difference: the record is [web-issues.md](web-issues.md), the tracker
  https://claude.ai/artifact/T2nqjxAVRyVXRDgvyX2WPZ, and what the
  browser version does differently is in the user guide under
  [In a browser](user-guide.md#in-a-browser). Left to try by hand:
  saving in Chrome, Safari's face, real drops and pastes, input
  methods, the trackpad in Safari, and other platforms.
- **The Document panel is the Font panel.** It had become the font and
  two size fields, and the size is set three other ways already: a crop,
  the size in the status bar, and Canvas Size in the Document menu. The
  fields went and the panel is named for what is left. Under the family,
  the settings are two groups rather than one headed Font, which would
  only repeat the title: Metrics (size, letter spacing, line height) and
  Characters (ambiguous width, block drawing). The Document menu keeps its name, since it still holds the size and the
  frame.
- **A crop keeps the frame's margin, as a resize does.** Room added on a
  side used to be added to the margin too, so the border stayed where it
  was over the art and the new ground sat outside it; a crop into the
  margin took the cut off it. The margin now stays as set whichever way
  the edges move, clamped only when the canvas gets too small to hold it.
- **The sidebar's switch is icon only, a slot's width.** The word
  Sidebar was a label for the thing standing directly under the button --
  expanded, the panels; collapsed, slots carrying their own names -- as
  the tool icon on the bar's other end had been. The button is 22px with
  the slots' two pixels to the window's edge, so collapsed it stands
  exactly over the slot column, the right end's answer to the name over
  the toolbar. Not a mirror: the sidebar's seam moves with its width, so
  the rule before the switch stays an ordinary zone rule. A screen
  reader still hears Sidebar.
- **The options bar's name stands against the first rule.** The tool's
  name is right-aligned in its fixed cell, and the icon that sat beside
  it is gone: it was a smaller copy of the toolbar button latched an inch
  below. The cell has a 65-pixel floor that lands the rule on the
  toolbar's seam, so the name reads as a header over the tool column,
  the options start where the canvas does, and the slack a short name
  leaves sits in the window's corner rather than between the label and
  its controls. Four treatments were tried on the live chrome -- the old
  bar, this one, Photoshop's bare icon chip, and no label at all
  (https://claude.ai/artifact/1CufwpdD1QD59KzBBKKftr); the unnamed ones
  lose the word that keeps the one-height bar from standing empty under
  Pan.
- **A double-click on the Pan tool fits the canvas to the window**, as
  one on Photoshop's Hand tool does. AutoCAD's double-click of the wheel
  was considered and left out.
- **About, tidied, and the same on the Mac.** The name under the icon
  goes without its fish, since the icon is the fish, and the brand guide
  now says to use one or the other. Each thing is on a line of its own, in
  groups a blank line apart: the name and version, the tagline, the
  repository, then the license over the copyright, where the copyright
  and the license had shared a line with a dot between. On a Mac the
  application menu's About now opens this dialog rather than the system's
  panel, which set its strings in three sizes and two typefaces, put the
  tagline in small grey under the copyright, and could not link the
  repository.
- **The Themes window is the Theme Editor.** In the Colors menu
  _Themes…_ sat under _Theme_, two labels a letter apart doing different
  things: one picks a theme, the other opens a window. The window and its
  menu item are now _Theme Editor_, which also agrees with the _Edit…_
  button that opens it from the Colors panel and reads as the Font
  Browser does.
- **The crop wash lands on whole pixels.** The shade over what a crop
  cuts away was drawn at fractional positions while the paper and the
  cells under it are snapped to device pixels, or to the dot grid where
  the app draws the shades. Where the bands met, at the frame's top and
  bottom, their two soft edges let a thin light seam through, and at the
  canvas's right and bottom the wash fell short of the paper and left a
  light strip. It is now snapped as the scene's own fills are.
- **The selection and the crop area are sized on their corners.** Box
  and Ellipse drags already had a size tag on the top-left corner of
  their dashed frame. A marquee or a lasso now carries the same tag while
  it is dragged out (a lasso gives the box it spans), and the crop area
  carries it for as long as the tool is in hand, lifted clear of the
  corner handle. A selection that has been let go has no tag: the size
  matters while it is being chosen, and a standing tag would sit over
  the art. The status bar's size cell, shared by the selection and the
  crop area, is gone; the size is now where the eye already is, and the
  options bar still gives the crop area's in cols and rows.
- **Save writes the file in place in Chromium, and is Download elsewhere.**
  The browser build could only hand a document over as a download, so
  every Save was a new file in Downloads and there was nothing to
  revert to. Where the browser has the File System Access API's pickers
  -- Chrome, Edge and the rest of Chromium -- Open and Save As use the
  system's dialogs and keep the file handle, Save writes over it, asking
  for write permission once for a file chosen in Open, and Revert to
  Saved reads it back after asking in the native alert's words. A
  dropped `.plate` brings its handle too, asked for during the drop. An
  import or New lets the handle go, so Save never writes a plate over a
  `.txt`. The handle lasts the page's life only. Firefox and Safari have
  no pickers, and there Save and Save As did the same thing under two
  names, so the File menu has one item, _Download_, and the
  unsaved-changes dialog's button says Download too.
- **Cmd+V pastes without the browser asking.** Paste read the clipboard
  through `navigator.clipboard`, which a browser guards: Chrome asked for
  permission the first time, Firefox and Safari put up a Paste button for
  anything from another app, and a copied picture, read a second time to
  become the reference image, could ask twice. Cmd+V is now left to the
  browser, whose paste event carries the clipboard's text with no
  question, since the press was the person's own; the canvas's hidden
  entry field holds the focus, so the event comes in Safari too, and is
  cancelled so the text is not typed into it as well. Edit ▸ Paste is
  not a paste the browser can see, so it still asks the clipboard, and
  may still prompt. Pasting a picture as the reference image is gone, in
  both builds; dropping one or Open Reference Image does it. Colors still
  survive a copy between windows: they never go through the system
  clipboard, but sit in the internal copy the windows share, and the
  pasted text says whether that copy is the one in hand.
- **Safari draws the default in SF Mono.** A plate in the generic
  `monospace` is drawn in whatever face the browser gives it, and
  Safari's is Courier, a thin typewriter face, where Chrome and Firefox
  on a Mac give Menlo. In WebKit -- Safari, and every browser on iOS --
  the default is drawn as `ui-monospace, monospace` now, and Safari's
  `ui-monospace` is SF Mono. Elsewhere it stays `monospace`: Chromium
  (the desktop app included) and Firefox pass over the keyword today, but
  if they come to know it, the face they draw should not change under the
  plate unasked. WebKit is told by its user agent, which names WebKit and
  Safari and, unlike Chromium's, not Chrome. The rest of H2 was settled as by design: plates
  may look different from one system to another, as emoji already do,
  and a browser that will not list fonts is not worked around, by
  measuring a list of likely ones or otherwise; the desktop app is for
  choosing a font.
- **The browser's menu bar is the desktop's menu.** It was written by
  hand, apart from the native menu, with no submenus, so it flattened
  Paste Mode, Text Cursor, Zoom Level and the mask commands into long
  groups and left the theme list out altogether. It now draws the same
  template as the native menu (`electron/menu.ts`, with `web: true`
  leaving out what a browser cannot do) and runs the same commands, with
  submenus one level deep, opened by the pointer or by Right and closed
  by Left or Esc. Radio choices take a dot, switches a tick. What the web
  bar greyed out and the native menu did not -- Deselect and Crop with no
  selection, Delete Layer with one layer, Move and Merge at the ends, the
  mask's commands with no mask -- the native menu now greys out too, and
  Undo and Redo with nothing to take back, which it had left on so the
  key would reach the editor. A text field with the focus keeps them on,
  for its own typing: a greyed native item's key is never sent, so the
  menu is told whenever the focus moves in or out of one. The
  Zoom Level items lost the tick the web bar gave them; the status bar
  says the level.
- **The browser version moves the shortcuts browsers keep.** Cmd+N and
  Cmd+Shift+N open windows in every browser, Cmd+E one in Chromium,
  Cmd+Shift+P a private window in Firefox, and Safari keeps Cmd+1 to
  Cmd+9, Cmd+, and Cmd+O, so in a browser those never reached the app
  and the menu showed keys that did nothing. Found with a test page
  (https://claude.ai/artifact/ALCer1tS6Woab7qp7LPcrn) run in Brave, and
  the first sweep's table. The web build now does what VS Code's does:
  the desktop keys stay, and the browser gets one set for every browser,
  the same keys with Alt added, shown in its menu and tooltips. A moved
  key the browser does pass on still works. Zoom is left to the browser,
  since the canvas zooms with the wheel and a pinch, and the page zoom
  is the browser's to keep. The table is `src/ui/webKeys.ts`; with Alt
  held, a key is read by its place, since a Mac's Option turns N into a
  dead key and 1 into ¡.
- **The window can be 780 wide.** The minimum was 940, from when the
  hotkey bar ran into the Hotkey Set box below it. Measured since, the
  keys shrink to fit down to about 710, the longest tool's options line
  (Box and Ellipse) needs about 720, and the largest dialogs, 720 wide
  plus their margin, about 770, so both the desktop window and the
  browser page now stop at 780. A browser tab narrower than that scrolls,
  with the browser's own scrollbars: the chrome's bevelled bar is for
  what scrolls inside the app, not the page.
- **Chrome asks about fonts only when asked to.** Settings mounts from a
  click, and Chrome lets anything a click set going put a prompt up, so
  opening Settings asked for permission to use local fonts; so did
  choosing a family, which reads the new font's characters. The fonts are
  now read unprompted only where nobody would be asked: on the desktop,
  or once the site has been allowed. Only a fresh reading may prompt,
  which comes from Refresh or from opening the Font Browser, whose point
  is the list. The browser's lists also head with the system's face, named
  _Monospace (system)_ as Settings already named it, rather than the
  bare keyword or the default for new documents.
- **The web build's first fixes, carried to main.** A sweep of the
  browser build in Chrome, Firefox and Safari found where it differs from
  the desktop app ([web-issues.md](web-issues.md)). The fixes made on the
  `web-parity` branch that still fit main were carried over once the
  branch fell behind. Safari's left ruler is stretched to its track with
  its size contained, since Safari does not resolve a percentage height
  there and the ruler kept the height it was once drawn at. Safari's
  dropdowns are square, and Character Lookup's results no longer show the
  horizontal bar Safari gave an empty grid's gaps. The browser's menu bar
  leaves out Revert to Saved, which needs a file on disk. The page keeps
  the desktop window's 940 by 620 minimum and scrolls below it. The
  canvas's wheel handler is bound natively and cancels every event,
  because React binds `onWheel` passive and a pinch zoomed the whole page
  while a sideways swipe went Back. Firefox loses its permanent spin
  buttons and takes the chrome's scrollbar colours. With no font file to
  read, the Characters panel now shows only what something can draw,
  where it had counted every character as the font's own and listed tofu.
- **The checker shows on black paper.** The checker's second tone was
  the paper moved 6% of the way to black or white in sRGB: `#f0f0f0` on
  white, which reads, and `#0f0f0f` on black, which does not, since eyes
  and screens separate dark greys far worse than light ones. The tone is
  now whatever has a contrast ratio of 1.2 with the paper, mixed in
  linear light so a tinted paper keeps its hue: `#191919` on black,
  `#eaeaea` on white. It turns from lighter to darker where white and
  black give the paper equal contrast, so a mid grey now gets a lighter
  checker. The options were compared at
  https://claude.ai/artifact/A8pJu51a5FQQWPoEKB87Gm.
- **The block cursor lights a half block whole.** The block cursor fills
  the cell in a colour far from its background and knocks the glyph out
  of it in the background's colour. Over a `▀` that knocked-out glyph is
  the top half of the cell, so only the bottom half lit and the cursor
  read as half a cell tall (over a `█`, as nothing lit at all). A block
  or shade's ink is now drawn in the cursor colour taken from that ink,
  so every part of the cell turns to a colour far from its own. Text
  keeps the knockout, which is the most legible way to show a letter.
- **Automation fills the gaps a long session found.** A tour of the app
  driven entirely through `plates` (seven Christmas scenes, from a
  shaded ANSI village to a true-colour snowman traced from a reference
  image) kept writing the same workarounds, and each became part of the
  bridge. `layer()` makes a new layer on top, where a new piece of art
  goes, rather than above whichever layer was active. `shape()` draws a
  box or an ellipse that fits a rectangle exactly, since the Ellipse tool
  drags from the centre through a point on the curve and could not be
  aimed. `shown()` says what a cell looks like with transparency settled,
  half by half, so a `▀` laid over a dither can match what shows under
  it. `rgb`, `hex`, `mix` and `gradient` do colour arithmetic over slots
  and direct colours alike, and `await reference()` reads the reference
  image's colours by cell, decoded in the page. `edit` takes
  `clip: "frame"`, and a run says when it wrote outside the frame's
  inside. `plates group --since CHECKPOINT` folds several runs into one
  undo step, and refuses when the person took a step of their own in
  between. A run leaves Recent characters alone; a resize no longer hides
  the count of cells changed; `state` gives the default colours as hex;
  and a picture or export may overwrite a file in a temporary folder,
  where it was the command's own. None of it changes how the app itself
  behaves. Two recipes use the new helpers: `gradient.ts` and
  `trace-reference.ts`.

- **Claude Code can drive the app.** With _Allow control from Claude
  Code_ on in Settings, the app listens on a socket in its data folder,
  and the `plates` command sends it one request a run: read the state,
  read the canvas as ruled text or as a picture, or run a script against
  the window's own store. A skill in `.claude/skills/ascii-plates` tells
  Claude how. The design, and the three other ways in that were weighed
  against it, is [design/agent-bridge.md](design/agent-bridge.md).

  A script was chosen over a list of typed commands because the store
  already has some 190 methods that the menus and keys call, and a
  script reaches all of them through one handler. What it costs is that
  recipes name store methods, so they are typechecked with the code.

  Every run is one undo step named for the instruction, _Claude: Dither
  bottom half_, however many things the script did. The history has a
  new kind of entry for that, a group, since sixteen palette slots set
  one at a time were sixteen undos. A script that throws is undone and
  dropped, so nothing half done is left.

  What Undo cannot bring back is handled in two ways. Preferences are
  copied before a script changes them and `plates prefs restore` puts
  them back. Replacing the document, closing a window with unsaved
  changes and writing over a file are refused without
  `--allow-destructive`, which the skill tells Claude to use only after
  asking.

  Things built for a reader with no eyes and no pointer: `view` numbers
  every row and column, since counting along a row is what a model gets
  wrong; `png --editor` draws the splines, the selection, the reference
  image and numbered margins, all of which the export leaves out; a run
  can paint on a layer without making it the active one; a dry run says
  what would change; and what a run changed is outlined on the canvas
  for a moment, since no pointer was there to show where.

  The page has no new channel to the host. The main process runs one
  line of script in the window to ask it, so the preload bridge gained
  the Settings switch and nothing else. With `--file`, `plates` answers
  for a document that is not open, from the file itself, and keeps a
  `.bak` beside it, as there is no Undo there.

- **Every panel has a slot, and the sidebar's switch is on the options
  bar.** The sidebar had grown by additions: a band of its own at the
  options bar's height, a push button on it that said _Collapse_ at one
  width and was two chevrons at the other, names on the collapsed strip
  that were a different control from the panels they stood for, and a
  floating panel that left no trace in the expanded sidebar. Now the
  options bar runs the window's width and ends with a latching _Sidebar_
  switch, the same size in the same place at both widths, and the band
  is gone. The sidebar is five slots in a fixed order: a docked panel is
  its own slot, and otherwise the slot is a button with the panel's
  name, raised while the panel is behind it and sunken while it floats.
  A click or a drag on a raised slot floats the panel; a press on a
  sunken one docks it. The float button now puts the panel beside the
  sidebar, where a slot does, in place of ten pixels up and left. The
  words are down to one pair for each move: collapse and expand, float
  and dock, fold and open. View > _Sidebar_ and `Ctrl`/`Cmd+.` flip the
  switch (`Cmd+B` is Bold and `Cmd+\` is Layer Mask), and the arrow
  keys go between slots. Each slot is still its own tab stop, since each
  panel draws its own. The rules are in
  [style/chrome.md](style/chrome.md); the proposal is _Sidebar Slots_
  (https://claude.ai/artifact/HHJrF2hTADfV6sk7wu8uvk).
- **A window opens with the sidebar collapsed.** Every launch, and every
  new window, now starts with the strip of names in place of the 289
  pixel sidebar, so the canvas has the room until a panel is asked for.
  It is still never saved: expanding it lasts as long as the window.
- **A click on the zoom fits.** The zoom readout in the status bar was
  a double-click for Fit to Window, which nothing about it suggested. It
  is now a button, as the canvas size is: one click fits, and it is drawn
  pressed while held.
- **The sidebar collapses to a strip of names.** The sidebar took 289
  pixels at every window size, a fifth of a 13-inch laptop's window. The
  double chevron at its top right collapses it to a strip of the docked
  panels' names, turned on their side to read down, as on a right-hand
  edge. Each name is a switch: it floats its panel beside the strip,
  level with the name, as its float button would, stays pressed in while
  the panel is out, and docks it when pressed again. The
  first build opened the panel over the canvas until a press elsewhere
  shut it, while it stayed docked; that was a third state between docked
  and floating, and a panel worth opening is one worth floating. Icons were the first proposal, as Photoshop,
  VS Code and JetBrains' new UI draw their strips, and rotated names were
  chosen over them: there are only five, and a name needs no learning.
  The worked-through design, with screenshots of each round, is _Collapsible
  Panel Column_ (https://claude.ai/artifact/He6GMmjdHjnhUpdeVpjJVr).

  The button was tried in four places: the top of the sidebar, the end
  of the options bar, a tab on the sidebar's edge, and the end of the
  status bar. The top won because it stays in the window's top-right
  corner whether the sidebar is open or not, so a second press undoes
  the first. On its own there it was a row holding a button, so the row
  became a band the options bar's height, with no etched foot. The band
  first held the sidebar's name beside the button: _Sidebar:_ in grey as
  an options-bar caption, then without the colon, then in black. It went
  in favour of a word on the button itself, _Collapse_ before the
  chevrons, which says what pressing does rather than naming what it
  acts on. _Collapse sidebar_ was tried and cut back: where the button
  sits says what it collapses, and its tooltip says it in full. _Panels_ was weighed and dropped for the name: it names what
  is in the sidebar, not what collapses, and the dock button's tooltips
  already said sidebar. A caption over the column, bold caps, a
  title-bar-style rule and a row of Fold all, Open all and Dock all were
  the other bands drawn.

  It never collapses by itself, it is never saved, and it does not
  animate. An earlier pass kept the drawing centred by moving the view
  half the sidebar's width; resizing the window does not do that, so
  collapsing does not either.

  A panel held over the sidebar now outlines the whole sidebar over a
  light wash, as a file held over the window is shown, in place of the
  line marking where it would land. With the order fixed there is
  nothing to aim at, and the line fell under the panel in hand nearly
  every time. A gap opening at the panel's place, a label, and the line
  with the outline were also drawn.

  Still open: a menu item and a key, and arrow keys between the names.

- **The panel column keeps its order.** Dropping a panel on the column
  put it back at the height it was let go, which was the only way to
  reorder the column. It was a fringe use, and floating already arranges
  panels wherever the work wants them. A drop anywhere on the column now
  docks the panel in its own place, as the dock button does, and the line
  marks that place. The stored order is gone from the preferences, and
  the column draws in the order `PANEL_IDS` gives.

- **The PNG export says it will animate.** A canvas with blinking cells
  exported as an animated PNG with nothing in the menu to say so: the
  status bar's ", animated" came after the file was written. Now the PNG
  items read _Animated PNG 2×…_ while something visible blinks, and the
  status message still says so afterwards (_Exported animated
  neon.png_). Four ways were drawn up in _Blink
  Export Options_ (https://claude.ai/artifact/RTWPhjgZmPRnVWyqujQdA1):
  labels alone, a second set of Animated items, a switch for a still
  beside the scales, and an _Export Image_ dialog with a preview. The
  switch was built and taken out again: an option to export a still was
  not wanted. A dialog is the place for it if PNG export gains settings.

- **Refresh is back beside the font list.** With _Browse…_ moved to a
  row of its own, the Document panel's family list has room for the
  refresh icon again, so the list can be read again without opening the
  Fonts window. It is left out where the browser cannot list fonts.

- **Double-click the zoom to fit, and the Pan tool loses Reset.** A
  double-click on the zoom readout in the status bar is Fit to Window,
  as a double-click on the Hand tool is in Photoshop. The Pan tool's
  _Reset_ was the same command under another name, and the only thing
  on its options bar; Fit to Window stays in the View menu and on
  `Cmd+9`. The readout stays a readout rather than a button, since a
  single click on it does nothing.

- **Blocks and shades are drawn by the app, on one grid of dots.** A
  document setting, _Block drawing_, beside the other font settings and
  in Settings ▸ New Documents: _Built-in_ (the default) or _Use font_. The wording took three passes in _Blocks Setting Copy_
  (https://claude.ai/artifact/ETSHGhG95Yh6KeYqP2cUqe). The first,
  _Blocks and shades_ with a sentence for each choice, was cut off in
  its row. The terminals' own _Built-in glyphs_, on or off, was tried
  with box drawing and other shapes in mind, and dropped: the setting is
  about block elements for now, and On and Off said too little. The
  tooltip calls it an override of the font's glyphs, and it and the one
  on Ambiguous width lost their examples. It is `FontSpec.blocks`, saved with the
  font, and the format is version 10. This ends the stopgap below
  (_Block elements are left to the font, for now_): the module switch is
  gone and the geometry carries the choice, as `CellGeometry.dot`, so
  two windows can differ.

  The shades were the hard part, worked out over four rounds in _Shade
  Patterns_ (https://claude.ai/artifact/9LUyU4YvSEM9vN29pza7wN). A
  bitmap font's shades look right because every dot is one square of a
  grid the whole screen shares and a cell is a whole number of them. A
  cell here is 9.63 px wide, so something gives by a pixel, and each
  rejected candidate gave the wrong thing: a flat tint gave up the
  texture (what Alacritty, WezTerm, Ghostty and VTE do; kitty and
  Windows Terminal draw patterns); a dither of single device pixels was
  too fine on a 2x screen; a pattern cut at the cell edge left slivers;
  dots with the fraction pushed into the gaps stopped touching, so the
  weights were wrong; a pattern fitted to the cell and antialiased was
  soft and banded. What was built gives up the cell edge instead:

  - _One grid of dots for the document._ A dot is a square a whole
    number of device pixels on a side, the cell width over eight,
    rounded (`dotSize` in `src/render/blocks.ts`), counted from the
    plate's corner so panning moves the dots with the art.
  - _Every cell edge goes to that grid._ `snapSpan` in
    `src/render/renderer.ts` rounds to whole dots where it rounded to
    device pixels, so backgrounds, blocks, shades, the cursor, the grid
    lines and the selection all end on the same lines, at most half a
    dot from where the font's cell ends. A cell is nine dots wide or
    ten, turn about, which on a 2x screen at 100% is what a 1x screen
    always showed. Text is not moved.
  - _The patterns are the VGA font's,_ from memory: one dot in four,
    staggered; a checkerboard; the first inverted. Dots touch, so the
    weights are exactly 25, 50 and 75%.
  - _A part of a block is measured from the edge it touches,_ so an
    eighth is the same number of dots thick in every row; the middle is
    always counted from the near edge so two halves meet.
  - _A shade is copied from a small picture of its pattern,_ kept per
    shade, colour and dot size. Filled a dot at a time, a screen of
    8,000 shades took 200 ms against 10 for text; a canvas pattern fill
    was slower still (1.6 s); copied, it is about 40. The dot-by-dot
    fill remains, is what the tests record, and was checked pixel for
    pixel against the copy at four ratio and zoom pairs.

  Left as they were: the picker and the Fonts window's list strip set
  shades as text, so they show the font's own. The dot only grows a
  whole pixel at a time, so the number across a cell drifts between
  about 6 and 10 as the zoom changes.

- **The Themes and Fonts windows open from a word.** The three dots
  at the end of the theme and font lists are _Edit…_ and _Browse…_ now.
  The same dots open a menu on the hotkey bar, and one mark was doing
  two things: a user who learned them there expected a menu from the
  theme row and got a window. The dots have two lineages, the Win32
  Browse button that opens the editor for the field beside it and the
  modern overflow menu, and the app used both. Weighed in _The Dots
  Button_ (https://claude.ai/artifact/86z5CCb1mEYFaAZ8qiQP4A): dots
  everywhere, a gear for the hotkey menu with the dots kept for the
  windows, every dots button a menu (a one-item menu for Fonts), a word,
  and a window glyph. The word is the clearest and costs the list about
  40 to 60px, which is what it was turned down for before (_The Themes
  Button_, above); tried now to see it in place, with the gear the
  runner-up. The dots mean a menu alone, so the tooltips stay and the
  spoken names are the words on the buttons. _Browse…_ then went onto
  a row of its own under the family list, full width as Reset is under
  the box, so the list keeps the whole row for a long name; weighed
  against beside the list, flush right below it, a labelled list, and
  a seat beside Reset in _The Browse Row_
  (https://claude.ai/artifact/VsxSuveWYUZjRfWen697KA).

- **The lookup button is a squiggle.** The reading glass at the end of
  the picker's search row was the tools' pixel art: large for the row, the
  only shaded drawing in the sidebar, and beside a search field a glass
  says "run the search". It is a freehand mark now, the kind the lookup's
  pad takes, in the hairline of the eye and the padlock, and the button is
  24px wide as the Layers panel's are. Chosen over two rounds in an
  artifact (_Lookup Icon Variations_,
  https://claude.ai/artifact/9zsnDm6dYrZhdGXBWaxdwJ); the runner-up, a
  viewfinder round a cell, is kept in `icons.alternates.ts` with the glass.

- **Block elements are left to the font, for now.** The app filled them
  as geometry, a full block as the whole cell, so that a wall of them was
  solid on any line height (see _A solid fill is solid_, below). The
  shades were left to the font, being textures, and are about an em tall.
  So on the default line height of 1.2 a full block stood taller than
  the ramp it ends, which the Fonts window's sample put side by side:
  `░▒▓█` with the last one a fifth taller. The blocks are the font's
  again, the same height as the shades, and a line height of 1 is what
  closes them up. This knowingly brings back the stripes through a wall
  of blocks on a taller line and the pale seam between neighbours. It is
  one switch, `setBlocksAsGeometry` in `src/render/blocks.ts`, with the
  table and the drawing behind it kept and still tested, while the right
  behavior is decided. Terminals mostly go the other way: kitty,
  Alacritty, WezTerm, Ghostty and Windows Terminal draw box lines and
  blocks themselves, to the full cell, and several draw the shades too.
  What is not settled here is the shades, which sit low in the cell in
  Menlo even at a line height of 1: its shade glyph runs from 1.3 px
  under the top of a 16 px cell to 1.6 px past the bottom.
- **The Fonts window.** Choosing a font was a list of names, and a name
  says nothing about how a font draws a box or a shade. The window lists
  the installed monospaced fonts, each over a strip in its own face
  (`AaBbCc 123 ░▒▓█`), and shows the selected one three ways: a
  fixed sample, one category of the picker with what the font lacks
  grayed, and the open document. The sample and the document are drawn by
  the canvas renderer, at the document's size, spacing and line height, so
  joins and blocks are as a drawing will have them; the strip is plain
  text and is not. It was worked out over seven rounds in an artifact
  (_Font Browser_, https://claude.ai/artifact/1mPReNtY4KWxfZXGHuziVy).
  What was decided there, and why:
  - _The fonts stay the system's._ Nothing is saved or loaded. A line
    says where fonts come from, and a button opens Font Book, Windows'
    font settings or the fonts folder. Handing a font file to the system
    to install, and previewing one without installing it, were left out:
    the second is the first step of keeping fonts in the app.
  - _Apply Font changes the family only._ The window has no steppers, so
    it is a place to choose a face and not a second place to set the
    font. Like the panel's list, it is not an undo step.
  - _Three dots where Refresh was._ The Themes window's sign in the same
    place, and Fonts… in the Document menu. Refresh is in the window,
    beside the list it refills, and every list is read again when the app
    comes forward (`onFontsRead`), so the panel does not miss its button.
  - _The bars are Box, Blocks, Shapes, Arrows and Symbols._ Each counts
    its whole category in the picker, so a bar never disagrees with the
    Characters tab, at the price of Shapes and Arrows never filling.
    Braille and Legacy Computing were the first choice and were dropped
    after reading every font on one machine: of 80 monospaced families,
    one had any braille and none a single legacy computing character.
    Box and Blocks divided them most.
  - _Zoomed as the canvas is._ The preview had three buttons, 100%, 200%
    and 400%, and scrolled in its well. In use it wanted what the canvas
    has: it opens fitted to the window, Ctrl or Cmd with the wheel or a
    pinch zooms about the pointer, the wheel or a drag pans, and Fit to
    Window puts it back. The view is kept from font to font, so a joint
    looked at closely in one is looked at as closely in the next, and
    each tab starts fitted. Characters has the picker's 2× instead.
  - _A picture's buttons are in its tab._ Fit to Window, Bold, Italic,
    Cell grid and Mark missing sat in a row under all three tabs, and
    most of it was grayed on Characters. Gray in place is the options
    bar's rule, for a line that must not jump; a tab's sheet is swapped
    whole, so its controls go with it. They are at the foot of Sample
    and Canvas. Characters has only its category above the grid and the
    picker's 2× in the corner below, and no bold or italic. The tabs
    run Sample, Canvas, Characters, the two pictures together.
  - _The strip is letters, digits and the shades._ It also had a box
    joint and an arrow. They were dropped in use: the list is for telling
    faces apart at a glance, and lines are judged in the sample, on the
    grid.
  - _Nothing under the tabs comes and goes._ A font's file takes a
    moment to read the first time it is selected, and the bars and the
    Faces line were left out until it had been. For those few frames the
    picture above grew by their height, was fitted again, and shrank
    back: a flicker on every font opened for the first time. The bars
    are always there, empty until there is a count, and the facts are
    always two lines.
  - _Faces, without "imitated"._ The window lists the faces a family has
    and lets the preview be turned bold or italic. Saying that a missing
    one is imitated was cut: the preview already shows what it does to a
    box line.
  - _In a browser, one click._ Chromium turns the font list down until it
    has been allowed, and a prompt needs a click; once allowed it answers
    as the page loads, which the written standard does not promise but
    Chromium 141 does. The click on the three dots is the one that asks,
    so the panel needs no button of its own for it.
  - _"Not installed" is a fourth state word,_ for a document's font this
    machine lacks, in the Fonts window's list. The Document panel's list
    still writes it in parentheses.
    Left for later: the same button in Settings ▸ New Documents, with Apply
    Font setting the default.
- **Box and Ellipse are solid figures.** They were rings of cells, broken
  into pieces as the marching ants on Select and Lasso are, and the two
  pairs were mixed up in use. Each is now a keylined figure in one flat
  tone; the shadow tone along its bottom and right was tried first and
  barely showed at 16px. Picked over three
  rounds in an artifact (_Box and Ellipse Icons_,
  https://claude.ai/artifact/MmkEutwP8PqRLUiz9jZtot): eight mixed ideas,
  then eight outlines and eight solids in the same treatments. The
  outlines were still hollow squares the size of the marquee. The ring
  of cells is kept in `icons.alternates.ts`.
- **Three parked issues dropped.** Importing terminal themes in other
  formats (iTerm2, Alacritty, kitty, Ghostty, Xresources), importing
  Lospec `.hex` and GIMP `.gpl` palettes into Swatches, and a flipped
  canvas are no longer wanted. The theme readers and their tests are
  still in commit e223376; the palette formats were weighed in an
  artifact (https://claude.ai/artifact/G5QHy5UY2ZLxG5QoXMYjbJ), and the
  flipped canvas in another
  (https://claude.ai/artifact/QV6NRkFigiqNdEmRdXJmKn).
- **Built-in stays above Saved.** Putting your own themes and hotkey
  sets first in every list was weighed and turned down: it would move
  every built-in entry down a place with each theme saved, and open the
  Themes window on _No saved themes yet_ on a first run. The five lists
  that mix the two already agreed on the order, the headings and the
  marks; the three places they differ (the native menu's rule for
  headings, the Themes window's empty Saved, and where a theme this
  machine lacks is listed) each have a reason, and the rule is now in
  [copy.md](style/copy.md) so a new list follows it. Weighed in an
  artifact (_Saved Above Built-in_,
  https://claude.ai/artifact/BAdkrcSyGveLDQa2idLBj6).
- **One way to mark what changed.** A name is followed by one word per
  state, after a middle dot: _edited_, _not saved_ and _in use_, as in
  _Ink · edited · in use_. The Colors panel's theme menu, the Colors
  menu's Theme submenu and the hotkey set menu said _Ink\*_ with a
  _(modified)_ tooltip, and the Themes window said _active_ and _Blue
  (edited)_. The middle dot is the only form that carries two states, it
  reads as plain text in a native menu, and the Preview window's title
  already used it. _Edited_ over _modified_, being plainer and already in
  the Themes window; _in use_ over _active_, which sits badly beside a
  selected row. The asterisk is kept for one thing, an unsaved document in
  the window title, where every platform puts it. The tooltips that only
  repeated the menu's word went. `marked` and `spoken` in
  `src/core/marks.ts` build the two forms, and the rule is in
  [copy.md](style/copy.md). Weighed in an artifact (_Marking What
  Changed_, https://claude.ai/artifact/ApHmPacBJhuCZBpEXyfEbc).
- **A list row's focus ring shows on the navy.** Arrowing through the
  Themes window's list drew a dotted line along the foot of the chosen
  theme's color strip: a button's ring, dark and 4px in, met the strip
  there, the row's padding being 4px too, and the rest of it was lost on
  the navy. A theme row and a layer's name now have the ring Windows 3.1
  gave a list, dotted round the whole row just inside its edge, white on
  the chosen row.
- **Themes and the active layer in the menu bar.** A Colors menu, between
  Layer and View and named for the panel it pairs with as Document and
  Layer are, has _Theme_, a submenu of radios listed as the panel's list
  is, and _Themes…_. Only those two: a command reaches the menu bar when
  it makes sense without the panel or window in view, and saving,
  resetting, importing and exporting a theme are done in the Themes
  window on the theme in front of you, as Swap and Default on
  Transparent are done in the panel where the brush colors are seen to
  change. The browser's menu bar has no submenus, so its Colors menu has
  _Themes…_ alone. The saved themes come and go, so a theme is chosen
  with `theme:` and its id rather than a command listed ahead of time,
  and not while a dialog is open, as Undo is not. The Themes window's
  open state moved from the Colors panel into the store, so the menu can
  open it and folding the panel no longer closes it. The Layer menu
  gained _Rename Layer…_, which asks in a dialog since a folded panel has
  no field to rename in, and shows no F2, the function keys being the
  character hotkeys; _Show Layer_, the active layer's eye; and _Use
  Mask_ at the foot of the Mask submenu. The hotkey sets stay on their
  bar, which is always on screen. Weighed in an artifact (_Menu Bar
  Reach_, https://claude.ai/artifact/As4FjdgFMqw6VTT2etyVZd).
- **A second sweep over the chrome.** The windows added since the style
  guide was written (Settings, Character Lookup, the Cut dialog, the
  manage menus, the Themes window) were checked against it and against
  each other (_Chrome Sweep, Second Pass_,
  https://claude.ai/artifact/HPpV4ctgrRWkgHSnSTCrYF). The window-sized
  dialogs' OK and Cancel had four sizes and spacings and now share
  `.modal-actions-end`. The Themes window had a rule over its footer to
  part it from the row of Save, Rename and the rest; that row moved into
  the group box, whose foot now does the parting. Every dialog's submit
  button wears the default button's outline, which only Apply Theme and
  the options bar's Apply had. The small buttons, the hint text, the
  theme list's well and the chosen row of a list each became one rule,
  and the literals and off-scale gaps that had crept in went back to
  the tokens.
- **One tab strip.** Settings drew its own tabs (`.tab-strip`, `.tab` and
  `.tab-sheet`), two pixels taller, with wider padding on the chosen tab
  and a grey line inside each tab's right edge; the Color dialog,
  Character Lookup and the Themes window shared `.tabs` and `.tab-body`.
  All four now draw the Color dialog's through one `TabStrip` component,
  and Settings' own rules are gone. The keys went the other way: only
  Settings had them, one tab stop on the chosen tab and Left and Right
  to open the tab beside it, and now every strip does. Home and End were
  proposed and left out, since no strip has more than three tabs. The
  chosen tab no longer shrinks while it is held down, which the shared
  rules let it do. Compared in an artifact (_One Tab Strip_,
  https://claude.ai/artifact/4NFCzx6Tb7nqpmfr4MhUou).

- **One palette, and a Themes window.** The Colors panel is one grid
  again: the sixteen, with Default (an A in the default pair) and
  Transparent in a ninth column, under the rule the Swatches already
  had, left button for the foreground, right button, Shift-click or
  Shift+Enter for the background. Transparent takes only the background,
  and a left click says so. One grid under that rule was built once and
  undone in the second pass (below): "a rule to remember on every
  click". Two things changed since. The Swatches had brought the rule
  back, so the panel taught two ways to pick a channel. And editing has
  left the panel, which was what made Default hard to fold into one
  grid: one swatch cannot say which channel's default a double-click
  means. Designed in an artifact (_One Palette, Two Channels_,
  https://claude.ai/artifact/8Pb4iRWwTCvqfmXX3FE4vS).

  The theme moved to a window of its own, which closes the issue asking
  for a browser that shows each theme's palette. Its list shows every
  theme with its sixteen and its default pair, and opens on the one the
  document uses, in its place. It previews a theme, on tabs drawn as the
  Color dialog's, as a sample, as the document's own canvas, or as the
  scheme it exports. The sample is a check of the theme rather than a
  picture: the terminal color test, gYw in each normal foreground on
  each normal background, then each color as text and the default text
  on each color, with the four text styles beside them; it was chosen
  from twelve directions and a second round on the two starred (_Theme
  Sample Text_, https://claude.ai/artifact/PbZ7LDLpWtcKN7G89d6xKS), and
  replaces a banner with words of its own. The scheme is called a .json
  color scheme in the app rather than a Windows Terminal one, the format
  being common to many terminals. Any theme can be changed. The
  document's own theme is changed in the document, as the palette always
  was, so a change shows at once and is an undo step. Any other is held
  in the window until it is used, saved or reset, and closing with one
  held asks. The selected theme sits in a group box headed with its
  name. Save saves at once, as Save does elsewhere; Save As… asks for a
  name and saves the colors as a new theme, moving the document to it
  when it was the one in use, as a document's Save As does; Rename… has
  a small dialog of the same shape; the buttons that act on the colors
  (Save, Save As…, Reset) are at the left and the ones that act on the
  theme as a whole (Rename…, Export…, Delete…) at the right; and Import
  adds the theme straight to the list, from a file, a paste anywhere in
  the window or a drop, so its dialog went too. Renaming in place was
  built, first as the legend's own field and then from a pencil beside
  the name, and taken back to the dialog after trying both. A line at
  the box's foot saying edited and in use was tried and dropped as well.
  A theme is marked "· edited" and "· active" after its name in the
  list, rather than with an asterisk. Other marks for in use were tried
  in the mock (a check, a dot, a bold name, a label, an outline, a bar
  down the edge, a section of its own) and the words kept. The palette
  is labelled, the hue over each column and Normal and Bright down the
  side, so the selected color's name is no longer spelled out under it.
  These were chosen in a mock of the whole window built from the app's
  stylesheet (_Themes Window Review_,
  https://claude.ai/artifact/KXKYVpdXYK4aFunEEBgnrD). Import is one
  button for the file, with a line under it naming the other two ways,
  and Copy sits in the corner of the JSON it copies. A row that stood
  for a theme being imported was tried and dropped as one more kind of
  thing in the list. The palette menu that changed Default went with the
  double-click that opened it. Designed over nine rounds in artifacts
  (_The Themes Window_,
  https://claude.ai/artifact/GGufmmMSTjh5Rc9AMGEZzz, and a canvas before
  it, https://claude.ai/artifact/XTKWDcbVeuDdTnfpNRi3He). A Colors menu
  for the theme commands was drawn there too and is waiting.

  The window opens from a button at the end of the theme list with the
  hotkey sets' three dots on it: the same mark in the same place, a
  list of named sets and the way to manage them, square where _Themes…_
  took about 60px from the list. The dots open a menu there and a
  window here; turning these into a menu too, with _Themes…_ first, is
  for when the theme commands reach the menu bar. Weighed against the
  word, a typed ellipsis and a command inside the list in an artifact
  (_The Themes Button_, https://claude.ai/artifact/9kVfrivfUuv1KMNcQXWVgJ).

  The default colors are colors of their own, never a palette slot.
  Terminal schemes keep their foreground and background apart from the
  sixteen, often equal to one of them but never tied to it, and import
  had been quietly tying any default that matched a slot to it: after
  importing Gruvbox, changing Bright White moved the foreground. The
  built-in themes copy their defaults out of the slot they name, and a
  document or saved theme with a slot default reads it as that slot's
  color. Only the topmost dialog answers Escape now, and not while a
  menu in it is open, and the desktop Edit menu's Undo leaves the
  document alone while a dialog is up.

- **Transparent paste sees through typed spaces.** The Text tool keeps
  a typed space as a character, so an underlined run stays unbroken, but
  Transparent skipped only empty cells, so a sentence dragged over another
  covered it at every space. A space with no background that draws
  nothing (no underline, strikethrough or reverse) now counts as blank:
  Transparent leaves what is under it, and Under writes over it.

- **The brush's attributes in the status bar.** The character readout
  drew bold, italic, underline and strikethrough but not blink or
  reverse, so two of the six never showed. It now swaps its colors under
  reverse and blinks on the plate's clock, holding lit when blinking is
  off. A new cell names the attributes in words, a dash for none. It sits last before the
  hint, since it changes width and there only the hint moves for it.
  Picked from five in an artifact (_Attributes in the Status Bar_,
  https://claude.ai/artifact/LMJE8hV6zMqATJHuf6oqR2), which also tried
  the switches' drawings, all six faint, and SGR codes.

- **Attributes are a cell part of their own.** _Affects_ and _Picks_
  gain a fourth toggle, _Attr_, for all six attributes together, and _Ch_
  is now _Char_. Until now the attributes went wherever the character
  went, so there was no way to paint blink over a finished picture or to
  take the attributes off and keep the characters. With _Attr_ alone the
  brush writes its attributes over what is there, the eraser clears
  them and the dropper copies them; with it off, a stroke or typing keeps
  each cell's attributes. Painting replaces the whole set, as a colour is
  replaced, so blink over bold leaves blink; the attribute switches are
  still the way to add one to a selection and keep the rest. On by
  default in all three sets, so nothing changes until it is turned off.
  The rule that one part must stay on went with it: with four parts the
  last pressed toggle refusing a click looked stuck, and under Type it
  could be held down by a Char the bar was not showing. A set with
  nothing on now changes nothing.
  Erasing the character still takes its attributes, and an empty cell
  still holds none, because the grid drops an attribute with no
  character. The icon is the cell split in half, ink and paper, with
  no glyph in it, picked over two rounds in _Affects Attributes_
  (https://claude.ai/artifact/4VAojUTbvsg2oBXcWrpd5N). Before it,
  styles were renamed attributes throughout, the terminal's word for
  them: the code, the guides, and the saved file's field.

- **A shorter bar for Box and Ellipse.** Outline and Fill are words
  alone; their empty and filled boxes went to `icons.alternates.ts`. The
  two shapes lost the Nib shapes and each draws with the nib that
  matches it, at the size set, so an outline is equally thick all round.
  Box takes the square, which keeps its corners where a disc rounded
  them; Ellipse takes the circle, since a square is widest across its
  diagonal and thickened the ring wherever the curve ran at a slant. The nib's shape is still
  shared with the brush, eraser and line, and is only ignored here.
  Under Fill the Size field is greyed rather than hidden, so nothing on
  the bar moves when the style changes. Done to make room for a fourth
  Affects toggle (see the open issue on attributes).

- **Splines have no closed flag.** The Closed path checkbox is gone, and
  so is the flag on every guide, with the wrap it needed in the line, the
  hit test and the undo comparison. A press back on the first point still
  closes a path: it puts a last point exactly on the first and finishes,
  so the ring is just points. A path is taken to be closed when it ends
  where it began, and the two ends then move together and are deleted
  together, so the corner it closed on behaves like any other; deleting
  it leaves the path open. Files saved with a `closed` flag open, and the
  flag is ignored.

- **The hotkey set back after the keys.** The set list and its Manage
  button lead the bar no longer: the keys come first, where the hand
  looks for F1, and the set follows them after the rule, beside them
  rather than across the window, as it did before it moved to the front.

- **A grayscale view, and a flipped preview.** View ▸ Grayscale shows the
  canvas with each color replaced by the gray of the same relative
  luminance, the WCAG weighting of linear sRGB, rather than an average of
  R, G and B, which makes red, green and blue one gray. It is applied
  where colors are resolved, so the art goes gray and the selection, mask
  wash, crop frame and cursor do not. Color emoji are bitmaps, so they get
  a canvas filter for their one draw call. The preview's menu has the
  same switch and two flips, which mirror the picture as an image instead
  of swapping characters for their mirrors; that waits for the mirror
  map. A flipped canvas was left out: every gesture, the rulers and the
  Text tool would have to work in mirror, and the preview already shows
  the mirrored picture. None of these is saved or carried into a new
  launch, and the status bar shows when the canvas is gray, since a gray
  canvas left on looks like a broken theme. Of five ways of showing it
  there, it is latched, as the tool column's view switches are when on,
  so it reads as a switch held down that a click lets up; a plain readout
  was too quiet, an always-present CAPS-style cell spent room on
  something used now and then, and the highlight navy means a selection.
  The view is called Grayscale, the same as the built-in theme; the two
  live in different places, and Grayscale View said View twice in the
  View menu. There is no shortcut: Cmd+Y, which Photoshop and Krita use,
  is Redo here. Report: https://claude.ai/artifact/QV6NRkFigiqNdEmRdXJmKn
  and copy: https://claude.ai/artifact/H7JSKQPXWXs6km8p7maqUw
- **A menu opened by a click lights nothing.** The three-dot menus and
  the preview's menu put the focus on their first item however they were
  opened, so a click showed that item lit as if chosen. Opened by a
  click or a right-click, the menu now holds the focus itself, so the
  arrows and Escape still work and nothing is lit until the pointer or
  an arrow picks an item. Opened by Enter or Space, the first item takes
  the focus as before. A click from the keyboard is told by its count of
  zero, as the canvas's focus handling already tells it.
- **A dialog holds the keyboard.** With a dialog open, a key pressed
  while one of its buttons had the focus, as after Choose File in Import
  Theme, went on to the window's handler and typed into the canvas
  behind it. The handler skipped text fields only. It now stands down
  while any dialog is open (`dialogOpen` in `src/ui/dom.ts`), as the
  dialog's own comment always said it did.
- **Terminal themes in and out.** A plate's palette is sixteen terminal
  colors and a foreground and background, which is all a terminal theme
  is, so the theme menu has _Import Theme…_ and _Export Theme…_, both in
  one format, a Windows Terminal color scheme (`src/core/themeFiles.ts`):
  plain JSON with the colors named, which carries the theme's name and
  is the easiest to copy into any other terminal. The largest collection,
  iTerm2-Color-Schemes, publishes every scheme in it, so one format
  reaches the whole library. Readers for iTerm2, Alacritty, kitty,
  Ghostty and Xresources were built and taken out again before release,
  as more formats than the feature needed and more to test; they are in
  commit e223376 if they are wanted. A foreground or background that is
  exactly one of the sixteen is stored as that slot, as the built-in
  themes have it. A theme must have all sixteen. One scheme per file: a
  settings file with a list of them is refused like anything else that
  does not read, rather than quietly taking one. Comments and trailing
  commas are allowed, so a scheme copied out of settings.json reads.

  The dialog takes a file, a drop or pasted text, since themes are often
  shared as a snippet, and shows the sixteen and the default colors as
  they are read, so a wrong read is seen before anything is saved. It
  opens on the document's own colors written as a scheme, selected so a
  paste replaces it, which shows what a scheme looks like; Import waits
  until that text is replaced or changed. On the desktop Choose File is
  the system's Open dialog, which can name the file type; the browser's
  chooser could only say Custom Files. The name is the theme's own, then
  the file's; a name already taken is
  refused as Save as New Theme refuses it. Importing saves the theme and
  switches the document to it as one undo step, and undo leaves the
  theme saved, as after a save.

  Export's file is the theme's name in lowercase with hyphens. No cursor
  or selection colors are written; the file holds only what the app
  has. The design was reviewed at
  https://claude.ai/artifact/A68kcJwWBmVFkVatVbdyBd. The two Manage
  menus' tooltips became just their names, as a list of verbs after a
  colon broke the copy guide.

- **The keyboard audit is done.** The audit
  (https://claude.ai/artifact/Gnbz5JJ7tWKqjAuWadhjG4) found that nothing
  outside a text field could be reached or pressed from the keyboard. The
  entries below, from "The window's controls work from the keyboard" up,
  are its fixes. Left as they are, by choice: panels are moved only by
  dragging, a floating panel comes last in the tab order, the toolbar is
  25 stops, there is no key to jump between regions, and double-clicks
  and modifier-clicks have no key of their own. Focus is shown by the
  browser's own `:focus-visible` rule, drawn as the chrome's dotted ring;
  the one exception is the canvas, ringed only when the keyboard brings
  the focus there.
- **Tab leaves the canvas.** Tab and Shift+Tab stepped the text cursor
  four columns on the canvas, so the keyboard could reach the canvas but
  not get out of it again. They now move the focus, as everywhere else.
  The canvas's entry field is its one Tab stop; the area round it takes
  the focus from a press and passes it on, and is no longer a stop of its
  own, or Shift+Tab from the field would land straight back on it. The
  ring says when the keyboard brought the focus there, told by whether
  the last thing done was a key or a press, so a click handing the focus
  back is not ringed.
- **The bars are sections.** The tool column, the options bar, the
  hotkeys and the status bar were divs given `role="region"`, which the
  linter rightly flagged: they are `<section>` elements with a name.
- **The last of the keyboard audit's small things.** The canvas is
  ringed with the chrome's dotted line when Tab reaches it, and not when
  it is clicked, since a click already says where the focus is. Its entry
  field was hidden from screen readers while it held the focus, so
  reaching the canvas said nothing; it is now named Canvas. A focused
  swatch has its dotted ring on a light band, as a pressed one has, so
  the ring shows on Black as on White, a pixel lighter so the two can be
  told apart. The footer's message is announced (`role="status"`) and
  the hint beside it is not, or it would be read at every move of the
  pointer. The panels, the tool column, the options bar, the hotkeys and
  the status bar are named regions. The layer list was drawn reversed
  with `column-reverse`, so Tab climbed it from the Background; it is now
  written top of the stack first, as it is drawn, and opens scrolled to
  the top of the stack. A textarea had no focus style of its own and
  showed the system's ring, in the accent colour; it has the dotted one.
- **The menus have their keys.** In the browser's menu bar Enter opened
  a menu but left the focus on its title, so the items were reached only
  by Tab, and Left and Right did nothing. Now Down, Up, Enter or Space on
  a title opens its menu on the first (or, with Up, the last) item; Up
  and Down go round the items, passing over what is disabled, Home and
  End go to the ends, Left and Right go on to the next menu, and Escape
  closes it with the focus back on its title. Left and Right walk the
  closed titles too. While a menu is open its keys are caught on the way
  down, wherever the focus is, so a menu the pointer opened answers the
  arrows as a system menu does, and neither the arrows nor a typed
  letter reach the canvas under it. A menu the pointer opened gives the
  keyboard back to the canvas when it closes; one the keyboard opened
  gives it to the title. The focused item is lit as the hovered one is,
  and with the keyboard in a menu the pointer moves the light, so only
  one item is ever lit. The popup menus -- the three-dot Manage menus,
  the preview's, and the palette Default opens -- already took the focus
  but let the arrows fall through to the canvas; the first two now go
  round their items on Up and Down, and Default's palette moves on all
  four arrows, as the Colors panel does.
- **A grid of swatches or characters is one tab stop.** The Colors panel
  was 42 stops of the window's 125, a stop per swatch, and every
  character drawn in the grid was another. The grid draws only the rows
  in view, so Tab also ran out at the last one drawn and left it. Now
  each channel (its sixteen, its Default, and the background's
  Transparent), the Swatches, and the character grid are one stop each,
  entered on the colour or character in use; the arrows, Home and End
  move inside, and the grid adds Page Up and Page Down. Moving is not
  choosing: Enter or Space picks. The keys are taken even at an edge, so
  they never fall through and move the text cursor. `useRoving` in
  `src/ui/roving.ts` does the colours, finding the row above or below by
  where each control is drawn, so a row of sixteen and the wider Default
  under it are one group. The grid keeps its own, because the character
  a key moves to may not be drawn yet: it scrolls there first and the
  focus follows, and while the brush's character is off the drawn rows
  the grid itself takes the stop and hands it on. A row's headings come
  into view with it on the way up. The toolbar's 25 stops were left as
  they are.
- **Layers are chosen and renamed from the keyboard.** A row became the
  active layer on a press of the pointer, and the name was a button that
  did nothing until double-clicked, so from the keyboard the active layer
  could not be changed or renamed. Pressing the name now chooses the
  layer, with Enter or Space as with a click. F2 renames, as in a file
  list, and so does Enter on the layer already chosen, as in the Finder.
  The field opens with the name selected, so typing replaces it, and the
  focus goes back to the name when the rename ends. `Alt+[` and `Alt+]`
  step to the layer below and above, as in Photoshop, matched by the
  key's place since Option turns a bracket into a quote mark on a Mac.
  The name says it is the active one with `aria-current` rather than
  `aria-pressed`, which would sink it like a pressed button.
- **A dialog holds the keyboard while it is open.** Settings opened with
  the focus left on the canvas, Tab inside a dialog could walk out into
  the window behind it, and closing one left the focus wherever it fell.
  `Modal` now puts the focus on the field marked to take it, or the first
  control in its body, or failing both on itself. It makes everything else
  in the body inert while it is open, and gives the focus back to what
  had it when it opened. That is taken while rendering, since a field
  with autoFocus has already moved the focus by the time an effect runs.
  A dialog opened over another leaves the first inert until it closes.
- **The window's controls work from the keyboard.** The window's key
  handler answered every key not aimed at a text field, so Tab stepped
  the text cursor wherever the focus was, Enter on a focused button moved
  the cursor down a row, and Space typed a space: nothing outside a text
  field could be reached or pressed. Now a focused button keeps Enter and
  Space, and Tab moves the focus on from anywhere but the canvas, where it
  still steps four columns. Letters, arrows and Escape still reach the
  plate from a focused button. A click on a button gives the focus back to
  the canvas if it came from there, as a Mac button never takes it, so a
  click on Bold mid-word does not leave the next Space pressing Bold
  again. A control with keys of its own keeps the focus after a click
  (`CLICK_FOCUS_ATTR`): the Swatches, whose Delete removes the one
  focused. Found by the keyboard audit
  (https://claude.ai/artifact/Gnbz5JJ7tWKqjAuWadhjG4).
- **T, O and U pick the paste mode.** Transparent, Over and Under, by
  first letter, wherever _Paste_ shows on the options bar: Stamp, Select
  and Lasso, which includes a paste held waiting for Enter, since Ctrl+V
  picks up Select. The mode is applied when the block is set down and the
  preview follows it, so the three can be compared in place. Not in the
  Text tool, where the letters are typed. The Edit menu shows the keys
  without binding them (`registerAccelerator: false`), because a bound
  accelerator would take the letter from the Text tool too. One key per
  mode rather than one that cycles, so the key pressed says the result.

- **Only the Text tool types.** Under every other tool a bare key wrote
  at the text cursor, wherever it had last been left, out of sight of
  the stroke in hand. Now nothing is written there outside the Text tool:
  a bare key is dropped, Backspace and Delete only clear a selection, and
  a function key, a hotkey bar click or a pick from the system character
  palette loads the brush instead (`insertText`), as the character panel
  does. That frees the bare keys for the tool in hand, so X and D swap and
  reset the colours again, and `[` and `]` step the nib's size by one
  wherever the Nib shows. Picking tools by letter stays gone. Double-click
  in the character panel and the lookup still places a character at the
  cursor under any tool, being a deliberate act rather than a keystroke.

- **Fill's Reach drops its icons.** Touching and Layer are words again.
  The box-and-pointer drawings never sat with the rest of the options
  bar: edge to edge, flat, heavy in black, and told apart only by which
  area was violet. A fifth round of studies (_Fill Reach Icons, Round
  Five_) found no drawing that other editors have taught, and none that
  said more than the words. The grids are kept in `icons.alternates.ts`.

- **The recovery copy is written a slice at a time.** Autosave wrote the
  whole plate on the main thread, two seconds after editing stopped: up
  to 1.5 s at 1000 × 1000 with five dense layers, felt as a stall on the
  first stroke after a pause. A plate can now be written in steps of a
  few thousand cells (`serializePlateInSteps`), and autosave runs them in
  slices of 8 ms, so no slice took more than 11 ms on that plate. A change
  part-way drops the copy, since it would be of no one moment, and the
  next pause starts again. The half-minute copy, for editing that never
  pauses, is still written in one go, or it would never finish. Save uses
  the same writer in one go; the text is byte for byte what it was, and
  about twice as quick to make, since the runs are no longer built as
  arrays of arrays for one big stringify. A worker was passed over: it
  needs a copy of the plate, and copying the characters, which are
  strings, costs the main thread much of what it saves.

- **A brush step flattens only the rows it wrote.** Each step of a
  stroke bumped the revision, and the flattened plate is keyed on it, so
  every step flattened every cell of every layer again: 376 ms a step on
  a five-layer 1000 × 1000 plate. A row of the flattened plate depends on
  that row of each layer and nothing else -- a wide glyph and the frame's
  half-glyph rule reach a column either side, never another row -- so a
  transaction now reports the rows it wrote, and the store flattens those
  again in place, with the frame and the stack worked out once per plate.
  Undo and redo of cell edits do the same. It is used only when every
  revision since the last composite was such a write and the plate is the
  same object; any other change builds the whole plate, so a path that
  forgets to report its rows is slow rather than wrong. A step now takes
  1.4 ms, and undoing a stroke 1.7 ms instead of 383 ms. A test strokes,
  cancels, undoes and redoes at random over wide glyphs, two layers and a
  masking frame, comparing the patched plate with a whole composite.

- **Undo shares layers instead of copying the plate.** A layer step --
  add, duplicate, delete, reorder, merge, resize, crop, a stencil -- kept
  two full copies of the plate, so adding a layer to a five-layer
  1000 × 1000 plate kept 194 MB. It now keeps the plate before and after
  with the layers it left alone shared, so adding a layer keeps only the
  new one, and a resize keeps the old layers, which undo needs anyway. It
  holds because a layer object is never changed once made, except for its
  cells, and those only through a transaction whose patches are undone
  first. Merge Down was the one step that wrote into a layer, and now
  merges into a copy. Cell edits are kept per layer in parallel typed
  arrays rather than an object and a string key a cell: a full fill at
  1000 × 1000 takes 1.0 s and 106 MB, down from 2.3 s and 295 MB. The
  history is still capped by step count, not by bytes.

- **Large canvases: the quick fixes, and a cap of a million cells.** A
  performance study (branch `perf-testing`) found that at 1000 × 5000 a
  brush step took over a second, and a dense plate could not be saved.
  Drawing was not the cost, since only the rows in view are drawn; work
  that walks every cell was. The quick fixes:

  - Whether the plate blinks is kept with the flattened plate, not found
    by scanning every cell on each render.
  - The Fill preview keeps its region while the pointer stays inside it,
    since a flood from any cell of a region finds the same region, and it
    draws only the cells on screen. It used to flood the whole layer for
    every cell the pointer crossed.
  - The preview window holds still through a drag on a plate of more than
    100,000 cells, and catches up on release.
  - A selection's outline is traced once, not on each tick of the ants.
  - Plates are saved without indentation, a seventh of the size. The
    indented file of a dense plate ran past the longest string JavaScript
    can hold.
  - A canvas is at most a million cells. Either side keeps its own limit,
    so 200 columns still run to 5000 rows, but 1000 columns stop at 1000.
    Where a size asked for is too big, the rows give way; a single size
    field holds the other side as it is.

  Still slow, and left for later: a brush step re-flattens the whole
  plate, and undo keeps whole copies of it for layer changes.

- **Box and ellipse drags lay emoji out whole.** A shape was stencilled a
  column at a time and an emoji can only start on every other column, so
  about half an ellipse's edge was dropped. The cell beside each dropped one
  was inside the shape, so the outline had holes in it, and the ring jumped
  about as it grew. With a wide brush the box is now rounded up to whole
  glyphs and stencilled in two-column slots. An ellipse's middle is the
  edge of the pressed cell nearer the pointer, since an even count of emoji
  has no glyph in the middle, and it grows one emoji per column dragged.

- **Box and ellipse drags are framed and tagged with their size.** The
  dashed guide ran through the middles of the cells, tracing an ellipse's
  curve, which the ghosted glyphs already show. It now runs round the
  outside of the cells for both shapes, the box the shape fills, and a
  dark tag on its top-left corner reads the size in cells ("5×7"), so the
  proportions can be judged mid-drag. The tag sits above the box, or just
  inside its top edge when there is no room above. An anchor handle on
  the pressed cell was tried in place of the guide and dropped.

- **The footer's character box is as wide as the character.** The brush's
  background behind the current character covers one column for a narrow
  character and two for a wide one, centred in a cell pinned to two
  columns, so the bar does not shift. The empty brush shows a dash, as the
  empty selection does, since the word "none" would not fit.

- **Icons on Fill's Reach.** Reach was the one segment on the bar with
  words only. Each button now has a box clicked inside: Touching paints
  the inside, Layer the sheet around it too. Picked over four rounds in
  an artifact (_Reach Icons_); see the icon guide.

- **Fill matches the whole cell, and shows its reach on hover.**
  Explored in an artifact (_Fill Tool Options_). Fill had a _Match_
  dropdown (whole cell, character, colors, foreground, background) beside
  Affects, which looked like a second way of saying the same thing. It is
  needed for some fills -- colouring inside a box must stop at the box's
  characters while writing only the background -- but whole-cell matching
  covers that, and the rest (recolour every `#`, a shaded blob as one
  region) were judged fringe for ASCII art. They belong to a Select
  Similar or magic wand, parked, since Fill already stays inside a
  selection. Match went; _Reach_ (Touching or Layer) stayed. Hovering
  with Fill now draws the cells a click would write and traces the
  region's edge, as the painting tools trace their nib. The fill and the
  preview both come from `planFill`, so they cannot disagree, and the
  preview is cached on the revision so the marching ants do not redo a
  layer-wide fill every step.

- **The theme list got the hotkey set's design.** Planned in an artifact
  (_Theme Selector Plan_). The Theme row is the list and a three-dot
  button, and the row of Save…, Rename and Delete under it went. A
  modified theme is marked with an asterisk in its own entry rather than
  listed again at the top; a theme this machine does not have still is,
  having no entry to mark. Themes do not map onto the hotkey menu item
  for item, since colors are edited on the document and then saved: New
  and Duplicate are one _Save as New Theme…_, which now refuses a name
  already saved, and _Save Theme Changes_ is the way to save over one,
  where Save… used to replace a theme of the same name without saying.
  _Reset Theme_ asks nothing, being an undo step. Both first carried the
  theme's name, which read as jargon for Ink. The button
  and its menu are one component, `ManageMenu`, for both places.

- **The hotkey set takes half the room.** The set controls took about
  330px before F1: a list 172px wide so "Box Drawing (modified)" would
  fit, a caption and a _Manage_ button. The list is now as wide as its
  longest name, a modified set is marked with an asterisk as an edited
  file is, and Manage is a 21px button with three dots, about 180px in
  all. A triangle on it read as a second dropdown beside the list's own
  arrow. The list has no label: six were drawn in an artifact (_Hotkeys
  Caption_), and a plain _Hotkeys_ went in and came out again, since a
  list of set names in front of twelve keys says what it is. Stacking a
  label over a compact list in the keys' height was tried in another
  (_Hotkeys Label_) and set aside. A rebound built-in set keeps its
  asterisk in the list while another set is in use; it used to show
  only on the active one. The set went to the left of the keys for a
  while, came back to the right, and is on the left again, labelled
  _Hotkeys_ in plain text as the Colors panel labels its Theme list, with
  the keys after it past a rule.

- **A groove between title bar buttons.** The preview's menu and Hide
  were flat and touching, and read as one mark. Drawn in an artifact
  (_Title Bar Buttons_) over three rounds: a gap, a groove, raised
  buttons, a lift on hover, and quieter versions of the groove and the
  raised buttons, then the favourites on every title bar. The gap did
  too little, the hover was a state nothing else in the chrome has, and
  raised buttons, even with a one-pixel bevel, drew the eye. The same
  etched groove that ends the grip now stands between any two buttons,
  which stay flat.

- **The hotkey set moved to the front of its bar.** Reviewed in two
  artifacts (_Hotkey Bar Revisited_, _Hotkey Set Button_). The set now
  comes before the keys, named by a _Hotkeys:_ caption as the options bar
  names its controls, with the rule after it; the group box went, being
  the only one on any bar. _Edit_ became _Manage_: on a bar of keys it
  read as editing the keys, where it held the set's housekeeping. Its
  items say Set, and Reset joined them. A rebound built-in set is one
  entry in the list, marked modified in its own place; it used to appear
  a second time at the top, and was put back by picking the other
  entry, which looked like it did nothing. Reset asks first, since the
  keys bound are lost. A right-click menu on the keys, _Bind “x”_ and
  _Clear F3_, went in and came out again: Shift-click and Alt-click do
  the same, and the tooltips say so. A single set button with
  the list in its menu was drawn and set aside for keeping the native
  list.

- **Stepper marks.** The minus and plus on a number field's buttons
  were a pixel thick and hard to read on the grey. Six redrawn marks were
  drawn in an artifact (_Stepper Marks_). Solid triangles went in first,
  with the buttons moved to either end of the well so each pointed away
  from the number; they read as move rather than less and more, and gave
  way to a minus and plus of eight pixels with a two-pixel stroke, the
  weight of the bevel's black edge. The buttons stayed one at each end,
  the number centred between them, and a greyed mark is embossed. Both
  at the right had read as back and forward with the arrows; buttons
  outside the well were three bevels in a row.

- **Reference got _Open…_ back.** The hint the bar showed with no image
  went, and an _Open…_ command took its place, first in the commands and
  live whether or not there is an image, so it also replaces one. Greyed
  controls and a sentence of help read worse than a button that does it.

- **The options bar, revisited.** Planned in an artifact (_Options Bar
  Revisited_) that drew each change in the app's own chrome before and
  after. Number fields have minus and plus buttons inside the field's well,
  the combo box's idiom, chosen over four other layouts the artifact drew
  (stacked up-down arrows, a joined pair after the field, buttons framed
  either side, buttons flanking the field); the browser's spin arrows were
  eight pixels tall. The opacity slider is a drawn trackbar. A caption and
  its control are a pair, with pairs three times further apart, since
  _Contiguous_ ran into _Match:_; Contiguous became the _Reach_ segment
  (Touching, Layer) at the same time. Commands moved from the far right
  into the line, after a rule: at the right they were far from the tool's
  name, moved with the window and read as a second toolbar. Reference lost
  _Open image…_ (it is in the File menu) and Fit became _Reset_, which
  also puts the opacity back to 40%; _Remove_ stayed, and joined the File
  menu. Its controls grey with no image rather than going, and a hint
  after them says where to get one. Pan lost _Center_, since fitting
  centres, and _Fit to window_ became _Reset_. Deselect kept its name:
  _Cancel_ means stopping something under way.

- **Zoom levels moved to the View menu.** The Pan tool's Zoom dropdown
  went, and View has a _Zoom Level_ submenu with the same levels, 25% to
  400%. A level is a thing done to the view whatever the tool, so it sits
  beside Zoom In and Fit to Window rather than on one tool's bar. The
  native items are not radios, since ticking the current level would
  rebuild the menu on every wheel step; the browser's menu bar draws from
  the state anyway, so there the level in use is ticked.

- **Open in Current Window.** A file can now take the place of the
  document in front rather than opening a window of its own, for going
  through a folder of art one file at a time. Planned in an artifact
  (_Open in This Window_, its working name), which looked at how other
  programs do it: one-window-per-document apps on the Mac never replace, and where
  replace exists it is a menu item, a setting or a modifier, so it is a
  File menu item (`Cmd+Option+O`) and Option held on a drop, with Open
  itself unchanged. The page asks about unsaved changes before the
  dialog, as Open does in the browser, then has the host open the file
  with `replace`; the host skips the blank-window check and marks the
  hand-over `asked`, so the page does not ask a second time. A file open
  in another window still brings that window forward, since two windows
  on one file would fight over its path and recovery copy; opened over
  itself, the file is read again. The Open dialog takes one file here.
  In the browser the item is not shown, since Open already replaces.

- **The nib is a shape and a size.** The five-rung ladder went: the bar
  has Square, Cross and Circle as segmented buttons, then a Size field
  from 1 to 16, which steps at once with the arrow keys and the wheel.
  Planned in an artifact (_Nib Shape and Size_). A narrow nib is 2N-1
  columns by the nearest odd count to half that -- 1x1, 3x1, 5x3, 7x3,
  9x5 -- taking a cell as half as wide as it is tall, fixed so a size is
  the same cells in every font. Odd both ways, so every nib is centred
  and the cross one character thick. An emoji nib is counted in whole
  emoji, cut from a grid of glyph slots two columns each: the square and
  the circle are N by N, leaning at even sizes so a 2x2 block exists,
  and the cross alternates 1x1, 3x1, 3x3, 5x3 to stay odd. That replaces
  the hand-judged wide blocks in `WIDE_NIBS`, which could not cover a
  free size. Erasing is measured in columns whatever the brush holds,
  as its cursor already was. One nib is still shared by the brush,
  eraser, line and shape outlines.

- **Open takes any file again.** Picked by hand under All Files, any file
  but an image or a folder is read as text, on the desktop and in the
  browser; a drop, Finder, the Dock and the command line still keep to
  the list. The size question still guards against a file too wide.

- **One gate for opening files.** File ▸ Open offered All Files and read
  whatever it was given as text, so a .png or a .torrent opened as noise,
  and an .htm came in 22,240 columns wide because import never asked the
  canvas size limit. Planned in an artifact (_One Gate for Opening
  Files_). The kinds that open are one list, `src/core/formats.ts`, which
  the main process imports too; `openDocument`, which every desktop way
  in goes through, turns anything else away before reading it, and the
  browser's Open and drop do the same. Open lost All Files and no longer
  takes images, which have _Open Reference Image…_ in the File menu
  instead, and the options bar's _Load image…_ became _Open image…_ to
  match. No byte limit: the size that matters is the canvas's. That is
  now 1000 columns by 5000 rows, the rows raised since only those in view
  are drawn; text bigger than that is offered cut down to fit, in a
  native alert or the app's own dialog, before anything about unsaved
  work, and a paste is cut without asking. A test holds the system's file
  associations to the list.

- **The drop label has an icon and a second line.** Picked from studies
  of six label treatments and then of icons and wording: today's raised
  panel, with a 32px page icon and a quieter line under the words. A
  document says _Drop to open_, then _Opens as a new document_. An image
  says _Drop to set the reference image_, and only when one is
  already set, _Replaces the current reference image_, since that is not
  an undo step. Said always, it was tried and dropped. A refused kind says
  _Unsupported file type_, under a page with a red stop on its corner. The icons are drawn
  on a 32 grid of their own; see icons.md, _The drop label_.

- **Back to the wash and label.** Tried live, the marching ants and the
  footer lost to the label in the middle over a light wash, which is
  back, now with a third wording for a refused kind. The refusal note
  for a file turned away by name is just _Could not open X_: the list of
  extensions after it was noise. The ways the label itself could look
  are being drawn up in an artifact, _Drop Label Studies_.

- **A drop marks the canvas, and is judged by extension.** The label in
  the middle of the window, over a navy wash, read as a dialog that could
  not be clicked. Four treatments were drawn up side by side (an artifact,
  _Drop Target Studies_), and the one kept says it where the app already
  talks and marks where it already marks: the footer's message cell turns
  navy with _Drop to open_ or _Drop to set the reference image_, and
  marching ants walk round the canvas well. A MIME type that is plainly
  neither, a video or a zip, gets the no-entry cursor and _Can't open this
  kind of file_. The content sniffing below went with it: a drop is now
  judged by its extension against the list the Open dialog offers, which
  says no to a folder, an .app included, by its name, before anything is
  read. A file with no type during the drag, as a .plate or an .ans
  usually is, is let through and judged by name at the drop. Previewing
  a picture at 40% while it is held was drawn in the studies but cannot
  be built: a drag hands over its type, not its contents.

- **Folders and binary files are turned away.** Detection is by content,
  so anything would open: a binary file as a canvas of noise, and a
  folder -- an .app dropped from Finder is one -- not at all, with
  Node's EISDIR in the error dialog. Both are now refused in words that
  say what can be opened. Binary is told as git tells it, by a NUL in the
  first 8000 characters, stopping at the DOS end-of-file marker so ANSI
  art's NUL-padded SAUCE record still passes. In the browser a dropped
  file is now read before the unsaved-changes prompt, so a file that
  cannot be opened does not first ask to throw the work away. The drop
  label still says _Drop to open_ over one: a drag carries the MIME type
  but not whether it is a folder, and a folder's is empty, as a .plate's
  and an .ans's often are.

- **Dropping a file says what it will do.** The window's outline while a
  file was held over it stayed on when the drag left the window from over
  a control, which was nearly always: the leave fired on the control, and
  only a leave from the window itself let the outline go. It now asks
  where the pointer went instead. A label in the middle of the window
  says what letting go will do -- _Drop to open_, or _Drop to set the
  reference image_ for a picture, told by its MIME type, the one thing a
  drag carries before the drop. No confirmation: a drop is deliberate,
  and a document is already guarded by the unsaved-changes prompt. The
  one loss a drop can cause, replacing a placed reference image, is said
  in the status bar instead (_Replaced the reference image with ..._).

- **Tool hints are said once.** The footer fell back to the current
  tool's hint whenever it had no message, so the hint stood there for
  good, and text that never changed sat where news goes. Picking a tool
  now says its hint as a message, gone at the next click or key press;
  the tool bar's tooltips still carry it. A waiting paste and the crop
  frame keep theirs up, as they wait on a key nobody would guess. The
  idea of pinning the hint was dropped with it.

- **The picker heads its list by category.** The grid used to split a
  category into what the plate's font had, under the font's name, and what
  another font drew, under _Fallback_. The split got in the way more than
  it helped, and the line under the grid already names the font that drew
  the selected character. One list now, headed by the category's name; a
  search groups its results under the categories and blocks they come
  from, in the order first met, so the best match stays on top. What no
  font can draw is still left out.

- **Deleting a selection deselects.** Delete, Backspace and Cut clear
  the selection along with its cells, as a text editor does, rather than
  leaving an outline around nothing as Photoshop and GIMP do. An ASCII
  plate is closer to text than to pixels, and making a mask from the
  selection already deselects.

- **Search finds categories and sections.** A search term can now be met
  by a character's category or section name as well as its own name, so
  _emoji_ lists every emoji and _people_ the People & Body ones, and
  terms combine: _people hand_. Matches by name rank first, then those by
  category or section, since a category holds hundreds and a name is the
  more particular answer. The section names are looked up once per
  category rather than stored on every entry.

- **Show the layer mask.** A mask hides cells and stops painting into
  them, and neither showed: over empty cells hidden and shown looked the
  same, and a brush over a hidden cell did nothing with no sign why.
  _Layer Mask_ in the View menu, on Cmd+\, washes the cells the active
  layer's mask hides in rubylith red, the colour every editor with masks
  borrows from print. Over the art and the grid, under the selection, and
  never in an export or the preview. A second's flash of the wash
  whenever the mask changed was tried and dropped. Photoshop's key is a bare
  backslash; here a bare key is typed, so it takes Cmd. Left for later:
  flashing the wash when a stroke runs into a hidden cell. The options
  weighed are in a proposal page shared outside the repo.

- **From selection uses the selection up.** Making a mask from the
  selection now deselects, as Photoshop's does. Left behind, the
  selection's outline agreed with the mask only until the mask was
  inverted, and then marked the very cells the mask had hidden. Invert
  Mask leaves the selection alone, since the two are separate things;
  To selection brings the mask back as one.

- **Invert Selection.** In the Edit menu, on the Select and Lasso options
  bar beside Deselect, and on Cmd+Shift+I, where Photoshop has it (Cmd+I
  alone is italic). Nothing selected inverts to everything. In a desktop
  build run in development on Windows or Linux, the developer tools'
  menu item is on Ctrl+Shift+I too.

- **Buttons sink under their keys.** A tool's Cmd+number, a style's
  shortcut, the Grid, Guides and Preview switches, F1 to F12 on the
  hotkey bar, and the options bar's Select all, Deselect, Fit to window,
  and the crop's Reset (Esc) and Apply (Enter) show pressed while their
  key is down, as they do under the mouse. The desktop menu takes some of
  those keys before the page sees them, so it says which keys chose a
  command, and the button flashes for those. The Grid, Guides and
  Preview tooltips name their keys now too.

- **Status bar messages go at the next press.** _Saved_, _Copied_ and the
  rest used to stay until something else was said, standing over the
  tool's hint for as long as that took. Now any click or key press, other
  than a modifier on its own, lets the message go, caught before the press
  acts so a press that says something new keeps it. Only undo's messages
  went on their own before. A paste's instructions, which were a message
  and would now go at the first drag, are the footer's hint while the
  paste waits instead. The title bar buttons stay on the right, where the
  chrome's desktop had them; that is written into the chrome guide.

- **No single keys for the brush.** X and D, which swapped and reset the
  brush colours, and [ and ], which stepped the nib, are gone with the
  tool letters: a bare key is typed. The Colors panel's Swap and Reset
  and the nib buttons are how those are done now. Space was tried as a
  third key for clearing a selection, beside Delete and Backspace, and
  dropped: it is also the key held to pan, and clearing on its release
  but not after a pan was more to remember than it saved.

- **No single-letter tool shortcuts.** Every tool had a bare letter, T
  for Text, B for Brush and so on, as other editors have them. They are
  gone: outside the Text tool a bare letter is now typed at the cursor
  like any other. Ctrl/Cmd+1 to 8 still pick the first eight tools; the
  rest, select through pan, are picked from the tool column. X and D,
  which swap and reset the colours, and [ and ], which step the nib,
  stay, since they are not tools.

- **A dotted outline for the text cursor.** A fourth Text Cursor style,
  under View and in Settings: a steady dotted outline round the cell,
  drawn the way the tool cursor's is, in the colour the other cursor
  styles take from the cell's background. The dots are drawn by the
  renderer for both cursors now, so the two cannot drift apart.

- **The tool cursor is dotted.** The box showing where a tool would land
  was a solid line; it is now dotted, a pixel on and a pixel off, as the
  character picker marks the cell under the pointer. The dots are placed
  by pixel on a fixed checkerboard rather than along each edge, so the
  pattern runs on unbroken where cells join and turns every corner the
  same way, and they are filled as one path so a corner shared by two
  edges is not inverted twice.

- **A thinner ring on the chosen character.** The picker marked the
  chosen cell with a 2px ring and a hovered one with 1px. The chosen ring
  is now 1px too, and hover is told from it by being dotted. Both are
  still the inverse of what is under them.

- **Title bar buttons are ruled off from the grip.** Float, dock, close
  and the preview's menu were flat until pressed, straight after the
  grip's ridges, and read as more of the grip than as buttons. Six
  treatments were compared side by side: flat, raised, an etched groove
  before them, the groove with a lift on hover, a sunken tray, and a lit
  cell. Raised was built first and then traded for the groove: the
  buttons stay flat, and an upright etched groove closes the grip so it
  is clear where the part to drag ends and the buttons begin. A dialog,
  which has no grip, keeps its raised close.

- **Frame has a panel of its own.** The Document panel held the size,
  the font and the frame, which made it the longest panel in the column
  and put the frame's switch at the bottom of it. The frame is now its
  own panel, under Document, so it can be folded, floated or moved
  separately. With the panel's title saying Frame, the group box round
  it went, and its settings sit straight in the panel. The Document menu
  still holds Use Frame and Mask the Frame: the frame is still the
  document's.

- **The panels run the window's full height.** The options bar spanned
  the whole window, panels included, with nothing on it over the panel
  column. Now it spans the tools and the canvas, and the panel column
  starts at the top of the window. This goes against Photoshop, Affinity
  and Krita, which run the bar over the panels and which the earlier
  layout followed; it is closer to Figma's, and trades the one top edge
  everything shared for the panels' extra height. In the browser the
  menu bar still runs across the top, over everything. A tool's options
  that overflow a narrow window clip at the panels rather than running on
  over them.

- **The Character Lookup shows its pick in the picker.** A click on a
  result loaded the brush and nothing else, leaving the character with no
  context. Now the picker also opens its category, clearing any search,
  and scrolls its row to the middle, where it is marked as chosen. The
  lookup asks through the store, as the menus ask the canvas to fit, since
  only the picker knows its own layout. With a skin tone set, the brush
  takes the toned character, the one the picker shows.

- **The character picker keeps its place while you draw.** It went back to
  the top every time the canvas was clicked. Recent and Used change as you
  draw, so the list is rebuilt after every stroke, and the scroll was reset
  whenever the list changed. Now it resets only when the list is a
  different one: another category or another search.

- **A name, a tagline and icons.** The program was
  _『 🎨 Ascii Plates 』_, with the brackets and an artist's palette in
  every name it had, the .app's and the Start menu's included, and an icon
  drawn from Apple's emoji, which may not be shipped. Now it is
  `[><((('>] Ascii Plates` wherever a name is shown and plain _Ascii
  Plates_ where the system shows it, with the tagline _A Unicode art
  editor for plain text and ANSI._ The fish is typed so it prints the same
  in a terminal or a commit message; the emoji fish is the icon's, between
  two corner marks that stay at every size, drawn in Noto Color Emoji. A
  .plate file has an icon of its own, a page carrying the mark, and the web
  build takes the AA mark of ascii.mozz.us, where it is hosted, in navy.
  Help gained _Report an Issue_, which opens a GitHub issue with the
  version filled in, and _Release Notes_, which opens the GitHub releases page; a
  CHANGELOG.md was started beside it. About gained the repository and the
  license. The copy guide now calls the craft Unicode art. A _View
  Source_ item was left out as one link too many beside About's. The
  choices came from a round of mock-ups compared side by side, and are
  written up in [style/brand.md](style/brand.md).

- **Splines are straight only.** The Spline tool drew a centripetal
  Catmull-Rom curve with a choice of Straight or Smooth, and corner
  points, made by double-clicking, to kink it. Now a guide is always the
  polyline through its points: the Curve choice, the tension, the corner
  flag and its diamond mark are gone, and double-click only ends a path
  being drawn. A press on a guide is measured to each straight span in
  pixels rather than to sampled points along a curve. Points are saved as
  `[x, y]` pairs with no `tension`; an older file's tension and corner
  flags are ignored, so a curved guide opens straight. The format version
  stays at 9: a build from after the tool started straight reads the
  new file as straight too. The Curve drawings went to
  `icons.alternates.ts`, and the tool's own icon traded its arch for two
  straight legs between the same three hollow points.
- **Settings, and what a launch starts over.** A new document always
  started at 50 by 16, in Ink, with the built-in frame and font; only
  the font could be changed, and only by Reset in the Document panel. The
  line drawn was the one a .plate file draws: what the file saves for the
  sheet itself -- size, font, theme and frame -- is a default for new
  documents, and what it does not save is the app's own. So Settings has
  two tabs. _New Documents_ is the Document panel's groups for a plate
  not made yet, with its names and tooltips, kept in the shared library
  as `newDocument` and read back the way a file is; a plate already open
  is never touched, and the panel's font Reset now goes back to this
  font. A generic family stays the keyword, so the default follows the
  system's monospaced face from one computer to the next; the face that
  keyword draws in is kept apart as `monospaceFamily`, which is also what
  names an old file's generic font now, not the default. A saved theme
  deleted since falls back to Ink. _General_ has the text cursor,
  Animate blinking and, on the desktop, Reopen documents from last
  session. That one is the main process's, in `session.json`, since it
  is wanted before any page loads: each window a quit closes adds its
  file to the list, as does the last window on Windows and Linux, where
  closing it quits; Cancel empties it; it is written at `will-quit` and
  emptied as soon as it is read, so a crash later never brings back an
  older quit's documents beside its recovery copies. It is on by default,
  as on a Mac. A tabbed property sheet with OK and Cancel and a Restore
  defaults on each tab won over a list of categories, which had too few
  settings to give each page more than one or two, and over live changes
  with only Close, which the app's other dialogs do not do. Help buttons
  were tried and dropped for the tooltips the controls already carry;
  four of the Document panel's tooltips were reworded to start with a
  verb on the way. A reference images group and a way to clear cached
  data were considered and left in the Help menu. Separately, the
  preferences that described a moment rather than a choice stopped being
  kept (`SESSION_PREFS`): the panels' docking and order, the preview and
  the lookup being open, the lookup's position, splines and the reference
  image hidden, and the paste mode. Each turned up later looking like a
  fault. Where the preview was put is still kept.
- **Segmented buttons, and drawings for Paste and Curve.** The options
  bar's one-of-a-few choices were a sunken tray of flat buttons, only the
  chosen one with an edge. Paste's words ran together as one phrase, and
  nothing said they could be pressed. Now every choice is a raised button,
  set edge to edge with its neighbours, the chosen one sunk with the
  checker; Shape, Nib, Curve and Paste all use them, and the tray is gone.
  Shape and the Affects and Picks toggles gain their names beside their
  drawings, which were hard to tell apart alone. Paste shows the stacked-sheet drawings beside the words, and Curve the
  corner-with-nodes drawings beside its words, both sets runners-up from
  before. A new caret-and-arch pair for Curve was drawn and turned down
  for looking like the Spline tool. Picked in a playground that set the
  bar's widgets side by side.

- **The dropdown arrow, inset from the edge.** Once a list's field is
  styled, Chromium draws its native arrow hard against the right border.
  Lists now draw their own: a small pixel triangle six pixels in from the
  edge, grey when the list is disabled, with room kept to its left so the
  text never runs under it.
- **One index for Character Lookup, built when it is first opened.** The
  index was in two layers: templates kept between launches, and the
  search's distance maps worked out from them again at every launch, 4.7 s
  of work and 89 MB whether or not the window was ever opened, behind the
  picker's own check of which characters draw. Now it is one thing, built
  in the worker the first time the window opens and kept whole: only what
  the search reads, packed into flat chunks that are sent as they are
  built and read back without copying. The maps are at half the grid's
  resolution, in whole cells to no further than fifteen, with all four
  directions in one 16-bit number, and the separate plain distance map is
  gone, since it was always the nearest of the four; the sketch is
  measured the same way. Against the shape benchmark (forty sketches, each
  redrawn four ways) the right character came first as often as before,
  78% against 76%, at a sixth of the memory. Building measures the maps
  three times faster than before, and draws a character in blue only when
  it could be an emoji. The search stops scoring a character once it
  cannot make the results. Measured in the packaged app: the first open
  takes 7.0 s, later opens 0.17 s, the index is 15.5 MB in memory and 10.5
  MB on disk, and a shape search takes a median of 17 ms, from 30–81 ms.
  The build tells undrawable characters itself, so it no longer waits on
  the picker. Help ▸ Clear Cached Data throws it away, with every other
  cache, for troubleshooting: caches are named `ascii-plates.cache.*` and
  listed in `ui/caches`, and clearing one in a window clears it in all of
  them; the e2e suite builds it once, for the lookup spec, and copies the
  profile for each test.
- **Character Lookup.** A window for finding a character by how it looks:
  by shape, drawn on a pad, or by color, for the characters with colors of
  their own. Each catalog character the machine can draw is drawn once
  into a template (`render/glyphTemplates`) and scored by `core/lookup`: a
  shape by symmetric chamfer distance, averaged over the cell as drawn and
  the ink cropped to a square, so position counts and size does not; a
  color by the share of an OKLab histogram near the one picked. The index
  is built at launch in a worker, after the picker has measured which
  characters there are, and kept in IndexedDB under the installed fonts,
  behind a lock so two windows do not build it twice. A glyph is told to
  take the brush's color by drawing it in red and then in blue: red alone
  let red emoji through. Prior art was Shapecatcher (shape contexts
  against printed glyphs) and Detexify (strokes against handwritten
  samples); printed glyphs won, since the catalog is drawn in the user's
  own fonts and no handwriting set covers it. A third mode found
  characters by how dark they were, on a field of light to dark and high
  to low in the cell; it was rarely the question anybody had, and was
  dropped along with the coverage it kept for every glyph.
- **Tuning Character Lookup's shape search.** Plain chamfer distance found
  the daggers for a drawn up arrow: a crossbar sits about where an
  arrowhead's diagonals do. Tuned against a benchmark of forty hand-drawn
  sketches, each redrawn four ways, and a hundred and fifty catalog glyphs
  traced and redrawn, scored on the real templates. What helped: counting
  a mark near only if it runs the same way, in four directions read from
  the edges of gray (not black and white) templates, with the inside of a
  fill running no way so scribbled blocks still find blocks; and weighting
  the cropped shape over the position in the cell, 7 to 3. What did not:
  pen width, grid size, a smaller cropped frame, truncating far distances,
  and weighting one direction of the distance over the other. Redrawing
  glyphs along their skeletons with the sketch's pen scored best on the
  traced set and worst on the hand-drawn one, which is the honest test of
  the two. The right character first went from 63% of sketches to 78%,
  into the first row of eight from 93% to 98%. A search takes about 80 ms,
  and the frames it compares are worked out in the worker at every launch,
  being too big to keep.
- **A generated wide-character table.** The hand-kept table stopped short
  of Unicode 16, so the emoji added since were laid out one cell wide and
  drawn two. `npm run generate:wide` now writes it from
  `EastAsianWidth.txt`, as the ambiguous table is written. Unicode 16 also
  made the trigrams, digrams and Tai Xuan Jing symbols wide.
- **A sweep over the hotkeys.** The keys had been added a feature at a
  time, so the letters other editors use were often taken before the
  tool that wanted them arrived. Reassigned from the platform outwards,
  then from Photoshop, checked against Aseprite, Krita and Figma: Select
  is on M, Stamp on S and Spline on P; X swaps the brush colours and D
  resets them; Merge Down is Cmd+E, export Cmd+Shift+E, Duplicate Layer
  Cmd+J, and Cmd+Shift+N, which the menu showed for New Layer but the
  page took for New, now adds one. Reverse moved from Cmd+Shift+V, a
  paste everywhere else, to Cmd+Shift+R. Three places the app fought the
  system: Backspace, the key a Mac labels Delete, now clears a selection;
  Cmd+arrows go to the row's and the plate's ends, since a Mac laptop has
  no Home or End (Ctrl+Home and Ctrl+End elsewhere); and Windows and
  Linux get Close Window, where there was only Quit. The arrows nudge a
  lifted block. F11 belongs to the system on every platform, so the
  built-in sets put a spare character there. Delete shows its key in the
  Windows and Linux menu without binding it, which a Mac menu cannot do.
- **Autosave and crash recovery.** A crash lost everything since the
  last save. Each window now has a recovery id, and `useAutosave` sends
  its serialized plate to the host two seconds after the last change,
  and at least every thirty seconds while changes keep coming, but only
  while the document is dirty and has changed since the last copy. The
  host writes it to `Recovery/<id>.json` -- a temporary file, flushed,
  then renamed over the copy, retried on Windows -- one window at a time,
  a waiting write replaced by a newer one or by a delete. The copy is
  deleted when the window reports clean and when it closes, which is
  only after any alert is answered; quitting waits for those deletes, so
  a Don't Save is never reopened. Only a crash leaves one, and at launch
  the leftovers reopen first, marked edited, so a file opened at launch
  finds its recovered window. A restored window keeps its copy's id and
  ignores the page's early report of a clean Untitled. A copy that cannot
  be read is skipped and left on disk; one the page cannot deserialize is
  handed back, and the window takes a fresh id. A window whose page
  crashes reloads with its copy, or its file; a second crash within ten
  seconds closes it after an alert and leaves the copy for next launch.
  The undo history is not kept. The browser is not covered yet.
- **Reference images kept by the app.** The picture used to go into the
  .plate file as a data URL, which made a traced plate megabytes and
  would have made every autosave rewrite it. The desktop app now copies
  it into `References/` in its data folder, named by the SHA-256 of its
  bytes, and the plate carries only that name: the same picture on two
  plates is kept once, and a name cannot point at the wrong picture or
  outside the folder. A picture is set as a data URL as before and then
  kept, by `useKeptReference`, which also moves the picture of an older
  plate into the folder as it opens, without marking it as changed. A
  plate whose picture is not on this computer opens as though it had
  none, silently. Nothing is ever deleted from the folder, since any
  plate on the disk may still name a picture; Help ▸ Show Reference
  Images in Finder opens it for tidying by hand. The data folder is
  pinned to `ascii-plates`, so it does not follow the product name,
  except when `--user-data-dir` is given, which is how the end-to-end
  runs stay out of the real one. The browser has no folder and still
  saves the picture in the plate.
- **F-keys that hold their size.** The chrome's pressed padding is far
  wider than an F-key's one pixel at rest, so a key grew by ten pixels
  under the mouse and squeezed its neighbours; the hotkey set's edit
  button grew by five. Held down, an F-key now sinks a pixel within its
  own size, and the edit button takes the padding it has with its menu
  open. An end-to-end test forces every button on screen into `:active`
  and fails if any changes size, since this had already slipped through
  once on the options bar.
- **Preferences and the clipboard between windows.** Every window wrote
  its whole copy of the preferences, so a theme saved in one was wiped
  out the next time another changed so much as the grid. Preferences are
  now kept in two parts under two keys. The library -- saved themes,
  hotkey sets, rebound built-in keys, the cursor style and Animate
  Blinking -- is shared: a window saves it only when it changes, and the
  others take it in from the `storage` event as it is saved. The rest is
  each window's own and is saved only as where the next window starts.
  The old single key is still read when a part is missing. Hotkey set
  ids were a per-process counter, reissued on every read, so two windows
  would give different sets the same id; they are random now and kept
  when read back, so a window's choice of set survives another window
  saving the list. A set in use here that another window deletes falls
  back to the default. The clipboard, which holds cells with their
  colors where the system's holds only text, is passed through the main
  process to every other window, and to a new one as it loads.
- **A window per document.** The main process kept one window and one
  set of globals for it; it now keeps a record per window -- its document,
  whether it is still the empty one it opened with, its menu switches and
  where its close stands -- keyed by the page's id, which is what IPC
  arrives with. New opens a window. Open, Open Recent, Finder and a drop
  on a window open the file in the current window only when that holds an
  untouched Untitled document, and otherwise in a new one, so a file never
  lands on work; a file already open brings its window forward. All of
  them end in the main process: the keyboard shortcuts reach the page
  before the menu, so the page asks the host rather than acting itself.
  The one menu shows the window in front and is rebuilt when another
  comes forward. Empty windows are Untitled, Untitled 2 and on, named
  before the page first renders so the title never flickers. New windows
  cascade from the current one. Quitting asks each window with unsaved
  work in turn and carries on after each answer; Cancel stops it, which
  also fixes ⌘Q leaving the app running with no window.
- **Asking before unsaved changes are replaced.** New, Open, Open
  Recent, a Finder double-click, a drop on the window and Revert to
  Saved used to replace the document without a word, and its undo
  history with it. All of them now go through `confirmDiscard`, which
  asks the unsaved-changes question closing the window asks: the native
  alert on the desktop, an _Unsaved Changes_ dialog in the browser. Open
  asks before its file dialog, so the question is plainly about this
  document. Revert asks in macOS's own words for it. The alert's Save
  button carries an ellipsis only when there is no file yet, since only
  then does it open a dialog. A failed write now says so, and no longer
  leaves the window set to close on the next save that works. This is
  the first phase of multiple windows; once New and Open have windows of
  their own, the question is mostly the browser's and Revert's.
- **Selecting one cell.** A click with Select puts the cursor back and
  goes to typing, so a one-cell marquee could never be finished. A drag
  now remembers whether it has left the cell it began on: one that has,
  released back on that cell, selects it alone. Only a press that never
  went anywhere is a click. This works from the Type tool's drag too.
- **The pointer says a selection can be dragged.** With Select or Lasso,
  hovering inside the selection shows the move pointer, since a press
  there picks the contents up. Holding Shift or Alt, which add to or
  take from the selection instead, keeps the crosshair.
- **Margin on two rows.** The margin's columns and rows each have a row
  of their own under the one _Margin_ label, with the unit spelled out,
  like the canvas size above them. On one line, "cols" sat between the
  two boxes and read as the label for the second.
- **Thirds reach the canvas edge with the frame off.** With no frame
  there is no rule to meet, so the thirds run the full width and height
  of the canvas instead of stopping in the middle of its outer cells.
- **Guides are just the thirds.** The dashed outline that stood in for
  the border when its rule was set to None is gone; _Guides_ now draws
  only the thirds. The thirds still run out to the middle of the border's
  cells, so they meet its rule where there is one.
- **Blink and reverse.** Two more style switches, under the four, on
  Cmd+Shift+B and Cmd+Shift+V, written and read as SGR 5 and 7. Reverse
  fills the cell with its ink and cuts the glyph out in its background,
  or in the paper's colour where it has none. Before, reverse was only
  read, and baked into the colours on the way in: a glyph in the
  default colours came out not reversed at all, since Default swapped
  for Default is still each channel's own default, and a reversed space
  with no colour of its own was dropped. A reversed space is now kept as
  a space, so it can carry the style. Blink hides the glyph and its rules
  on the dark half and keeps the background. Everything that blinks
  keeps time by one clock read off the wall (`render/blink.ts`), so the
  canvas and the preview window turn on the same frame, and the clock
  only runs while something visible blinks. The cursor was going to
  share it, restarting it on every move; that would have held every
  blinking cell lit for as long as you typed, and left the cursor
  turning with the cells around it, so it keeps its own timer at the
  same rate. A plate that blinks exports as an APNG of two frames, lit
  first so that a viewer without APNG still shows the whole picture,
  assembled by hand from two canvas encodes with no new dependency.
  Each frame replaces the one before rather than being laid over it,
  or a transparent plate would show the lit glyphs through the dark
  frame. _View > Animate Blinking_ and the system's reduce-motion
  setting both stop it on screen. Rapid blink is not read: a second
  rate would be a second clock. No .plate version change, since the
  style mask is applied on read. The icons are a lit cell beside a
  dotted one for blink, and a block of ink the size of the letters with
  an R cut out of it for reverse.

- **The text cursor is an underline or a blinking block, and is never
  lost on the art.** The cursor was a two-pixel blue bar on the cell's
  leading edge, which vanished on blue and was easy to miss on anything
  busy. _View > Text Cursor_ now has three looks: a blinking underline
  along the bottom of the cell (the default), the same underline held
  steady, and the whole cell blinking with its glyph knocked out in the
  background's colour, the way a terminal's block does. It is a menu
  setting rather than a segment on the options bar, since it changes
  only how the canvas looks. The underline is a sixteenth of the cell's
  height, one pixel at the usual size, and spans both columns of a wide
  glyph. All three are drawn in a colour taken from the
  cell's background: each channel goes to whichever of 0 and 255 is
  further away, so the cursor is at least half the range from what it
  sits on. A plain inverse, the canvas's `difference`, was tried first
  and turns a middle grey into itself; black or white by contrast also
  worked, but loses the colour of an inverse. Swapping the cell's own
  colours, as a terminal does, fails wherever the ink matches the paper.
  A steady block was left out, since it would hide the glyph the cursor
  is on. The crop and reference frames keep the old blue.
- **The border became the frame, which masks rather than erases.**
  _Clear margin_ erased every layer's art on the border and in the margin:
  destructive, all or nothing, and no way to keep a figure that breaks the
  frame on purpose. The border, the margin and the title and caption are
  now one thing, the **frame**, under _Frame_ in the Document panel, with
  two checkboxes. _Use frame_ turns all of it on and off, keeping its
  settings while off. _Mask the frame_ hides every layer's art on the
  frame, glyph and background both, so the frame reads as over the art;
  nothing is erased. The cover includes the border line, except with the
  border set to None, when the line's cells are the art's. A wide glyph
  that reaches the frame with either column is hidden whole, so the canvas
  stays text a terminal could print. The Background's eye now hides only
  the paper: the frame stays on the checker, which is what a PNG without
  its paper shows. The Document menu's _Use Frame_ and _Mask the Frame_
  match the panel. A Border row that moves in the layer stack, as Clip
  Studio's frame folders do, and a clip flag on each layer, as Procreate
  has, were both considered; the first added a second special row to the
  Layers panel, and the second could not put the frame over everything
  without a flag on every layer. "Clip to border" and "Keep art inside
  border" were tried as names and read as either the mechanism or a fence.
  Imported text now comes in with the frame off rather than with no
  border. The file format is version 9; a file's old `border` still reads.
- **The Document panel's size and margin boxes say what they hold.** The
  canvas size was two boxes with a × between them, and the margin two
  with a gray x, so which box was which, and in what unit, was left to the
  tooltips. The size is now a row each, _Width … columns_ and _Height …
  rows_, as the Canvas Size dialog has always had it. The margin stays on
  one row, inside the narrower Border group, as _Margin … cols … rows_:
  abbreviated to fit, and without the x, since the two numbers are the
  space at each side and at each end rather than a width by a height. The
  units are fixed rather than following the value ("1 rows"), because
  they name what the box holds and so never shift the row as you type.
  Captions above the boxes, as the Color dialog has, and W / H prefixes
  were mocked up too.
- **The character grid's block labels have room, and the labels grow at
  2×.** A block's label (Smileys & Emotion, Supplemental Arrows-A) sat
  right on the rows, so in a category of many blocks the names were easy
  to scroll past. Each label now has 8px of white above it, 4px under a
  font heading so the two read as a pair, and 4px below. It stays gray and
  regular: bold black was tried and read too much like the characters,
  and gray keeps the label plainly not part of the grid. A rule between
  blocks and a flat gray bar were tried too; the rule could read as part
  of gray art, and the bars striped the Emoji grid. At 2× the headings,
  labels and their space grow by half rather than doubling with the
  cells. Doubled, the heading, the empty notice and the first label took
  a third of the frame; kept at one, they looked stranded beside cells
  twice their size. Pinning the current label to the top while scrolling
  was considered and left out.
- **The 256 Color lightness strip drags.** It was sixteen buttons, so
  sweeping through the cube's layers meant a click per step. A press on
  the strip now follows the pointer the way the True Color hue bar does,
  holding at either end when the drag runs past it.
- **Delete deletes a layer from the Layers panel.** Pressing a layer's
  row now takes the keyboard focus with it, and Delete or Backspace there
  deletes that layer; Backspace too, because on a Mac it is the key
  labelled Delete. The window's own Delete still clears cells whenever the
  focus is anywhere else, the canvas included, and the rename field keeps
  its Backspace. The last layer is never deleted, as with the button.
- **Ctrl+9 is Fit to Window everywhere.** The desktop menu has always
  caught it first, but in the browser the keyboard handler numbered tools
  up to nine and Ctrl+9 picked Select, though the menu bar and the Pan
  tool's tooltip both promised a fit. Tools are now numbered one to eight
  (`NUMBERED_TOOLS`), which is what the desktop app was already doing in
  effect, and Select keeps its letter.
- **The copy has one voice.** Every label, tooltip and message was
  listed and reviewed, and the ones flagged as confusing, inconsistent or
  awkward were rewritten to a few rules. US spelling. "Plate" names only
  the app and the .plate file: what you draw on is the canvas, and what
  you open and save is a document. One name for each thing: splines (not
  guides), the reference image (not the picture), the crop area (not the
  frame). Tooltips start with a verb, say what the control does, and keep
  to one idea per sentence, with no semicolons or colon-then-explanation;
  keys are written as printed, and shortcuts say Cmd on a Mac. Title Case
  for menus and dialog titles, sentence case everywhere else. Status
  messages say what failed and what to do, without contractions. The
  biggest renames: the Type tool is Text, Erase Outside Border is Clear
  Margin, the options bar's Writes is Affects, Frame is Crop area, the
  Pan tool's View is Zoom (with Fit to window), and the Spline and
  Reference tools' View is Visible. The Font labels are spelled out
  (Font size, Letter spacing, Line height, Ambiguous width), and their
  column is wider to fit them. A bad .plate file now says it is damaged
  or not an Ascii Plates document, rather than which parse step failed,
  unless a newer version wrote it.

- **The second ANSI export says what it converts.** It was _ANSI (24-bit
  color)_, which named the encoding but not why to pick it: plain ANSI
  leaves the sixteen slots and Default to the terminal that shows the
  file, and this one turns those into RGB too, so the plate's theme goes
  with it. It is now _ANSI (all colors as RGB)_.
- **The brush cursor's outline has no dents.** Each cell's edge was
  drawn as its own run, stopped half a pixel short at both ends, so where
  two cells met the pixels were half covered and the outline had a notch
  at every join: black bumps along a large nib loaded with a full block.
  The runs now reach the cells' pixel edges and meet cleanly.
- **The disc nib is seven by four.** Five by five drew a tall ellipse:
  a cell is about half as wide as it is tall, so a nib looks round with
  about twice as many columns as rows. Nine by five was the roundest, but
  more than the wash covers; seven by four is near enough round and about
  the wash's ground, which keeps the wash the one for covering an area.
  With an emoji it still cuts from eight by five.
- **The cross and the disc keep their shape with an emoji.** An emoji
  takes two columns and can only start on every other one, so a nib cut
  for narrow glyphs lost the cells between: the cross came out a bar
  three emoji tall, and the disc a block two wide. Both now have a wider
  block for wide glyphs, as the two block nibs already had: the cross is
  six by three, a plus of five emoji, and the disc eight by five, rows of
  two, four, four, four and two, still smaller than the wash.
- **The nib buttons have drawn marks.** A dot, a small block, a cross, a
  disc and a large block, in whole pixels, each larger than the last. The
  marks used to be the nib's own cells stretched to a cell's proportion,
  and the size table behind them still had a rung of eight: the 6×4 block
  fell back to a mark smaller than the cross, and the disc was tall enough
  to crowd its button. Drawn, they only have to show shape and size beside
  each other, which is what the row is read for; the counts are in the
  tooltips.
- **The Spline and Reference tools have View: Show / Hide.** The Spline
  tool's "Show all" toggle became a pair, and the Reference tool got the
  same pair before Opacity, so each tool can hide the thing it edits from
  its own bar. Both are the same setting as the View menu and the tool
  column switch. A pair rather than one toggle, so the bar says which
  state you are in, not only that a switch exists. A Splines switch in
  the tool column was tried and dropped: hiding the guides is uncommon
  enough not to earn a button there.
- **Latched tool column buttons have a checked face.** The selected tool
  and any style or view switch that is on show a one-pixel checker of
  white and chrome as well as the sunken bevel, the way the era's
  toolbars marked a button that stays down. Sunken alone was the same as
  a button mid-click, and on the view switches a one-pixel bevel change
  was all that told on from off. Checkboxes beside the icons were
  considered and turned down: they are a dialog and menu control, and
  the View menu already has check marks for the same switches.
- **The options bar holds still while a button is held down.** The
  chrome's pressed padding was a pixel wider a side than an options bar
  button's, so clicking one pushed the rest of the row along and back.
- **The hotkey bar was laid out again.** The keys sit in banks of four,
  as on a keyboard, so one can be found by eye, and widen with the window
  up to a point. The set list follows them in a "Hotkey Set" group box
  with an Edit menu, so the two read as one control and stay beside the
  keys rather than across the window. Rename, New, Duplicate and Delete
  each ask first in a dialog, as the Theme row does; Rename used to swap
  the list for a text field in the bar, which jumped the layout and had
  no way to cancel but Escape. Duplicate is new, the quick way to start a
  set of your own from a built-in one.
- **The keyboard shortcuts sheet is gone.** It was large, hard to read,
  and had drifted: it listed Cmd+R for rulers, which nothing bound. The
  menus show their own accelerators and the tool, style, stroke and
  hotkey buttons name theirs in their tooltips, so it said little that
  was not already in front of you. Help lost the item and the slash its
  binding; on a Mac, where About sits in the application menu, Help had
  nothing left and went too. The gestures no hint names yet are listed
  in a comment above the tools in `src/state/types.ts`.
- **The starter hotkey sets are built in.** Box Drawing, Blocks, Shapes
  and Scene live in the code, as the themes do, rather than being copied
  into preferences, so they cannot be deleted or renamed. Rebinding one
  keeps only the edits, by its id, and it reads "(modified)" at the top
  of the list until its plain name is picked again. Sets of your own sit
  under Saved. Preferences that stored the starter sets as ordinary ones
  are read back as the built-in sets, with any changed keys as edits.
- **The selection readout is a bare size.** "12 × 6" for a selection or a
  crop frame, with the tooltip saying which, and a dash for nothing
  selected, in place of "selection 12×6", "crop 12×6" and "no selection".
- **Deleting a theme goes back to the default.** The open plate, when
  it was using the theme, switches to Ink rather than keeping the colours
  as "(not saved)"; the switch is an undo step. Other plates keep their
  own copy of the colours.
- **Rename replaces Revert.** Picking a modified theme's own name in the
  list puts its colours back, so the Revert button became Rename, which
  renames the saved theme in place. A built-in name, or another saved
  theme's, is refused; the open plate follows the theme to its new name.
- **Themes are grouped.** The Theme list puts the built-in themes under
  a Built-in heading and your own under Saved, which appears once there
  is one. It was a rule between them, which a native list does not
  always draw. When the plate's colours are not one of the listed themes
  -- "Ink (modified)", or "Dusk (not saved)" for a theme this machine
  does not have -- that entry sits on its own at the very top. A modified
  theme keeps its plain name in its group, where picking it puts its
  colours back, and Saved holds only themes that are saved.
- **Dialog title bars are navy.** Every dialog's bar is the highlight's
  navy with its title in white, at body size and in the case it is
  written, and its close is a small raised button. Floating panels and
  the preview keep the raised grey bar: they sit over the canvas beside
  selected rows in the same navy, where a dialog is alone over a dimmed
  window.
- **The footer's size opens Canvas Size, and sizes are tighter.** The
  canvas size in the status bar is a button that opens the Canvas Size
  dialog; it still looks like the readouts beside it. Sizes read
  "50×16", "selection 12×6" and "crop 20×10", with no spaces round the
  ×, and the selection's caption is the word rather than "sel".
- **Canvas Size is compact.** Width and height are two equal 60px
  fields, right-aligned, with their units after them; Resize and Cancel
  sit at the right at one width; the note about the top-left anchor is
  gone. The dialog is 200px wide rather than 320.
- **The pan tool zooms.** Its options bar has Zoom in, Zoom out and
  Actual size before Fit and Center, the same as the View menu's, so the
  tool that moves the view can scale it too.
- **The reference image fits the canvas, and Reset replaces Fit.** A
  picture comes in fitted to the whole canvas rather than inside the
  border, since a traced picture is usually meant to fill the plate,
  frame and all. The options bar has Load…, Reset and Remove: Reset puts
  the picture back where loading put it, which covers what Fit and
  Original ratio did between them. It leaves the opacity alone.
- **Fewer menu items and gestures.** The Format menu is gone: the four
  styles have their buttons beside the tools, and Cmd+B, I, U and
  Shift+X still work from the keyboard. The rulers are always shown,
  so their View item and Cmd+R are gone, and the development reload
  has Cmd+R back. Crop to Border is gone from the Document menu; Crop to
  Selection covers it. A shift-click with the brush no longer draws a
  line from the cursor: the Line tool does that.
- **An asterisk marks unsaved changes.** The window title, and the tab
  title in the browser, read "Untitled\*" when there are changes since
  the last save. On a Mac the close button's dot is still there too.
- **Typing leaves the brush alone.** Typing on the canvas, or a hotkey
  typing its binding, used to make the last character typed the current
  one, so writing a label swapped out the brush's character. It no longer
  does; what is typed still goes into Recent.
- **Title bars are grey, with grips.** Slate sat beside the navy of a
  selected row as a near miss, two blues a few degrees apart. Every title
  bar is grey again, and what tells a window from a docked panel is depth:
  a floating panel's, the preview's and a dialog's bar is a raised strip,
  and any bar that can be dragged, docked or floating, carries three
  raised ridges after its name.
- **The chrome has a style guide, and keeps to it.** [style/chrome.md](style/chrome.md)
  sets out the colours, four bevels, a type scale of four sizes and two
  control heights, all as tokens in `styles.css`; the 27 bevels written
  out by hand now name them. The canvas well takes the full sunken bevel
  in a two-pixel gutter: its border was the backdrop's own grey, so the
  top and left vanished and only the white bottom and right showed, a
  well sunk along two sides and flat along the other two. Region seams
  and group boxes are etched; white wells and fields have all four lines;
  secondary text has its own darker grey rather than the disabled one;
  dialogs share Modal and the floating windows' slate title; menus take
  the windows' shadow; the rulers read their colours and type off the
  stylesheet; Transparent is the swatch's grey and white stripes in the
  status bar too, rather than a see-through chip. The canvas's checker
  was tried in the swatches and read as white at that size.
- **Floating title bars are slate.** The grey left a loose panel and the
  preview reading as headings rather than windows, so they take a bar
  again, in a slate (`--title-floating`) that is the highlight's blue
  with most of its saturation removed: still a window, without the navy
  pulling the eye off the plate.
- **Floating title bars are grey.** A loose panel's title, and the
  preview window's, were the highlight's navy, which is how the era
  marked a window. Over the canvas that was the loudest thing on screen
  and said nothing the hard shadow and the dock button did not already
  say, so they now use the same grey as a docked panel's title.
- **A preview window shows the plate as it will export.** Small, in a
  corner of the canvas, with none of the grid, guides, splines or
  reference image, and following the drawing as it happens: a stroke, a
  line or shape still being dragged, and a block held by a move all show
  before they are let go. It is drawn at full size and scaled down, so it
  looks like the exported file made smaller; Smooth Scaling, in its
  right-click menu, can be turned off for hard-edged glyphs. Aseprite's
  Preview was the model. Unlike Aseprite, it always sits in a corner:
  dragging the title moves it, and letting go settles it in the nearest
  corner, which keeps it in place when the window or the sidebar changes
  size. It resizes from the two edges facing into the canvas rather than
  from a grip, which would have covered the close button when pinned
  bottom left. Shown from a fourth switch under Grid, Guides and Reference,
  the shrink arrow, and View > Preview on Cmd+Shift+P, since F7, which
  Aseprite uses, types a character here. The same work replaced the drop
  line for panels, a dithered groove that disappeared across a carried
  panel's title, with a black line between two white ones. The preview's
  edges and the corner it is about to snap to use the same line.
- **The checker is drawn in square, cell-aligned squares.** It split
  every cell into a 2x2, so its squares were tall half-cell rectangles
  that shrank with the zoom to a pixel or two across, came out uneven
  from snapping, and shimmered. Photoshop, GIMP and Krita fix the checker
  to the screen instead; Aseprite's _Apply Zoom_ measures it in sprite
  pixels but never in fractions of one. The checker here keeps to cells,
  as Apply Zoom does with pixels: a square is a row tall and as many
  columns as makes it square on screen, two for the usual cell, and
  drops to half a row once that is at least 14px -- 156% at the default
  font. A mockup also doubled the squares as the zoom went out, but
  nobody zooms out that far, and big squares looked wrong against the
  letters. The tone went from 11% to 6% to suit the larger squares. The
  Transparent swatch keeps its diagonal stripe.

- **Default is changed where it is used, and the Ground is the
  Background.** The ground's two colours were set in the Document panel,
  far from the Default buttons that paint with them and from the theme
  that saves them. Double-clicking Default in the Colors panel, or Alt+Down
  on it, now opens the sixteen to choose which slot it is. Default and
  Transparent were wide buttons, though they are pressed like swatches and
  nothing about a button says it can be double-clicked; they are swatches
  now, a palette column wide with their names beside them, lined up under
  the grid. A cell-sized column at the palette's left edge was tried in a
  mockup and was too cramped; headings in place of the Fg and Bg labels
  were tried and the labels kept. The theme's _modified_ and _Revert_ now
  count the pair, which a saved theme always kept but neither looked at,
  and changing it is a colour step on the undo history.

  With the colours gone, the Document panel's group is the rule, its
  margin, the lettering centred on it and the broom: **Border**, with the
  rule's own row called Style. _Erase outside the border_ is last in it,
  as the one control there that acts on the art. And with the word left
  only on the Layers row and one menu item, "Ground" went: the layer is
  the **Background**, as in Photoshop, GIMP, Krita, Aseprite and
  Procreate, and the pair is the **default colours**, as the brush
  already called them and as terminal themes call the two they add to
  the sixteen. "Background" now names a layer and a channel both;
  Photoshop lives with the same, and the phrase "the Background's
  background" never has to be written. The model and the file format
  follow, defaultColors and backgroundVisible, without a migration.

- **Saying what Undo undoes.** The Edit menus, native and in-app, name
  the step: Undo Paint, Redo Change theme. The footer says what happened,
  "Undone: Paint" or "Nothing to undo", until the next step is taken. A
  step can be nowhere on screen (a palette edit, a mask, cells scrolled
  away), and with no word there was no telling what changed or whether
  to press again. Both use the labels the history already kept; the vague
  ones now say more: Move selection, Type text, Make ambiguous
  characters wide. "Undid" and "Redid" read badly and were dropped for
  "Undone:" and "Redone:", which work with every label, long ones too. A
  History panel was left for later: it is a panel of its own, and these
  two places answer the question asked.

- **Footer tooltips.** Hovering a colour chip names the colour the way
  the Colors panel does (Red, ANSI 208, a hex) and the hex it comes out
  as; hovering the character gives its Unicode name and code point. The
  colour naming and the character name index are each in one place now,
  shared by the panels and the footer.

- **Guides off to start with.** The border outline and the thirds are an
  aid to reach for, not something every plate wants drawn over it.

- **The default font, found on every launch.** It was a saved preference
  set by Make default; with Make default gone nothing could change it,
  and an old one stayed forever. It is now the built-in font under the
  real name of the face `monospace` draws in, asked of Chromium each
  launch. That asking had never worked from a fresh profile, for three
  reasons: the probe was `visibility: hidden`, and Chromium names no font
  for text it does not draw; it raced the character panel's own question,
  and each question's DOM.getDocument left the other holding a dead node;
  and in a window not yet drawing, the text could be unshaped when asked.
  The probe is now off the page but visible and laid out first, and the
  main process answers one question at a time. A file whose font is the
  bare keyword opens under the real name.

- **Review of the character picker and the font.** Reset is disabled
  while the plate is in the default font; Make default is gone. Size,
  Spacing, Line and Ambiguous each take a row with one label column, so
  the fields line up and Ambiguous is not cut off. The family list leads
  with a plate's font that is not installed, then the default, marked as
  such. In the picker, Show fallback glyphs went (the Fallback section
  already sets those glyphs apart) and the skin tone select took its
  place, each tone shown on a waving hand. Used lists only what the
  layers draw: the border, the title and the caption are set from the
  Document panel, not drawn, and filled the list with characters nobody
  picked.

- **The Colors panel, second pass.** Back to a section of sixteen for
  each channel. One set under a left-and-right-button rule was tidy, but
  it was a rule to remember on every click, and the two sections say the
  channel by where you are looking. The rule stays where it earns its
  place: Swatches, the one set both channels share. Reset is back beside
  Swap. Swap is off while the background is transparent, because the
  foreground cannot be, and the swap it used to make (transparent coming
  across as Default) could not be undone by swapping again.

  Recent became Swatches. A recent list reshuffles and forgets; a colour
  you went looking for should stay where you put it. Colours still join
  on their own when picked, on the end, up to 32, and leave only when
  deleted. Editing or deleting one is a step to undo, recorded by colour
  rather than by position, so undoing it does not take away swatches that
  joined since.

  The colour window has one title, "Color", whatever it was opened for;
  New beside Current says what is changing. True Color is the familiar
  spectrum and hue bar, with a button through to the system picker. The
  256 Color tab draws the cube looked at down its grey axis, a lightness layer
  at a time, so hue runs around a hexagon. The old 6×36 strip put
  neighbouring colours far apart and its cells were too small to hit. In
  use went: the colours a plate uses are the ones you are already using.

- **Colours beyond the sixteen, and a palette that can be edited.** A
  cell's colour is now a palette slot, a fixed colour from the 256-colour
  table, or a direct RGB value: the three kinds a terminal has, and only
  the first is something a palette decides. The palette stays sixteen
  slots for that reason. A seventeenth would have no SGR code and would
  export as RGB anyway. All three are one integer, so the grid's colour
  channels went from `Int16Array` to `Int32Array` and nothing else about
  a cell changed. The file format is version 6: it carries the plate's own
  palette, and writes a direct colour as the hex it is.

  The palette belongs to the plate, and a theme is a set loaded into it.
  That is what lets a slot be edited without a theme having to exist for
  the result, and why deleting a saved theme changes no plate. Colour
  changes are their own kind of undo step, as the guides are, since they
  touch sixteen strings and no cell.

  The Colors panel is one set of swatches under one rule: left button
  foreground, right button background. The two grids it replaced said the
  channel by where you clicked; a single palette with a switch said it by
  a mode, which is one more thing to be wrong about. Default and
  Transparent are swatches under the same rule, so Reset went: it is two
  clicks now. A left-click on Transparent does nothing, because a
  foreground cannot be transparent and borrowing the click for the
  background would be an exception to the one rule there is.

  ANSI import read an extended colour one number at a time, so
  `38;2;30;40;50` set black on black from its `30` and `40`. It is read
  whole now, in semicolon and colon form. Bold is read as weight and no
  longer brightens the foreground, and italic, underline and
  strikethrough are read at all, so a plate exported and reopened comes
  back as it left. That gives up reading DOS-era art the way it was
  meant, on purpose.

- **Guides at the thirds.** The Guides switch also draws dashed lines a
  third and two thirds of the way across and down the space inside the
  border, or the whole sheet when the border leaves no room. The lines
  carry on into the border's own cells and end in their middles, on the
  outline. The outline itself moved there too, from the outer edge of
  those cells, so it runs where the rule's glyphs would. Unlike the
  border's outline they stay while a rule is drawn, since they are about
  the picture rather than the frame. They fall where the thirds do and
  not on the nearest cell edge, so a third can land mid-cell and the cell
  either side is chosen by eye.

- **Marching ants without the shimmer.** The selection was outlined one
  cell edge at a time, so the dash pattern started over at every cell, and
  with cells no multiple of the eight-pixel period the seams jumped as the
  ants moved. The edges are now chained into closed loops, clockwise round
  the selection and the other way round a hole, each one subpath the
  dashes run on unbroken. The phase also stepped by fractions of a pixel,
  which left dash ends between pixels for the antialiasing to smear; it
  now steps a whole pixel at a time, and the canvas redraws only then.

- **A reference image to trace from.** A picture laid over the plate:
  dropped on the window, pasted, or loaded from the Reference tool's
  options bar, and fitted inside the border at 40% opacity. The tool, on
  K beside Spline, moves it from inside and resizes it from the crop
  frame's own eight handles -- freely by default, Shift on a corner to
  keep its shape, Alt about its middle -- and the arrows nudge it a cell
  or, with Alt, a tenth of one. The options bar has the opacity as a
  slider and a number, Fit, Original ratio and Remove. A switch at the
  foot of the tool column and in the View menu hides it under any tool.
  One picture at a time, saved inside the .plate file as a data URL at
  full size, and drawn over the art and under the grid but never into an
  export. It is not on the undo history: moving the picture is setting up
  the desk. Its place is kept in fractional cells, so a crop carries it
  with the art, and undoing the crop carries it back. There is no
  placement setting, no snapping and no lock, which the mockup had and
  review took out: opacity alone says how much of it shows. The .plate
  format went to version 5. The tool's icon is the switch's grey picture
  sheet in colour.

- **Bold, italic, underline and strikethrough.** Four switches between
  the tools and the view toggles, on Cmd+B, Cmd+I, Cmd+U and
  Cmd+Shift+X, and in a Format menu. They set the style the brush writes
  in, and with a selection they set it on every selected cell as well, in
  one undo step; a click sets rather than flips, so a half-bold selection
  comes out all bold. A style is a fourth channel on the cell, a bitmask
  beside the two colours, and it belongs to the grapheme: it composites,
  merges and is cleared with it, a recolour leaves it alone, and on an
  empty cell it is dropped. The canvas draws bold and italic as faces of
  the plate's font and underline and strike as rules that join along a
  run; block elements are shapes and no style touches them, in the
  picker as on the canvas. The .plate format went to version 4, and ANSI
  export writes SGR 1, 3, 4 and 9 -- though import still reads 1 the DOS
  way, as brightness, since that is what .ans files mean by it.

- **The program is called 『 🎨 Ascii Plates 』, and its icon is 『🎨』.**
  A name in the manner of (´д｀)Edit: a little text art, then the name
  it already had, the whole of it inside the double corner brackets
  Japanese uses for the title of a work. The icon is the name without
  its words -- the artist's palette between the brackets, black Noto
  Sans JP on white with the palette the only colour, set tight the way
  the font's proportional widths (palt) set it. The palette is Apple
  Color Emoji, so the icon matches what macOS shows in the menu bar, and
  generating it now needs a Mac. Executables and release files keep the
  ASCII name ascii-plates, and so do the file format and the bridge, so
  existing documents still open. A packaged build keeps its settings in
  a folder named after the program, so it starts with fresh preferences
  and window placement.

- **A paste can be placed before it lands.** Ctrl+V no longer writes
  into the layer. The block comes in held over the plate -- the same kind
  of held block a selection becomes when it is dragged -- so it can be
  carried to where it belongs first. Enter, a press elsewhere, or a click
  on it sets it down, as one Paste undo step however far it travelled;
  Escape throws it away, since it was never anywhere to go back to. Only
  the selection tools can take hold of a block, so pasting under any
  other tool picks up Select, which is what Paint has always done, and
  the status bar says how to finish.

- **The character count says out of how many.** "135 of 180 characters"
  while the font is hiding characters it has no glyph for, so the gap
  reads at a glance. With Show Missing on, or where the font cannot be
  probed, nothing is hidden and it stays "180 characters". Later it
  became "135 characters (45 hidden)", which leads with what is on
  screen and names the gap outright.

- **Help > About, and the options bar as one strip.** About is a small
  sheet under the app icon: the name, the version read from package.json,
  and the line the macOS About panel carries. The browser's menu bar ends
  Help with it, as does the native menu on Windows and Linux; on a Mac the
  application menu already has the system's own About panel, which says
  the same things, so Help is left alone there.

  The options bar now runs the full width of the window, over the tools,
  the canvas and the panels, as Photoshop, Affinity and Krita have it, so
  everything under it starts on one line and the tools no longer run up
  into the window's corner. It got there by way of an app icon over the
  tool column and then an empty head there; six layouts were mocked up
  from screenshots of the real window before settling on this one.

- **Type and Crop icons redrawn.** The type icon leaned: a bold A on
  the left and a thin blue caret on the right, unequal in weight and
  colour. The crop icon's two interlocking marks merged into blobs where
  they crossed. Eight candidates for each were mocked up beside the real
  toolbar. Type is now the bold capital alone, centred on its baseline;
  a Roman capital with hairline strokes was tried first and dropped.
  Crop is a white sheet with printer's trim marks off its corners, the
  marks a plate is cut down to.

- **Pan, Box and Ellipse icons redrawn.** The glove was the weakest
  drawing in the set, and the box and ellipse said "frame" and "ring"
  rather than what the tools do. Eight candidates for each were mocked up
  at 16px beside the real toolbar. Pan is now the four-way move cross,
  bold, with two-pixel shafts. Box and ellipse are the shape as it lands
  on the plate: a ring of character cells on a five-by-four grid, with
  the ellipse's four corner cells left out. A first version of the cells
  had no keyline and was hard to see against the grey. Of six ways to
  give it contrast, a hard black shadow down and right of each cell won;
  a shared black line round every cell only fits a five-by-three grid,
  and at that size the ellipse reads as a plus sign. icons.md's budgets
  and table follow.

- **Rulers.** A white strip along the top of the canvas and one down the
  left, outside the sunken edge, counting cells from the plate's top-left
  corner -- the zero point -- so a size or a distance can be read off by
  eye. A tick every cell, one as tall every five and every ten, and a
  number every ten; the ten is no taller than the five, so the number is
  what marks it. Only over the plate: nothing negative, nothing past the
  far edge, which gets a plain tick and a number only when it lands on a
  ten. A navy hairline in each follows the pointer anywhere over the
  canvas, at the exact position rather than snapped to the cell. Zoomed
  far out the ticks thin to every two or five cells and the numbers to
  every twenty or fifty.

  View > Rulers on Cmd+R, as every drawing program has it. There was a
  third switch under Grid and Guides in the tool column at first; it
  went, since rulers are set once and left, and its icon is kept in
  `icons.tsx` as `RULERS_ICON`. The web build prevents
  the browser's reload on that chord; the development build's Reload
  moved to Shift+Cmd+R. Toggling moves the view by the ruler's width, so
  the art stays where it was on screen. Three directions were mocked up
  first -- chrome strips, spreadsheet-style cell headers, and rulers
  that also measure the selection -- and the chrome strips won, with
  the changes above.

- **The menus, swept.** Measured against the panels and the tool column
  they sit beside, and against what every paint program puts where.

  _Plate_ is _Document_, for the panel it pairs with. Apply Crop is gone
  from it: it was the crop tool's Enter, which is also its Apply button,
  and a tool's gesture is not a command on the document. Erase Outside
  Border joined it, since the broom for the margin is a thing done to the
  sheet. File gained Revert to Saved, offered only for a file on disk
  with changes since -- the roadmap had it down as a missing basic, and
  the browser build, which never has a path, never offers it. Layer
  gained Move Layer Up and Down on the brackets every paint program uses
  for layer order, the four mask operations the panel has, and Show
  Ground, which is the ground's eye and so the transparency view. Help's
  Keyboard Shortcuts took the slash. Paste As is Paste Mode, and sits by
  Paste as the way a paste will land.

  The switches are switches now. A native menu is a picture taken when
  it is built, and the old one said "Show Grid" whatever the grid was
  doing. The renderer tells the host which switches are on whenever one
  changes -- and only then; the editor changes state on every pointer
  move -- and the host builds the menu again, so Grid, Guides, Splines
  and Show Ground are checkboxes that are ticked when they are on, the
  paste mode is three radios with one chosen, and Revert is greyed when
  there is nothing to go back to. The in-app bar, which has no submenus,
  draws the same tick in the margin of a checked item, and names the
  paste modes as three items in a group rather than one submenu.

  The web build's keyboard took the native menu's accelerators it had
  been missing: the quote and the semicolon for the grid and the guides,
  the brackets for layer order, the slash for the sheet.

- **Nothing reads an old file, and the Document panel is called that
  inside too.** The format had grown three generations of reading code
  -- canvas defaults that could defer to the theme, a border with a Show
  flag and colours, lettering with alignments, four-sided insets, and a
  plate with no font in it -- all of it for files that do not exist: no
  plate was saved before the format settled. It is gone, and each field
  is read as it is written today. The panel id "plate", kept so a saved
  column order would hold, was holding nothing either; it is "document"
  now, which is what the panel is.

- **The View panel is gone, and its three parts went where they belonged.**

  The font went into the Document panel, and into the file. A plate's
  proportions are the font's -- the same grid at a different cell width
  is a different picture -- so a plate opened under another font than it
  was drawn in was wrong with nothing recording what it should have been,
  which the roadmap had called the gap most likely to cause real loss.
  The font is part of the plate now, saved at format version 3; the
  preference is the font a new plate starts with and no more, with
  _Reset_ to take it and _Make default_ to set it from the plate in hand.
  A plate saved before opens in the preferred font, which is the one it
  was being shown in anyway.

  Grid and Guides went to the foot of the tool column as two toggle
  buttons under a groove, in a single column down the middle, drawn on
  the same sixteen-pixel grid as the tools: the same framed sheet twice,
  with the cell grid ruled across it or the border's place dashed on it.
  They read as a family apart from the tools, told apart by what is on
  the sheet. They were checkboxes in the one panel that started folded,
  which put the things a drawing session reaches for most behind a
  click; a toggle beside the tools is where every paint program keeps
  them. Splines had a toggle there for a day and lost it: the Spline tool
  shows them, and the View menu keeps the switch for seeing them under
  the other tools.

  The zoom field went altogether. The status bar reads the zoom out, the
  View menu steps it, and the wheel and the pinch set it under the
  pointer; a field for typing a percentage did not justify its row.

  With nothing left in it the panel came out. Its id lives on as
  "plate" for the Document panel, so a saved column order keeps its
  place.

- **"All" in the character picker no longer stops the app.** It took a
  few seconds, and not because of the list: scanning eleven thousand
  catalogue entries is milliseconds. The cost was the glyph probe that
  hides characters the font cannot draw, and within that, the first
  shaping of each character the font stack had never seen -- finding
  which font has it and laying it out -- which happens once, whichever
  call does it first. Measured in the app, per two thousand fresh
  characters: `measureText` 220 ms, `fillText` 612 ms, and reading the
  pixels back after a draw 28 ms. The read-back was never the problem.

  Two changes. The probe asks for the metrics first -- the advance and
  the four edges of the ink -- and a glyph whose box is not the tofu's
  box is not the tofu; only the handful that measure the same, a full
  block and a few box-drawing pieces, are drawn and read, and by then
  they are shaped. The shortcut is trusted only where the canvas shows
  it can tell: every missing probe measures alike and the letter
  differs, so a canvas without bounding boxes takes the old road. That
  took All from a few seconds to about one and a half.

  A second and a half in one render was still a second and a half the
  app stood still for, and the "Measuring" notice meant to cover it
  rarely painted, because React began the long render before the browser
  had drawn the short one. So when a list holds characters the probe has
  not yet answered for, the picker measures them a twelve-millisecond
  slice at a time, yielding through a MessageChannel between slices --
  a nested `setTimeout(0)` is clamped to four milliseconds and a hundred
  of those is half a second of waiting for nothing. The pointer keeps
  moving, the notice shows and counts up, and the old list stands until
  the new one is ready: 1.6 seconds end to end against 1.4 standing
  still, with no task over fifty milliseconds on the main thread. A list
  the probe has already answered for -- every search after the first,
  every category seen once -- is filtered in the render as before, with
  nothing to wait for.

  Dropping All, which was on the table, would have hidden the most
  visible case and left a one-letter search, which matches thousands of
  names, just as slow.

- **Canvas Size… in the Plate menu.** The same two numbers the Document
  panel holds, in a sheet of their own, so the size can be changed with
  the panel folded or scrolled away. The fields are a draft until Resize
  or Return; Cancel, the close button and Escape leave the plate alone;
  a number past the limits is clamped rather than refused with a
  tooltip. The note under the fields says the one thing two numbers do
  not: the art stays anchored top-left, and room on the left or the top
  is the crop tool's to add.

- **The canvas follows the display's density.** Moving the window to a
  screen of a different pixel ratio -- unplugging an external monitor,
  shutting a lid with one attached -- left the plate drawn small in the
  top-left corner with the stale picture around it until a resize
  happened to fix it. A ResizeObserver never fires for that: the element
  is the same size in CSS pixels, only the ratio under it changed, so
  every draw painted at the new ratio into a backing store sized for the
  old one. Every draw checks the store against the ratio now, and a
  media query on the current ratio redraws the moment it changes.

- **The spline tool starts straight.** Most guides are the centre line, a
  third or a diagonal; a curve is the exception and one click on the
  bar, where a straight line from a tool that started curved was a
  correction at the start of every guide.

- **The sheet is a layer, and Default means the ground.** Two asks that
  turned out to be one: seeing which cells a layer has painted, and giving
  the border and the lettering a place in the stack where everything else
  already was.

  The composite had been dressing the border and text as a locked layer
  and putting it under the art since strokes were allowed across the
  frame; the Layers panel listed one row fewer than the stack had. It is
  shown now, as **Ground**, under a divider, with an eye, a pin where the
  padlock would be, and nothing else -- it cannot be painted on, moved,
  deleted or selected, and its settings are not on its row but in the
  Document panel, which is the Plate panel renamed for what it holds: the
  size, which is the document's, and the ground, which is everything else
  about the sheet.

  The ground is two palette slots and an eye. Its background is the paper
  and its foreground is the ink the rule and the lettering are drawn in,
  which took six colour controls away -- the border's colour and
  background and a colour and background each for the title and caption,
  two of which had never had a control. The title and caption are centred,
  which took six alignment buttons away. The Show checkbox is gone too:
  hiding is the eye's job, and since the eye hides the lettering along
  with the rule, a plate that wants a caption and no rule sets the border
  to _None_. Invert canvas went with the canvas defaults it inverted;
  pick the two colours. Style and inset are called Border and Margin.

  Hiding the ground is the transparency view, and there is no other. The
  cells no visible layer has given a background to show a checker in two
  tones of the paper, half a cell per square, so it lands on the cell
  boundaries and cannot crawl under a zoom. It is drawn under the glyphs,
  so one mark covers both kinds of transparency: ink on checker, or a flat
  cell with no glyph. The eye is saved with the plate and honoured in the
  export -- a PNG made with the ground hidden has a transparent
  background, and the text and ANSI exports leave those cells to the
  terminal -- because an eye that meant one thing on screen and another in
  a file would be two switches wearing one icon. Alt-click an eye to see a
  layer alone; it is every other eye flipped, not a mode, so alt-click
  again brings them back.

  Default stays Default. It is what terminals call SGR 39 and 49 and what
  the cell exports as, and renaming it would have changed a word everyone
  had learned for no change in meaning. What changed is what it points
  at: the ground's slot for that channel, rather than a canvas default
  that could itself defer to the theme. The theme sets the ground once,
  when it is chosen, and the three-step chain is two. The Default buttons
  show the colour they stand for. The flattened grid keeps Default on the
  cells that carry it, rather than resolving it, so that ANSI export can
  still say "the terminal's own colour"; the renderer, the previews and
  the panels resolve it against the ground.

  The file format is at version 2. A version 1 plate opens as it looked:
  canvas defaults become the ground, a default that deferred to the theme
  takes the theme's slot, a border that was switched off becomes a border
  of none, and the colours and alignments the rule and the lettering used
  to carry are read past.

  The open padlock was redrawn while the row was open. The old one lifted
  the shackle a little, which at twelve pixels was a shut lock with a
  hairline gap; the new one swings the shackle clear of the body, so the
  two differ in silhouette. The eye is drawn fuller, and shut is a lower
  lid with lashes rather than a slash. _Clear margin_ is _Erase outside
  the border_, which says what it erases and where. The View panel's
  _Guides_ was briefly _Border outline_, the splines having taken the
  word in prose; it is Guides again, since nothing on screen calls a
  spline that.

- **A wide glyph is a brush of its own.** Three things that all came
  back to the same fact: a double-width character occupies two columns,
  so only every second column can start one.

  The nib ladder's fifth rung is six across by four down rather than
  eight by four, and two of the rungs are cut from a wider block when the
  brush is loaded with an emoji: the small one from four columns by two,
  and the wash from eight by five. A nib counts cells, and a nib measured
  for narrow glyphs lays down half as many wide ones, so the two rungs
  whose whole purpose is coverage came out thin. The other three keep
  their block -- one cell is one glyph wherever it starts, three cells is
  a mark rather than an area, and the disc is a silhouette that widening
  would make bigger without making rounder. The nib on the state is still
  the narrow one, because that is the button; `nibFor` is what every
  measurement against the plate asks first.

  Strokes now lay their wide glyphs on a lattice. A stroke is not one
  call: it arrives as a press and a pointer move for every cell the hand
  crosses, and a nib makes it worse, because each event widens to a whole
  block that travels with the pointer. The run used to remember only the
  last glyph on each row, so a block that had shifted along by one
  anchored its next glyph across the tail of the one already there --
  detaching it, and leaving half a character behind. That is the brush
  pushing emoji around and erasing them as you drag. `RunPhase` is now
  the gesture's lattice rather than a row-by-row frontier: the first wide
  glyph it manages to lay fixes the column, and every one after it starts
  an even number of columns from there, whatever the block has done in
  between. Taken from the first glyph laid rather than from the cell the
  stroke began on, so a stroke begun where no wide glyph fits -- the last
  column of the plate -- does not spend its whole length a column out of
  true.

  And the tool cursor traces the glyphs rather than the block. It used to
  take the nib's cells and add a spill column to each, which drew nine
  columns around an eight-column nib: a column the stroke would never
  reach. Erase and the dropper lay nothing of their own and still fall
  back to the block, widened by whatever is already underneath.

- **A crop press that misses the frame does nothing.** It used to throw
  the frame away and drag a fresh one out from under the pointer, which
  is a jarring amount to lose to a click that merely went wide -- and
  there was nothing to gain by it, since the frame is armed around the
  whole canvas and every edge of it has a handle. `CropGrip` is down to
  the handles and the frame itself, the cursor out there is the plain
  arrow rather than a crosshair promising a gesture, and `pointerUp` has
  nothing left to settle.

- **The crop tool is a frame you can take hold of.** Picking it up puts
  a frame around the whole canvas, with handles at the corners and the
  middle of each edge. Drag a handle and that edge moves; drag inside and
  the frame travels whole. Enter, Apply or a double-click inside cuts the
  canvas to it; Esc or Reset puts it back around the sheet.

  Dragged outwards it lets the canvas out rather than trimming it, and
  that half cost almost nothing: `cropPlate` copies out of the old grid
  and leaves whatever has no source blank, and its border arithmetic
  already handled a rectangle starting at a negative coordinate. What
  stopped it was a clamp in the gesture, pinning the drag to the plate.
  So one tool now does both halves of sizing a canvas, and it is the only
  way to add room on the left or the top -- the Plate panel's two fields
  anchor the art at the top-left and always have.

  The frame is on the state rather than in `drag`. A pending crop used to
  live in the one field every gesture in the editor writes over, which is
  why it could not be adjusted, did not survive much, and had to be
  dragged again from scratch for the sake of one column being wrong.
  `drag` now holds what it says it holds: which handle is in hand, the
  frame the delta is measured from, and the frame to put back if the drag
  is cancelled. Measuring from where the press found things is also what
  makes a drag that doubles back land exactly where it started.

  Handles are hit in pixels rather than in cells. A handle is chrome --
  the same nine pixels at 25% zoom as at 1200%, where one cell is forty
  pixels across -- so the cell it happens to sit on says nothing about
  whether the pointer is on it. The gesture layer carries the cell
  metrics for it, which it can well afford: it was already deriving the
  shape tools' aspect from exactly those two numbers.

  One fault fixed on the way. A layer's stencil came out zero-filled over
  ground a crop brought in from outside the old grid, and zero means
  hidden -- so paint laid on the new strip would have done nothing, with
  nothing on screen saying why. Nobody had met it, because until now a
  crop could not bring any ground in. New ground comes in open: a stencil
  is a decision taken about the art that was there, and land added beside
  it was never part of that decision.

- **Delete deletes the guide, from the key the keyboard calls Delete.**
  Pressing it on a selected spline erased a cell instead. On a Mac the
  key labelled Delete is the one that sends `Backspace` -- forward
  delete is Fn and that key, which most keyboards do not have at all --
  and under the Spline tool `Backspace` was still the key that erases a
  cell and steps the cursor back. So the tool's only destructive key
  was one nobody was pressing, and the key everybody was pressing was
  quietly editing the artwork underneath.

  Both keys now give the same answer, out of one function rather than
  two branches that could drift: mid-path they take back the point just
  placed, and otherwise they remove whatever is selected -- the point,
  or the whole guide when it was taken hold of by its curve rather than
  by one of its handles. The test presses both, and checks that neither
  writes to the plate.

- **The path shows where it is going, and the handles answer before
  they are pressed.** Three things the spline tool was short of once it
  had been drawn with.

  A path being drawn now trails the pointer: the stretch the next press
  would add, dashed, and the real stretch rather than a chord to the
  cursor -- with a curve that interpolates its points, where the next
  one lands changes the shape of the one before it, so a straight line
  would be promising something else. Only three points decide that
  segment, so only those are splined.

  A handle under the pointer grows and fills. A control point is a five
  pixel square, which is a small target; one that answers before it is
  pressed is a much larger one. Both of these want the pointer to the
  pixel rather than to the cell, so the Spline tool tracks it that way
  and no other tool pays for it.

  And Escape abandons a path instead of finishing it. It was meant to
  finish one -- but the edit that would have wired it never applied,
  because the crop rework had changed the lines it was matching against
  and the replacement was made without checking, so Escape did nothing
  at all. Finishing is what Enter and a double-click are for. Escape is
  the back-out key everywhere else in this editor, and now it is here
  too, with a test over the real key handler rather than over the store
  method behind it.

  The switch that shows and hides them is on the tool's own bar as well
  as in the View menu, and it is absolute now: hidden means hidden,
  under every tool including this one. A switch that one tool quietly
  ignored would be a switch you could not trust. Picking the tool up
  turns them back on, so the only way to hold it with nothing on screen
  is to have just said so.

- **The plate carries the lines it was composed on.** A spline tool:
  construction lines drawn over the artwork and never into it. A plate
  is composed before it is drawn, and the arcs, diagonals and thirds a
  scene is built on cannot be sketched on a grid of fifty columns in
  its own medium -- by the time enough glyphs are placed to see the
  curve, the curve has been committed to.

  The curve is centripetal Catmull-Rom. It interpolates its control
  points, which is the whole reason it is not a Bezier: a guide is a
  sighting line, and placing a point should be placing the curve rather
  than placing two handles to argue with. The centripetal
  parameterisation is what stops it cusping where two points sit close
  together, which they do.

  The geometry is done in aspect-corrected space. A cell is half as
  wide as it is tall, so a curve computed in cell space and stretched
  into pixels is not the curve that was drawn: the parameterisation
  comes out wrong and the curvature piles up on the horizontal runs.
  The same correction the shape tools make for a squared-off drag.
  Uniform Catmull-Rom is affine-invariant and could have skipped it;
  centripetal is not, and centripetal is the one worth having. One
  sampler draws the curve and hit-tests it, so what can be grabbed is
  what can be seen.

  Click to place points, drag one to move it, alt-click to take one
  away or to put one on the curve, double-click to kink it. Three rules
  behind all of that. Press-and-drag always places and then adjusts, so
  a point is held by the pointer until release whether it is new or was
  already there, and there is no separate "now move it" mode. Alt is
  the structural modifier, as it is in the selection tools where it
  subtracts. And a press on nothing starts a path, because that is the
  only thing it could mean.

  The curve is one pixel wide in both of the states it is seen in:
  magenta with its handles while the tool is in hand, because then it
  is the thing being worked on, and a grey hairline under every other
  tool, where it is a line to draw along and anything more insistent is
  in the way of the drawing. Tension is three presets rather than a
  number, the way the nib is five whole nibs rather than a shape
  crossed with a size -- and Straight is not a throwaway rung, since a
  tension of nought is the polyline through the points, which is how
  the centre lines and thirds get drawn out of the same tool.

  The guides live on the plate, not in preferences: a guide is a fact
  about one composition and not a setting the application is in. Undo
  gets a third entry kind rather than reusing the whole-plate snapshot,
  which clones every layer grid twice -- right for a crop, wrong for
  dragging a control point. A path being drawn is held out of the
  document the way a lifted block is, and lands as one step when it is
  finished, so undo during drawing is not a per-click stutter and a
  path of one point is discarded rather than kept.

  They are drawn from the preview layer, which is the whole of why they
  cannot reach an export: `png.ts` builds a scene and never runs that
  layer, so there is no flag to remember to turn off. The end-to-end
  test exports the same plate twice, with a guide across it the second
  time, and compares the bytes.

  The crop rework settled four of the mechanics in advance and they
  were copied rather than reinvented: a DOM-free geometry module, a
  standing object drawn from state rather than from a drag, a press
  resolving to what it took hold of before anything moves, and
  hit-testing in pixels because a handle is chrome and does not zoom
  with the artwork. The four numbers both of them measure against are
  now one `GridView` in `metrics.ts` instead of a copy each.

- **The record moved out of the way of the work.** Done had grown to
  some seven hundred lines above two open items and a pair of parked
  ones, so the file you open to find out what to do next was almost
  entirely what had already been done. The split is by whether a thing
  is still live rather than by what it is about: TODO.md is what is open
  and what is parked, and reads in a glance; this is everything settled,
  which is worth keeping -- the reasoning in these entries is why the
  code looks the way it does -- but is not worth carrying into every
  conversation that starts with "what's next".

- **One list, under the name the other one had.** The parked-for-later
  file had gone stale, and two lists meant deciding which one a thing
  belonged on before it could be written down. So the parked items came
  back into the open list, under "Not yet but likely next", and the file
  they had been in took the other one's name. (The split above is a
  different cut: finished against live, not parked against current.)

- **A solid fill is solid, with no pale lines through it.** Two separate
  faults put white hairlines through a plate filled with black, and from
  the outside they looked like one.

  A block element was set as text. Menlo's FULL BLOCK is an em tall and
  the cell is the font size times the line height, so a wall of them on
  the default 1.2 came out in stripes; and where the ink did cover the
  cell, two neighbours' antialiased edges composited one after the other
  left a quarter of the background showing between them. Neither is
  something a font can be asked to fix, because a block element is not a
  letter -- it is a statement about which part of the cell is filled. So
  the renderer fills the rectangle the character names instead, on the
  same snapped grid the backgrounds use, and the halves, eighths and
  quadrants tile against each other and against the full block exactly.
  The shades are left to the font: they are textures rather than
  rectangles, and a flat tint would throw away the dither that is the
  whole point of them.

  And the background runs were snapped to a whole CSS pixel, which is
  not a whole pixel anywhere the display ratio is not an integer -- a
  150% laptop, or a window the browser's own zoom has been applied to.
  Halfway through a real pixel is exactly where a seam appears, so the
  snap goes to the device grid now, and the canvas passes the ratio it
  is already scaling by. An export draws at 1:1 and says nothing.

  Both snap against one shared geometry, so a preview lands on the edges
  the scene under it was drawn on, and the block under the pointer is
  the shape that arrives.

- **The character grid has the same gap below it as above.** The row
  under it holds the count and the 2x and Insert buttons, and
  `.row + .row` says nothing about a row whose neighbour above is not a
  row -- so the buttons sat hard against the grid's sunken edge, reading
  as part of the box rather than of the panel. The gap is the grid's
  own now, in the stylesheet and on both sides, rather than a top margin
  set inline with nothing to answer it.

- **A panel can be pulled out of the sidebar.** Any of the five -- Colors,
  Characters, Layers, Plate, View -- lifts out of the column and floats
  over the canvas, which is what the character picker in particular has
  always wanted: it is the tallest thing in the sidebar and the one you
  most want beside the drawing rather than off at the edge.

  The title bar does both jobs. A press that goes nowhere is a click and
  folds the panel as it always did; a press that travels three pixels
  picks it up, which is the same bargain the Type tool's own press makes
  on the canvas. The button beside the chevron is the explicit way in and
  the only way back out by keyboard. A loose panel has no chevron at all:
  there is nothing to fold -- one out over the canvas is one being used,
  and a panel pulled out while shut would be a title bar with no control
  left to open it -- so floating opens it and the title becomes a grip
  and nothing else.

  Dropping a panel on the column puts it back at whatever height it was
  let go, which is also the only way the column gets rearranged. A drop
  lands above the first panel whose middle the pointer has not passed, so
  the order is said as a neighbour rather than as an index -- the panels
  in the column are only the ones not floating, so a position counted
  among them is not a position in the order. The dock button returns a
  panel to its own place instead, leaving the order alone.

  The line that says where it would land is drawn over everything rather
  than in the column, because a panel is nearly as wide as the column it
  came out of and a mark left among the panels would sit behind the very
  thing it was telling you about. Which also means it is almost never
  seen against the column at all: the grab is on the title bar, so the
  line falls across the carried panel, and across its own title nine
  times in ten.

  So it is an etched slot in the chrome's own language rather than
  anything laid on top -- a groove around the dither the scrollbar track
  is drawn in, which is what empty space waiting to be filled already
  looks like here. The groove is what reads against grey and the dither
  is what reads against the navy of a title bar, and it does not have to
  shout in either place. A black bar in a white halo was the first
  drawing, and was legible in the way a road sign is legible.

  Neither control in the title bar takes the pressed treatment the rest
  of the chrome's buttons do. There is no bevel to invert, and the global
  rule's padding shift -- which is how every other button sinks -- slid
  the title five pixels sideways under a pointer in the middle of picking
  the panel up.

  A loose panel's title bar is navy. That is one of the few places colour
  is spent here and it is doing the work this chrome has always had it
  do -- a bar in the highlight is what the era meant by a window, as
  against a heading inside one -- so five grey titles in the column and
  one navy over the canvas is the whole distinction, read without looking
  for it.

  Floating is a portal rather than a second component, so a panel keeps
  its place in the React tree on the way out and nothing above it sees the
  move. The column renders from the stored order and keys the list by
  panel, which is what makes a rearrangement a move rather than a rebuild:
  the character picker would otherwise lose its search, and re-measure its
  grid, every time something above it was shifted.

  Where each one is, and the order they stack in, lives in preferences
  beside the font and the hotkeys, so a layout outlives the session. The
  floating stack is renumbered 0..n-1 on every change rather than counted
  upwards, because the number is added to a z-index and the modal is at 50. A stored order is taken as a preference rather than as a fact --
  anything unrecognised or repeated is dropped and anything missing goes
  on the end, so a file written by another build still opens with every
  panel somewhere.

  The one thing the sidebar had to give up is its width being written
  down: it is derived from what a panel lays out in now, because a panel
  that changed width on the way out would make the character grid recount
  its columns in mid-air.

  Still open: the column does not scroll itself while a panel is held
  over it, so rearranging a column taller than the window means folding
  something first.

- **A nib has a shape as well as a size.** The square block was the only
  answer worth having while a wider nib meant a thicker line -- a line
  has no corners to lose -- and it stopped being the only answer when the
  nib started laying background colour down, because a wash is an area
  and an area built out of squares has a staircase along every edge. So
  three, in `nibOffsets`: the block, a disc and a cross. The disc is the
  ellipse tool's own stencil at nib size, so a dab and a dragged-out
  circle of the same size are the same cells; the rule is written out a
  second time rather than imported, because the dependency runs the other
  way, and a test holds the two copies to each other. The cross is the
  pointer's own row and column, two cells thick on an even block, which
  has no single middle to run them down. At the bottom of the ladder they
  collapse into each other -- at one and two cells all three are the
  block, and so is the disc at three, a curve through the centres of a
  three-cell grid missing no cell -- which is the grid's doing rather
  than a gap in the set.

  Size became Nib on the bar, and for a day it was a shape chooser beside
  the size ladder. That was a grid pretending to be a choice: three by
  five is fifteen buttons for ten different nibs, since the shapes come
  to the same cells at one and two and the disc is still the block at
  three. So the bar offers five whole nibs instead, one rung per width,
  each in the shape that width is good for -- the block at 1 and 2, the
  cross at 3, the disc at 5, and a block again at the top for a wash.
  `[` and `]` walk the rungs, carrying the whole nib with them.

  That last one is eight across by four down rather than eight by eight.
  A nib has a width and a height now, not one size: the first four rungs
  are square in cells, which at a mark's scale nobody reads the
  proportion of, but the largest covers enough ground to read as a shape,
  and the shape it should read as is a square -- which on a grid of
  half-width cells is half as many rows as columns.

  The model behind it stayed orthogonal: any shape at any width and
  height from 1 to 16 is still a legal nib, which is what lets an old
  session hold one that has no button. `NIBS` is the list the bar offers, not the range it
  allows. Every button draws the nib it sets, cell for cell, from
  `nibOffsets` rather than from pixel art, so a mark cannot fall out of
  step with what the tool lays down -- and only each mark's width is
  written down, its height following from the nib, so the one rung that
  is not square in cells is the one that draws a square. The longest line
  on the bar, the Box, measures 470px in the 574px the canvas column has
  at the window's own minimum width -- 74px back from where the grid left
  it, which is most of what the nib ever cost the strip.

  What settled the five was drawing all fifteen and looking at them,
  including with an emoji in the brush. A wide glyph is two columns, so
  the run writes one and steps over the next -- which on an odd nib
  leaves the last glyph hanging a column past the footprint and the
  silhouette lopsided, and on an even one divides the width exactly. The
  two sizes a wash is actually painted at, 2 and 8, are the even ones. The canvas cursor traces the same
  silhouette edge by edge instead of stroking the bounding box, since a
  round nib outlined as a rectangle promises corners the stroke will not
  fill.

- **The bar carries a tool's commands as well as its options.** Paste mode
  is on the three tools whose business is a block of cells rather than a
  stroke -- the stamp puts one down, and the two selection tools are how
  one is lifted and where Ctrl+V lands it. It keeps its place in the Edit
  menu too, because Ctrl+V works under any tool and its mode has to be
  reachable from wherever you are. Alongside it, the one or two commands
  that are part of a tool's own gesture: Apply on the crop, Fit and
  Center on the pan, All and None on the two selection tools.
  Nothing else -- the line is that you must reach for it _while that tool
  is in your hand_, or the strip becomes a second menu bar. Center is new;
  `requestFit` and the counter behind it are now a `viewRequest` that says
  which of the two it is asking for, so centring can leave the zoom alone.

- **A move is not over when the mouse comes up.** Releasing wrote the
  block into the layer, which made the obvious next thing -- nudge it once
  more -- quietly destructive: the second drag lifted whatever was in the
  selection now, which is the block merged with whatever it had just
  landed on, and each release was another undo step. The cells are held
  instead. `EditorState.floating` carries them, out of the layer, through
  the release and through as many further drags as you like; the erase
  that lifted them sits in an open stroke transaction, so the lift and
  the eventual landing commit together as one step called Move. Escape
  puts them back where they came from -- there is nothing to undo, because
  nothing has happened yet.

  What sets them down is everything that would otherwise have to work
  around them: a press that is not on the block, a tool that cannot hold
  a selection, a key that edits, choosing another selection, a copy, a
  save or an export, and every structural change to the plate. That last
  one is a gate rather than a list: `restructure` takes a thunk instead of
  a plate, so a crop or a resize cannot be computed from a plate that
  still has a hole in it. Panning and the two selection tools keep the
  block in hand, which is the same line `keepsSelection` already drew.

- **A move lands the way a paste lands.** Dragging a selection somewhere
  else stamped with "transparent" written into `interactions.ts`, whatever
  the rest of the editor had been told -- so the one setting that governs
  how a block of cells covers what is under it was obeyed by two of the
  three ways of putting one down. A move is the third. The rule itself is
  out of `stampGrid` as `stampLands`, which is now also what both previews
  ask: the ghost under the stamp tool and the block a move is carrying
  show the cells that will really arrive, so a block dragged in "under"
  visibly gives way over artwork it would not survive, and a blank that is
  about to clear something is washed the way the eraser's preview washes.
  A blank landing on an empty cell is left alone, since it changes
  nothing and a preview of nothing is a lie about an edit.

  The three modes keep their short names on the bar and are called "Paste
  transparent", "Paste over" and "Paste under" to a screen reader: the
  Colors panel has a Transparent of its own, meaning a background slot
  that lets the layer below show through, and one word cannot be both.

- **Tool options live on a bar above the canvas.** Size and shape style
  were in the toolbar column, the channels a stroke writes were a fieldset
  in the Colors panel, how a stamp lands is still three items in the Edit
  menu, and whether a marquee replaces or adds has never been anything but
  a modifier key -- which was not a decision anybody made, just the place
  each one happened to be invented in. There is one home for them now, and
  a grammar: the toolbar says which tool, `src/ui/ToolOptions.tsx` says how
  it behaves. The bar is twenty-five pixels whatever is on it, so the
  canvas never shifts; a tool with no options still names itself. The
  steady segments come first and the conditional ones trail -- Writes, then
  Style, then Size -- because Style can take Size away, and a segment that
  vanishes must have nothing after it to drag along. The longest line
  today, the Box, measures 491px in the 575px the canvas column has at the
  window's own minimum width. The exercise behind it, with the four
  proposals drawn at 1:1, is at
  <https://claude.ai/code/artifact/b1806859-5612-4156-9a38-6b569cfd5877>.

- **The nib is five buttons, each drawing the nib.** A number in a column
  of icons said nothing about what it counted, could only be reached one
  click at a time -- sixteen was fifteen presses -- and moved down the
  column whenever a shape tool put a style pair above it. It is a ladder
  now: 1, 2, 3, 5, 8, in `TOOL_SIZES`, which is not a sample of the range
  but the range itself. A wider nib is not a heavier line here, because a
  cell holds one character: widening it writes the same character into more
  cells, which is a different job and a rare one, so the control should be
  cheap to glance at rather than precise. Each mark is twice as tall as it
  is wide, which is the shape a square-in-cells nib actually leaves on a
  grid of half-width cells -- the thing the old readout could never say.
  `[` and `]` walk the rungs rather than stepping by one.

- **Which channels a paint writes is the tool's business.** The Apply
  fieldset has left the Colors panel for the bar, as Writes, and it is no
  longer a uniform row of three: `writableChannels` is traced from what the
  store actually honours. The brush, the line, the two shapes and the fill
  offer all three; Type offers Fg and Bg only, since it writes whatever the
  keyboard sent; Erase clears a cell outright and never looks, so it has
  none. Toggle buttons rather than checkboxes -- the same voice as every
  other control on the bar, in two-thirds of the width.

- **A selection lasts as long as the tool that made it.** Select
  something, reach for the eraser, and the ants went on crawling over
  artwork that had nothing more to do with them -- which reads as a claim
  that the next thing erased will somehow be about that rectangle.
  Choosing a tool now drops the selection unless the tool is one of the
  two that make one, or the one that moves the view: panning is the
  window rather than the artwork, which is why space-drag pans without
  changing tool at all, and losing a selection for having scrolled to
  look at something would be a strange price. Only an outright change of
  tool does this; the handoffs between Type and Select already set the
  tool and the selection together. What it costs is painting clipped to a
  selection, since taking up the brush is what clears it -- masks are the
  feature for stencilling a layer, and they are kept on the layer,
  invertible, and still there tomorrow.

- **The footer's selection cell reads from the left, and counts the drag.**
  The marquee icon standing in for a caption had to be hidden when there
  was nothing selected, and its space was held either way, so "no
  selection" sat clear of the left edge looking like a figure
  right-aligned under a missing label. The word "sel" costs the same room
  and is there in both states. The size is now shown while the marquee or
  the lasso is still being dragged, too, which is when it is worth most:
  it is the one dimension readout for a gesture that is entirely about
  choosing a size.

- **The character picker has a 2x.** A catalogue of box rules, arrows and
  dingbats is mostly things you have to look closely at to tell apart, and
  a 19px cell is not a close look. The toggle beside the count doubles the
  cell, the row and the character together, off one multiplier that the
  windowing arithmetic and the stylesheet both read -- the cell's two
  measurements are handed to the CSS as custom properties rather than
  written out a second time there. Twice the row and half the columns
  would otherwise land the same scroll offset about four times further
  down the list, so the character at the top of the frame is remembered
  and put back.

- **Full screen on macOS belongs to macOS.** Two attempts went into
  keeping our own row and getting rid of the system's: dropping ours only
  on macOS, then throwing the old `NSFullScreenMenuItemEverywhere` switch
  before the menu is built. A current macOS does not honour that default,
  so both rows survived -- the system's on Globe-F, ours on ⌃⌘F. There is
  no third thing to try: AppKit puts an "Enter Full Screen" into any menu
  named View, and a Mac app has a menu named View. Its row is the better
  one anyway. It says Enter or Exit rather than Toggle, which is the state
  the window is in rather than the thing the row does; it sits at the foot
  of the menu, where every Mac app keeps it; and it carries the shortcut
  this version of macOS has settled on. So the template adds none on
  macOS, and the only one there is the system's. Windows and Linux insert
  nothing of their own, so there the template still supplies it.

- **The shape tools put no glyph under the pointer.** Every other tool
  that outlines the hovered cell writes that cell the moment you press.
  The box and the ellipse do not: the ellipse's is the centre, which is
  the one place on the shape certainly left empty, and the box's is a
  corner that is not a corner until the drag begins. So the outline and
  the character in it were a promise about a cell nothing was going to be
  written to. Both are gone, and once a drag is under way each shape
  already previews every cell it will set down, which was always the
  better answer.

- **The ellipse reaches the pointer, not the corner of the box around it.**
  Taking the drag's two offsets as the two radii is the obvious reading of
  "drag out a radius" and it is right only along an axis: an ellipse is
  inscribed in its box and touches it at four points, so a diagonal drag
  left the curve a long way inside the pointer -- 41% of the way back to
  the middle, for a circle. The radii are solved for instead, from the one
  thing the gesture says: the curve goes through here. That leaves a
  degree of freedom, since many ellipses pass through a point, and it goes
  on keeping an axis drag meaning what it always meant --
  `a = sqrt(u(u+v))`, `b = sqrt(v(u+v))`, which puts the pointer on the
  curve by construction and collapses to all-reach-one-way when the other
  way is nought. Shift asks for a circle, so nothing is left to solve:
  both radii are the distance to the pointer. The stencil's own half cell
  is taken off before the radius is rounded, and it is rounded up, because
  of the two whole cells a radius can land on only the larger still has
  the pointer inside the shape.

- **The scrollbar is part of the frame, and its gutter is always there.**
  Opening the last panel on the right summoned a scrollbar, which took its
  width out of the panels and shifted every row in the column sideways at
  exactly the moment there was most to look at. The sidebar and the
  character grid are `overflow: scroll` now, so the gutter is reserved
  whether or not anything needs it -- and since the bar is permanent it had
  to stop looking borrowed. It is drawn in the chrome's own three greys: a
  dithered track, a raised thumb and a square button with a triangle at
  each end, which is the scrollbar the rest of this window was designed
  beside.

- **The marquee in the footer means there is a selection.** It was shown
  muted the rest of the time, which is a picture of a selection that is not
  there. It is hidden instead, and its space is held, so nothing after it
  moves as one comes and goes.

- **The current character sits on white.** Most of what gets picked out of
  the catalogue is emoji, and an emoji is a small colour picture drawn to be
  read on a light page; several of them all but disappear against the
  frame's mid grey. The readout is a white field the height of the cell,
  which is also the box the glyph is seated in, so the measuring that keeps
  a tall rule clear of the edges still measures the right thing.

- **A shape's guide runs through its cells, not around them.** The dashed
  rectangle and ellipse were drawn on the bounding box, half a cell clear of
  every glyph they were describing -- which read as a second, larger shape
  hung around the first. They are inset by that half cell on all four sides
  now, so the guide passes along the marks themselves, the way the line
  tool's dashed run already did.

- **The ellipse is dragged out from its centre.** A rectangle is named by
  two opposite corners, so that is how it is dragged; an ellipse is named by
  a centre and two radii, and nobody thinks of a circle as the thing
  inscribed in a square they have not drawn yet. The press sets the middle
  and the drag is the radius, growing the shape outwards on all four sides
  at once -- which also makes every ellipse an odd number of cells across
  and down, the only arrangement in which a circle has a cell at its
  middle. A circle far bigger than the plate is still drawn by pressing off
  the sheet and dragging; shift still squares it to the eye.

- **One Toggle Full Screen, and it is ours.** Dropping ours on macOS was
  the wrong half of the fix: AppKit adds an "Enter Full Screen" to whichever
  menu is called View -- or, failing that, to Window -- which left the
  item's wording, its position and its shortcut to the system, and still
  produced two rows that do the same thing. Electron used to switch that
  insertion off and stopped doing so; the main process throws the same
  switch by hand before the menu is built. The template then supplies the
  only one there is, on every platform.

- **Picking a character reaches for the brush from anywhere it would do
  nothing.** It was Type alone that handed over. In the eraser, the crop
  tool, the dropper or the stamp the click loaded a brush that nothing was
  about to use, so it appeared to do nothing at all. The brush, the line,
  the two shapes and the fill all write the current character, and keep
  their place.

- **Five border styles, where there were twelve.** The three dashed weights
  and the heavy dashed one were four ways of drawing the same broken line,
  and at a plate's size nobody is choosing between a two-dash and a
  four-dash rule. Block and Shade were a solid bar rather than a rule, which
  is a thing to draw rather than a frame to set something in. Blank was a
  border that is not there, which the Show checkbox already says more
  plainly. What is left is light, rounded, double, heavy and the ASCII
  fallback. A plate saved with one of the old ids still opens, framed in
  Single.

- **The border style sits in the same column as everything under it.** It
  shared its row with the Show checkbox, which pushed the dropdown in by the
  width of that checkbox and its caption -- the one control in the fieldset
  that did not line up with the inset fields and the colour swatches. Show
  has a row of its own and the dropdown has the caption "Style".

- **The character picker lays out again after being collapsed.** The column
  count is `floor(width / cell)` of the frame's measured width, and the
  observer doing that measuring was set up once, on the frame that happened
  to be mounted at the time. Collapsing the panel unmounts that frame --
  which reports a width of zero on its way out and then never reports
  anything again -- and expanding it builds a new one nobody was watching.
  Zero width is one column, so the picker came back showing a single
  character per row, centred. The observer follows the element now.

- **Art is drawn over the border, not under it.** Letting a stroke cross
  the frame was only half the job: the overlay was still painted last, so
  the border came back over the top of whatever had just been drawn on it
  and the stroke appeared to stop dead at the frame. The overlay is a
  layer at the bottom of the stack now, which is the same rule the real
  layers follow -- it shows wherever nothing has been drawn on top of it,
  and gives way where something has. A wide glyph straddling the border
  keeps both of its halves, which is the one arrangement that cannot
  leave half a glyph behind.

- **Tall characters in the footer have room around them.** The box-drawing
  rules and the block elements are drawn to tile, so their ink runs the
  full height of the line and past it: a light vertical is fifteen pixels
  of ink in a fifteen-pixel readout, wedged against both edges. Each
  character is measured and seated with two clear pixels above and below
  -- scaled down only if its ink will not fit, and nudged only if it sits
  off the baseline far enough to touch at one end. An ordinary letter is
  left at its own size and in its own place. Nudged rather than centred
  on its ink, because the height a mark sits at is part of what it is:
  centring would draw the upper and lower eighth blocks as the same
  picture.

- **A stroke keeps its stride across the whole drag.** A double-width
  brush steps two columns at a time, and the rule for that lived inside
  one call to `paintRun` -- but a stroke is not one call. It is a press
  and then a pointer move for every cell the hand crosses, and each of
  those started the count again, re-anchoring the glyph one column along
  and detaching the one just placed. Drag an emoji sideways and it
  unpicked its own trail behind it. The phase is carried on the drag now,
  a row at a time, so the next event knows what the last one left
  straddling the column it is about to write.

- **The pointer is a crosshair over the artwork.** The arrow is a solid
  wedge a cell or two across, which on this grid hides the cell it is
  aimed at. A crosshair is two hairlines with the hot spot in the gap
  between them. Type keeps the I-beam, panning keeps the hand.

- **A preview is what will be there, not a ghost of it.** The brush, the
  line, the shapes and the stamp all drew at two-thirds opacity over
  whatever was underneath, so a character was previewed half-transparent
  and laid over the glyph it was about to replace. Every preview cell now
  repaints the columns it covers first -- in its own background, or in
  the composited one where it has none of its own -- and draws solid.

- **"All" is all of them.** It was the first six hundred, which is a
  sample with a misleading name. The cap is gone and the grid builds only
  the rows scrolled into view, held in place by a spacer the height of the
  whole list: 9,713 characters on this machine, with about a hundred and
  twenty buttons in the DOM. Measuring a catalogue never measured before
  takes a second or two -- every character has to be drawn to find out
  whether the machine can draw it -- so the count line says "Measuring…"
  while it does, and the answer is remembered, which makes every switch
  after the first one instant.

- **The chosen character in the palette has a ring, not a shadow.** The
  chrome's pressed-button bevel outranked the cell's own rule, and a dark
  inset along two sides of a nineteen-pixel cell does not read as pressed.
  It reads as a drop shadow under one character.

- **Refresh is a button beside the font list.** It was a full-width
  button underneath, captioned with what it did over again. The tally it
  reported -- "81 monospaced of 363 installed" -- described the machine's
  font folder rather than the list below it, and the list repopulating is
  the only confirmation the read ever needed. Failures are still said.

- **"Reset font" says what it resets.** It is the family, the size, the
  spacing and the line height, which is now a fieldset called Font with
  "Reset font settings" at the foot of it.

- **Picking a character reaches for the brush.** Choosing one out of the
  catalogue is something you do in order to draw with it, and in the Type
  tool it loaded a brush that the tool then did not use -- so the click
  appeared to do nothing. Only Type switches: fill and the shapes all
  write the current character too.

- **Zoom is out of the font group.** It is a property of the view, not of
  the type, and it was sitting in the row with the line height. It stays
  in the View panel, below the Font fieldset.

- **The hint at the foot of the window is centred and whole.** The cell
  was the one in the bar laid out as a block rather than a flex line, to
  get the ellipsis, and that cost it the vertical centring every other
  cell has -- which in a bar this short sliced the descenders off. The
  clipping moved to a span inside it.

- **The colour slots are shown, not named.** "default/none" names the
  mechanism; the two chips beside it already say what the brush paints.

- **The current character sits in the middle of its box**, as does the
  pair of colour chips.

- **A selection is marked with the marquee, not with "sel".** The same
  dashed rectangle the Select tool's own button carries. It stays put,
  muted, when there is no selection, so the cells after it do not shift.

- **Art may be drawn over the border and out into the margin.** The
  margin was fenced off on the grounds that it belongs to the title and
  the caption, which also ruled out a drawing that breaks its own frame --
  and that is a thing a plate does. The fence is gone, and the Plate panel
  has Clear Margin: one press erases every layer's cells on the border
  line and outside it, in one undo step.

- **One Toggle Full Screen.** AppKit puts its own "Enter Full Screen" into
  any menu called View, so ours made two of them. Dropped on macOS, kept
  on Windows and Linux, where nothing supplies it.

- **The macOS emoji picker reaches the canvas.** Emoji & Symbols does not
  send keystrokes; it sends an insertion to whatever holds the focus, and
  a canvas is not something anything can be inserted into, so picking an
  emoji did nothing at all. A one-pixel field over the canvas takes the
  focus instead and hands on whatever turns up in it. It is marked so the
  editor's own key handling does not mistake it for somewhere prose is
  being typed.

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

- **Copy and Cut with nothing selected do nothing.** They used to take the
  whole active layer, which put a plate's worth of text on the system
  clipboard from a stray Cmd+C. The clipboard is left as it was and the
  status bar says _Nothing selected_.

- **The Text tool copies the character under its cursor.** With nothing
  selected, Copy and Cut take that cell (both cells of a wide glyph), and
  Cut erases it as one undo step. The status bar says _Copied selection_
  or _Copied cell under cursor_, and _Cut_ likewise.

- **A pick in Character Lookup leaves a collapsed sidebar collapsed.** It
  used to expand the sidebar so the Characters panel could show the
  character in its category. The panel still makes the reveal, and shows
  it when the sidebar is next opened.

- **Character Lookup and the floating panels come to the front when
  pressed.** The window sat over every panel, always. Pressing a floating
  panel now puts the window behind the panels, and pressing the window,
  or opening it, brings it back in front. Which one is in front is not
  kept between sessions.

- **An Apple Pencil draws rather than handwriting.** Every press on the
  canvas focuses the hidden field that takes typed and inserted
  characters, and iPadOS turned a pencil over a focused field into
  Scribble, so a stroke was read as writing. A pencil press now leaves
  the field read-only, which keys still reach, with every tool but Text.

- **Characters drag onto the canvas again**, from the Characters panel
  and from Character Lookup. It was dropped once as a third way of doing
  what a click and a double-click do; it is back as the way to put a
  character in a particular cell without moving the cursor, and then go
  on drawing with it, since the drop loads the brush as a click does.
  While carried, the cell under the pointer shows the
  character as a one-cell brush of it would, outlined, and letting go
  writes it in the brush's colours as one step to undo. A press is a
  click until it travels four pixels. Mouse and pencil only: a finger
  scrolls the lists. `ui/charDrag.ts` holds it; the canvas answers which
  cell is under a point.

- **A selection being moved keeps its ants on every side.** The block a
  move carries is drawn over the scene, and its cells covered the ants'
  left and top edges, which run just inside them; the right and bottom
  run just outside and were left. The ants now go down again over the
  block (`drawSelectionOver`).

- **Shift on a reference image's edge keeps its proportions.** Only the
  corners held the shape; an edge stretched one way whatever Shift said.
  Now Shift on an edge scales by that edge's axis and the other axis
  follows, growing about its middle so the picture stays centred across
  the drag; Alt still grows it about its centre both ways
  (`dragReference`).

- **A scale field for the reference image.** The Reference tool's bar has
  _Scale_ beside _Opacity_, with the same step buttons, so the picture can
  be nudged bigger or smaller without finding a handle. 100% is one of the
  picture's pixels to a screen pixel at 100% zoom, so the number does not
  move when the canvas is resized or cropped, though it follows the font,
  since the frame is kept in cells. It grows about the middle, so what was
  lined up stays lined up. A frame stretched by an edge reads by its
  width, and a step scales both sides by one factor so the stretch is
  kept. `[` and `]` step it under the
  Reference tool, as they step the nib elsewhere. Worked out from the
  frame, not stored (`referenceScale`, `scaleReference`); like a drag, it
  is not an undo step. The choices were made on
  https://claude.ai/artifact/RKiH333eix53Wid5LkxzJF.

- **The crop area stops at the frame.** With the frame on, a crop area
  dragged or typed small enough had the crop cut the margin back to fit,
  a setting changed by a tool that never showed it. The area now stops at
  the smallest canvas that holds the margin, the border and one cell of
  inside (`minCropSize`), by the handles, with Shift and in the size
  fields alike.

- **The crop area shows the frame as a mat.** Where the frame's inside
  will fall was one blue pixel at half strength, which sank into dark or
  blue art and did not read as part of the crop. The margin and rule are
  now tinted blue (`CHROME.cropMat`) and closed by the crop edge's own
  white-under-blue line, without handles (`strokeOutline`). The choice
  was made on https://claude.ai/artifact/42FEXV55qndx53YjkrEimX.

- **The crop area's mat lost its tint.** The blue wash over the margin
  coloured the art the framing is judged against. `CHROME.cropMat` is
  gone; the line where the frame's inside will fall stays, at the crop
  edge's full strength and without handles.

- **A hotkey bar click types in the Text tool again.** Clicking a key on
  the bar loaded the brush and switched to the Brush tool even with the
  Text tool in hand, so a character could only be typed from the bar by
  its F-key. A click now does what the F-key does (`pressHotkey`): the
  Text tool types it at the cursor, and every other tool picks it as
  before.

- **The PETSCII, Dingbats and Roguelike hotkey sets went.** The built-in
  sets are now Amiga (since renamed Latin-1) and CP437 (`HOTKEY_SETS`). A stored choice of one of
  the dropped sets falls back to the default, as any missing set does; edits
  stored against their ids are left unread.

- **The Amiga hotkey set is named Latin-1 again.** Every character it
  binds is in Latin-1's upper half, and the name says what the set holds
  rather than one scene that used it. Its id is `latin1` (the default,
  `DEFAULT_HOTKEY_SET_ID`); a stored choice of `amiga` falls back to it,
  and edits stored against `amiga` are left unread.

- **CI no longer runs the end-to-end suite.** It had never passed there:
  on Linux Electron would not launch (the runner's SUID sandbox helper is
  not set up), and on Windows the `plates` command could not find the
  app's bridge, alongside touch, spline and crop failures. CI now runs
  typecheck, lint and the unit tests on Linux; `npx playwright test` is
  run by hand.

- **CI is gone.** The workflow (`.github/workflows/ci.yml`) was removed
  altogether: work lands straight on main without pull requests, and the
  tests are run locally as part of development.

- **A button sinks for its key even when the key disables it.** A
  pressed key's button was drawn sunk only while enabled, so a command
  that its own key used up (the Stamp's _Clear_ on Esc, _Deselect_,
  _Delete_, Crop's _Reset_ and _Apply_, _End spline_) greyed out at once
  and never showed the press. `[data-key-pressed]` now sinks a disabled
  button too; a key pressed while its button is already disabled still
  marks nothing. The paste-mode segments take T, O and U as their
  `data-shortcut`.

- **The Stamp's Cut is Move.** (Taken back: see the next entry.) It behaved as a move all along: Esc put
  the cells back, setting them down emptied the stamp, nothing reached
  the clipboard and the undo step was _Move cells_. The switch reads
  _Copy_ and _Move_ (`StampPick` is `"copy" | "move"`), with tooltips
  _Copy the cells_ and _Move the cells_ in place of ones that spoke of a
  selection the Stamp does not have. The bar's button is named for the
  switch: _Clear_ on Copy, _Cancel_ on Move, grayed until cells are held
  (a stamp loaded on Copy keeps it _Clear_ until it is gone). While cells
  are held the status bar says _Click to place the cells. Press Esc to
  cancel or Delete to remove them._ A character from the Characters
  panel or a function key on Move is laid once and the stamp empties, as
  moved cells are (`stampFromChar`); on Copy it repeats as before.

- **The Stamp's switch is Cut again, and its button is always Cancel.**
  Move was taken back: the switch reads _Copy_ and _Cut_, tooltips _Copy
  the cells_ and _Cut the cells_, under _Pick up_. The bar's button is
  _Cancel_ whatever is in hand, so its label never changes; its tooltip
  is _Clear the stamp (Esc)_, or _Put the cells back (Esc)_ while cut
  cells are held. A character from the panel on Cut is still laid once,
  and the held message still names Delete.

- **Replace Default Colors… is out of the Document menu.** Too fringe to
  earn its row for now. The dialog, its command and the store's
  `replaceDefaultColors` stay, wired up, so the menu row is all that
  brings it back (`electron/menu.ts` says how). Its note now reads
  _Replace the default foreground and background colors with another
  color from the theme, or a default swatch._, and its empty line _No
  cells are currently using the default colors._

- **The Spline bar is Delete │ Cancel · Finish │ Clear all.** While a
  spline was being drawn, _Delete_ threw it away, as Esc does, while the
  Delete key took back only the last point. Now _Delete_ is enabled only
  for a finished spline that is selected; _Cancel_ (_Stop drawing and
  remove this spline (Esc)_) and _Finish_ (_Finish the spline (Enter)_,
  once _End spline_) only while drawing, each group behind a rule. Finish,
  Enter and a double-click wait for a second point (`draftCanFinish`),
  where one point used to be finished into nothing. Beginning a spline
  says _Click to add points. Press Enter to finish or Esc to cancel._ on
  the status bar. A bar command group can now set apart a chain of
  groups, each behind a rule of its own.

- **No default-button outline on the options bar.** Crop's _Apply_ and
  the Spline tool's _Finish_ wore the dialog's mark for the button Enter
  does; the bar never closes, and a held key now sinks its button, which
  says the same where it matters. `ToolCommand.primary` is gone.

- **A spline's line answers the pointer.** Under the Spline tool, the
  guide whose line is in reach of the pointer is drawn 2px wide, and
  stays so while carried, and the pointer becomes the move pointer there,
  as over a selection under Select. While a spline is being drawn, points
  of other guides no longer grow under the pointer, since a press there
  adds a point; only the path's first point does, once it would close it.
