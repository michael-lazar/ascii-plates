# User guide

How to draw with Ascii Plates: the tools, the panels, the files it reads
and writes, and how it behaves as a Mac app. For what the app is and how
to run it, see the [README](../README.md).

## Drawing

With the Text tool, click a cell and type. Only the Text tool writes what
you type; under every other tool a bare key writes nothing, and a few are
that tool's own (see below). Arrow keys move the cursor, which shows
under the other tools too once the keys have moved it, until the next
click or change of tool: it is where a paste lands. The character
you last placed becomes the current one, so the brush is always loaded
with it.
Home and End go to the ends of the row, as `Cmd+Left` and `Cmd+Right` do
on a Mac; `Cmd+Up` and `Cmd+Down` (`Ctrl+Home` and `Ctrl+End` elsewhere)
go to the start of the first row and the end of the last. The canvas
scrolls to keep the cursor in view as you type and move it. Tab and
Shift+Tab move between the canvas and the controls, and Enter or Space
presses the control that has the focus. A row of tabs is one stop for
Tab, and Left and Right move between the tabs. Backspace erases and steps back, or clears
the selection when there is one; outside the Text tool it only clears a
selection. Input methods and dead keys work as they do anywhere else: a
character being composed, such as a reading not yet converted or an
accent waiting for its letter, is written when it is finished, and the
list of candidates opens at the cursor.

Copy and Cut take the selection. With nothing selected, the Text tool
takes the character under its cursor, both cells of a wide one, and the
other tools take nothing; the status bar says which it was.

In the browser the menu bar answers the keys a system menu does: Tab to
it, then Down or Enter opens a menu, Up and Down move through it, Left
and Right go to the next menu, Enter chooses, and Esc closes it. On an
item with a submenu, marked with a triangle, Right opens it and Left or
Esc goes back. The browser's bar has the desktop's menus and submenus,
less what a browser cannot do: Open in Current Window, Open Recent,
Revert to Saved and the windows. The
three-dot menus and the preview's menu go round on Up and Down.

A browser keeps some keys for itself, so the browser version moves a few
shortcuts to `Alt`/`Option` added: New (`Cmd+Alt+N`), Open
(`Cmd+Alt+O`), Settings (`Cmd+Alt+,`), New Layer (`Cmd+Alt+Shift+N`),
Merge Down (`Cmd+Alt+E`), Show Preview Window (`Cmd+Alt+Shift+P`), the tools
(`Cmd+Alt+1`–`8`) and Fit to Window (`Cmd+Alt+9`). Zoom In, Zoom Out
and Actual Size have no keys there: `Cmd+Plus`, `Cmd+Minus` and `Cmd+0`
zoom the browser's page, and the canvas zooms with the wheel or a
pinch. The menus and tooltips show the keys that work where you are.

**Tools** — `Ctrl`/`Cmd` + `1`–`8` picks the first eight tools in the
tool column, the ones that write to the canvas: text, brush, erase,
fill, stamp, line, box and ellipse. The rest are picked from the column,
in pairs after them: select and lasso, dropper and pan, then reference
and crop. The Spline tool is hidden for now (it has no button), so it is
not in the column. Only the first eight have a number —
`9` is Fit to Window and `0` Actual Size, as in the View menu. There are
no single-key shortcuts for picking tools. Outside the Text tool, `X`
swaps the brush colors and `D` resets them, and wherever the nib's _Size_
shows, `[` and `]` step it (under the Reference tool they step the image's
_Scale_), and wherever _Paste_ shows, `T`, `O` and `U`
pick Transparent, Over and Under; in the Text tool those keys are typed
like any other.
The painting tools outline the cell under the pointer and show the character
they would leave there. They paint only on the canvas: a press beside it
paints nothing, and a stroke that starts or wanders off the edge paints
just the cells it crosses on the canvas, never the edge itself.
Shift-click with the brush or the eraser strokes straight on from where
the last stroke ended. Alt-click with the brush, eraser, line, box,
ellipse or fill picks up the cell as the Dropper does, the parts its
_Picks_ asks for, and leaves the tool in hand; while Alt is held, the
pointer is a pipette, as it always is with the Dropper, and the outline
is the Dropper's instead of the brush.

The pointer over the canvas is a crosshair drawn by the app, a copy of
the Mac's, on every platform; the Text tool keeps the I-beam and the Pan
tool the hand. Its hot spot is where the arms cross, and the pipette's
is its tip. With the Select and Lasso tools a small + beside the
crosshair shows that Shift is held and a drag will add, and a - that Alt
is held and it will subtract, kept while the drag lasts; with the Spline
tool, Alt shows a + over the line and a - over a point. Nothing marks
Shift with the other tools, the right button, or the Stamp's Alt, which
its _Copy_/_Cut_ switch shows.

**The Stamp** picks cells up off the canvas and lays them down again.
Empty, it outlines the glyph under the pointer, both cells of a wide one.
Click to pick up that glyph whole, from either half, or drag to pick up
exactly the box dragged over, from the active layer: a wide character
is taken only when both its halves are inside, and one the box's edge
cuts through is left where it is, as Copy leaves it. A click on a cell
that shows nothing on the active layer (empty, or a plain space with no
background) picks up nothing: the stamp stays as it was and the status
bar says _Nothing to pick up_. A drag is taken even if all of it is
empty. Then click to lay
the block, held by its middle as the brush's nib is (leaning down and
right where it has no middle), and drag to lay it again once per block,
on a lattice from where the drag began, so a drag tiles it. It lands by
the paste mode, _Transparent_, _Over_ or _Under_, on the bar as on the
selection tools, with `T`, `O` and `U`. _Pick up_ on the bar is _Copy_
or _Cut_. Alt picks up the other way, and while Alt is held the other
segment shows pressed; with a block loaded, an Alt-drag picks up afresh
instead of laying it. A cut lifts the cells and they follow the pointer,
marching ants round them, until a click sets them down, the cut and the
landing one undo step called _Move cells_; the stamp is then empty, so a
click and a click is a move. Esc, _Cancel_ on the bar, Undo or picking
up another tool puts cut cells back where they were; Delete or Backspace
throws them away instead, leaving the hole, as one step. Otherwise Esc,
or _Cancel_, empties the stamp. Right-drag erases, as with the other
tools that draw.
A function key, or a click in the Characters panel or Character Lookup,
loads a one-cell stamp of that character in the brush's colors and
attributes, and the Stamp stays in hand. On Copy it is laid again and
again; on Cut it is laid once, as cut cells are, and the stamp empties. The stamp is not the clipboard:
Copy and Paste leave it alone, and it starts empty in each session.

The Text tool's cursor is chosen on the General tab of Settings: a blinking
underline along the bottom of the cell (the default), the same underline
held steady, the whole cell blinking with its character shown in
reverse, or a steady dotted outline round the cell, like the one the
drawing tools show under the pointer. All four take their colour from
the cell's background, so the cursor stays visible on any art.

**Attributes** — the six switches under the tools set what the brush writes
in, and with a selection they set it on every selected cell too: bold
(`Cmd+B`), italic (`Cmd+I`), underline (`Cmd+U`), strikethrough
(`Cmd+Shift+X`), blink (`Cmd+Shift+B`) and reverse (`Cmd+Shift+R`). On
a selection, an attribute goes only on cells holding a character, but
underline, strikethrough and reverse also cross the empty cells between
two characters on a row, as a word processor's do between words: each
gap becomes a space carrying the attribute, in the color of the
character before it. Empty cells before the first character and after
the last are left alone, and so is a gap the selection cuts through.
Turning the attribute off leaves plain spaces, which show nothing. Reverse
fills the cell with the character's colour and cuts the character out in
the background's, the way a terminal draws reverse video; with no
background of its own, the character is cut out in the paper's colour.
Blink shows the character for half a second and hides it for half a
second, keeping its background. Everything that blinks on the plate keeps
time by one clock, so the canvas and the preview always blink together.
The text cursor blinks at the same rate but on its own timer, restarted
whenever it moves, so it never disappears into blinking text around it.
While typing would go somewhere else -- a field, a dialog, another
window -- it is a still, dotted outline of its cell instead, whichever
style is chosen, as a terminal's cursor is hollow when its window is not
the one in front.
_Disable blinking text_, under Accessibility on the General tab of
Settings, stops both on screen,
and so does the system's reduce-motion setting; blinking cells then hold
lit.

Holding Shift while dragging a line snaps it straight down, straight
across, or to a stair of whole cells: one cell along each row, two, three
and so on up to eight, every step the same length. It takes whichever
looks closest on screen. Since a cell is about twice as tall as it is
wide, two cells a row is the 45-degree diagonal.

Right-drag erases with any tool that draws: the brush, the line, the box
and the ellipse erase along their stroke instead of drawing it. With the
Erase tool it is the other way round, and right-drag paints. A right-drag
erase always clears the whole cell; the Erase tool clears whichever parts
its _Affects_ asks for. With the Select, Lasso, Dropper, Spline,
Reference and Crop tools the right button does nothing. A pen turned
over to its eraser end counts as the right button. The mouse's Back and
Forward buttons do nothing on the canvas.

**Wide characters**, such as emoji and CJK characters, are one cell two
columns wide. The right half is not a cell of its own, and the rules
for what happens there are deliberate:

- What works on the character already there works on all of it, from
  either half: the brush, line, box and ellipse with _Char_ off,
  _Replace_, Erase, the Dropper, Fill, and a click with an empty Stamp. The preview shows the whole
  character changed (Erase has none). The outline stays the nib where
  the pointer is and does not reach round to the other half: widened, a
  large nib's outline grew a bump wherever its edge crossed a wide
  character. The Dropper's outline is the exception, going round the
  whole character it would pick up. A character's two halves cannot hold
  different colors: a plain-text or ANSI file writes it once, in its left
  half's colors, as a terminal does, so recoloring one half would be lost
  on saving, or would have to break the character.
- A tool with _Char_ on puts its character in the column under the
  pointer, as it does everywhere else, and a wide character it covers
  only half of is cleared. The outline is the width of the brush's
  character, and the preview shows the cleared half gone. This is because
  writing a character is about where it goes: a stroke dragged over a
  wide character lays its own characters column by column, and sending
  the right half's to the left would leave the right column empty.
- The Text tool's cursor is a cell cursor, as the brush is: the arrows
  move it a column at a time, so it takes two presses to cross a wide
  character and can rest on its right half. There it covers that one
  column, and typing writes there and clears the left half; on the left
  half it covers both columns. The Text tool types over cells and never
  pushes text along, so there is no flow of text for the cursor to step
  through, and this way a character can be typed straight into the right
  column. Backspace and Delete take the whole character, and so do Copy
  and Cut.

**Box and ellipse** are dragged corner to corner: the press is one corner
and the pointer holds the opposite one, so an ellipse can be any number of
cells across and down. Hold Alt once the drag has begun to draw from the
center instead: the press is the middle cell and the shape grows both
ways, always an odd number of cells each way. Alt held before the press
picks up the cell, as above. Shift and Alt work together, and pressing or
letting go of either takes effect at once. Both draw filled or as an outline, chosen with _Fill_ and
_Outline_ on the options bar; filled is where they start. Holding Shift squares the shape off against the shape of a
cell, so a square is square and a circle is round on screen — roughly
twice as many columns as rows, because that is what a monospace cell
measures. The drag is not pinned to the canvas: carry it past the edge, or
press outside it, and the shape keeps growing, which is how you get a
gentle arc across the canvas — the inside of a circle much larger than
it. Only the part that falls on the canvas is drawn. As you drag, the
glyphs are ghosted where they will land. Either shape gets a dashed frame
round the outside of the cells it covers, with a tag on its top-left
corner giving the size in cells, such as 5×7. When that corner is out of
view the tag is held at the edge of the view, as every size tag is. With
an emoji loaded, a shape is laid out a whole emoji at a time, so it is
always an even number of columns across, and one drawn from the center
grows by one emoji as the drag moves out a column.

**Spline** (hidden for now: it has no button and nothing in the window
picks it up, but splines already in a plate still load, save and show,
and View ▸ Show ▸ Splines still hides them) draws guides over the art
that are never part of it and never exported. Click to add points, and double-click, press Enter or click
_Finish_ to end it; clicking the first point again closes it, and Esc or
_Cancel_ abandons it. Finishing waits for a second point: with one, Enter,
a double-click and _Finish_ do nothing, since one point is not a line. As
a spline is begun the status bar says _Click to add points. Press Enter
to finish or Esc to cancel._ A finished spline stays selected, its points
filled, until Esc deselects it (and any point of it); a second Esc then
clears a cell selection, if there is one. A point under the pointer grows and fills; a line under it is
drawn two pixels wide, as it stays while dragged, and the pointer
becomes the move pointer, since a press there carries the whole guide.
While a spline is being drawn nothing else lights up, since every press
adds a point, except its first point once a press there would close it. Drag a point to move it, or the line between two to move the
whole guide. Alt-click a point to remove it, or the line to add one there.
A point lands exactly where the pointer is, between cells. Holding Shift
snaps a new point to a multiple of 15 degrees from the point before,
measured on screen, as far along that angle as the pointer has gone; the
dashed stretch to the pointer shows the snapped angle before the click.
Shift while dragging a point or a guide keeps it moving at a multiple of
15 degrees from where it started. The options bar has _Show_, to hide the
guides for a look without them, then _Delete spline_ (the selected
guide, once it is finished, even with one of its points selected; it
sinks for the delete key only while the guide is selected by its line,
since with a point selected the key deletes the point), then _Cancel_ and _Finish_ (enabled only while drawing),
and _Clear all_, each group behind a rule of its own.

**Crop** is a crop area rather than one attempt at a rectangle. Picking the
tool puts the crop area around the whole canvas, with handles at the
corners and the middle of each edge: drag a handle and that edge moves,
and drag inside and the area travels whole. Inwards it trims the canvas; outwards it adds blank
cells on that side, which is the only way to add room on the left or the
top — the Canvas Size dialog and the Document panel's size fields anchor the art at the top-left. Holding Shift on a corner keeps the area's
proportions. The crop area is drawn as the canvas it will become: it
has the canvas's edge line and shadow, and the room it adds shows as paper (or the
checker, with the Background hidden). Whatever the crop would cut away
is washed over in the backdrop's colour, still visible through it, so
the framing is judged against the art rather than in the abstract. A tag
on its top-left corner gives its size, such as 40×12, and the
options bar shows it in cols and rows; type a size there and the
area grows or shrinks from its top-left corner. `Enter`,
the _Apply_ button (behind a rule after _Fit to content_ and _Reset_,
which only move the crop area) or a double-click inside crops the canvas to it; `Esc`
or _Reset_ puts the crop area back around the whole canvas, and changing
tools drops it. _Fit to content_ fits the crop area round the art, as
Crop to Content below would crop, without cropping: drag the edges back
out for room, then apply. With nothing drawn, or the area already fitted,
the status bar says so.

With the frame on, a second outline inside the crop area shows where
the frame's inside will begin on the cropped canvas, since the margin
keeps its distance from the new edges. The crop area stops shrinking at the
smallest canvas that still holds the frame: the margin as it is set, the
border, and one cell inside. For a smaller canvas, lower the margin first.

**Document ▸ Crop to Content** cuts away the empty rows and columns
round the art, as Photoshop's Trim does, in one step. A cell counts as
art when it holds a character other than a plain space, or has a
background color of its own. Every layer is measured, hidden ones too,
since the crop cuts them all. With the frame on, the frame is laid
round the art, so the art ends up just inside the border; art drawn on
the frame or outside it is brought inside, and the canvas grows to make
room. Art that _Hide art on the border and margin_ hides does not count. **Document ▸ Crop
to Selection** lays the frame round the selection the same way. The title and
caption are laid out on the frame and go with it. To leave more room
round the art, use the Crop tool's _Fit to content_ and let the edges
back out before applying.

**Document ▸ Remove Colors** and **Remove Attributes** change every cell
of every layer, hidden and locked ones too, as one step each; Undo takes
each back. Both act at once.

- _Replace Default Colors…_ is not in the menu for now: it was taken out
  as too fringe, and its dialog and command (`replaceDefaultColors`) are
  kept in the code so the row can come back. It paints every cell in the default colors in
  colors of their own. Its dialog has a row for the foreground and one
  for the background: the default color, an arrow, the color it becomes,
  and how many cells it reaches. A glyph with no foreground of its own
  counts, since it shows the default ink. Each row starts on the palette
  slot that holds the default exactly, as on every built-in theme, so the
  picture looks the same and the cells still follow the palette;
  otherwise on the default color itself. Click the color to pick another
  from the palette or the Swatches. A color from outside the palette
  joins the Swatches on Replace (unless they are full), and stays there
  after an Undo. With no cells in the default colors, the dialog still
  opens, with Replace greyed and a line saying so (_No cells are
  currently using the default colors._); a row with no cells
  has its color greyed. A transparent background stays transparent and
  keeps showing the paper, which stays the default background, so an
  ANSI export still leaves those cells to the terminal. After it, Fill
  and Replace have no Default left to tell from the color it looks like.
  A default that becomes a bright slot exports as a bright background
  (`100` to `107`), which an old ANSI viewer without iCE colors shows
  blinking. Remove Colors then Replace gives a picture in two colors, not
  the one it was.
- _Remove Colors_ puts every foreground back to Default and every
  colored background back to Transparent, the pair _Reset_ gives. A
  Default background stays. Attributes stay. On more than one layer a
  background that covered the layer below stops covering it.
- _Remove Attributes_ takes off bold, italic, underline, strikethrough,
  blink and reverse. Colors stay. Art made of reversed spaces disappears,
  as it does in Plain Text view.

The status bar says how many cells changed, or that nothing did, in
which case no step is added.

**Document ▸ Clear Canvas** starts the plate again on the same sheet:
every layer gives way to one empty one, and the spline guides, the title
and the caption go too. The canvas size, font, palette, swatches, frame,
ruler marks and reference image stay. It is one step, so it does not ask first;
Undo brings everything back.

**Reference** lays a reference image over the canvas to trace from. Drop
an image file anywhere on the window, or choose _Open…_ on
the Reference tool's options bar or _Open Reference Image…_ in the Document
menu, and it comes in fitted to the whole canvas at 40% opacity,
with the Reference tool in hand. Drag the image to move it; drag a corner
or an edge to resize it freely, hold Shift on a corner or an edge to keep its
proportions (from an edge the other side grows about its middle), and hold Alt to resize it about its middle. The arrow keys
nudge it a cell, or a tenth of one with Alt. The options bar has _Open…_ to
replace it, its _Opacity_ (a number field that steps onto multiples of 5%, so 37% steps up to 40% and down to 35%, down to 5%), its _Scale_ with _Reset_ after it, which puts the image
back as it was loaded (fitted to the canvas at 40%), and _Clear_, which is also
_Clear Reference Image_ in the Document menu. _Scale_ is the image's size as a percent of the size it was fitted to the
canvas at, so it reads 100% when the image is loaded and after _Reset_;
resizing the canvas changes the fit, and so what the same image reads; type a number or step it with the arrows beside it, the wheel over
it, or `[` and `]`, and the image grows or shrinks about its middle. Steps go onto multiples of 5%, down to 5%, as the opacity's do; a number typed is taken as it is. An
image stretched out of shape by an edge shows the scale across, and
stepping keeps the stretch. With no image every control but _Open…_ is greyed. _Show_ on the options bar, the reference switch at the foot of the toolbar, or
_View > Show > Reference Image_ (`Cmd+/`), shows and hides it. All four are greyed, and off, with
no image. A new image is always shown, whether opened, dropped, replacing
another or brought by a document as it opens, and clearing it turns the switch off. Moving,
scaling, opacity and _Reset_ leave it as it is. A browser reload keeps
it hidden if it was. It is drawn over the art and under
the grid, and it may run off the canvas onto the backdrop.

There is one reference image at a time; a second one replaces the first
and keeps its opacity. The desktop app keeps a copy of the picture in its
own folder, `~/Library/Application Support/ascii-plates/References`, and
the .plate file names it, so the file stays small and the picture is
there even if the original is moved or deleted. Help ▸ Show Reference
Images in Finder opens the folder; the app never deletes anything from
it. A plate opened on another computer opens without its reference image.
In the browser, the picture is saved inside the .plate file. It never
reaches an export. Moving it, resizing it and replacing it are not undo
steps -- setting up the desk is not drawing -- but its place is kept in
cells, so zooming leaves it where it was on the canvas, and a crop carries
it with the art, both ways.

**Nib** is what the brush, eraser, line and shape outlines draw with: a
shape -- square, cross or circle -- and a size from 1 to 16. Box and
ellipse draw with the nib that matches them, so an outline is as thick
all the way round: a box with the square, which keeps its corners, and an
ellipse with the circle, which a slant does not thicken. On their bar only
the size shows. Type a size,
or step it with the arrow keys or the wheel over the field, or with `[`
and `]` anywhere; the tooltip says what it comes to.

Sizes are counted so that a nib looks as wide on screen as it is tall. A
cell is about half as wide as it is high, so with a narrow character size
N is 2N-1 columns across and about half as many rows: 1x1, 3x1, 5x3, 7x3,
9x5. Every one is odd both ways, so it sits centred on the pointer, and
the cross is always one character thick.

An emoji is about square and takes two columns, so with one loaded the
nib is counted in whole emoji instead. The square and the circle are N
emoji by N -- 1x1, 2x2, 3x3 -- leaning down and to the right at even sizes,
since an even block has no middle. The cross needs a middle to be one
emoji thick along, so it grows across and then down: 1x1, 3x1, 3x3, 5x3.
Erasing is counted in columns whatever the brush holds.

The nib's _Size_ appears on the options bar only when the active tool
draws a stroke, and the _Nib_ shapes only for the brush, eraser and line.
A filled shape has no stroke, so its _Size_ is greyed out rather than
taken away, and nothing on the bar moves when you switch.

**The options bar** carries how the tool in hand behaves. Settings come
first, then the tool's commands after a rule. A number on the bar has
its own minus and plus buttons, one either side; hold one to keep
stepping, or type the number.

- _Affects_ chooses which parts of a cell a tool changes: the character
  (_Char_), the foreground color (_Fg_), the background color (_Bg_) and
  the attributes (_Attr_), all six of them together. The painting tools
  share one set. The Erase tool has its own, so it can clear just the
  background and leave the character, and the Dropper's is called
  _Picks_, for which parts it picks up. Any part can be turned off; with
  none on, the tool changes nothing.
  With only _Attr_ on, the brush paints its attributes over a picture
  without changing its characters or colors, the eraser takes them off,
  and the dropper copies them. The brush's attributes replace a cell's
  rather than adding to them: painting blink over bold leaves blink. An
  empty cell takes no attributes, since there is no character for them
  to apply to, and erasing a character always takes its attributes too.
  With _Attr_ off, the brush and the Text tool write characters and keep
  each cell's attributes.
- _Mode_ on the brush, line, box and ellipse is _Paint_ or _Replace_.
  Replace changes cells in the background color to the
  foreground color, and leaves everything else alone. The background
  color is what it finds, and the foreground color is what it paints.
  _Swap_ (`X`) reverses it. _Affects_ then chooses where it looks: in
  each cell's foreground, its background, or both. The character and
  attributes never change, so Char and Attr leave the bar while it is
  on. Two swatches after Affects show the colors it will replace.
- _Reach_ on the Fill tool is _Touching_, which keeps the fill to the
  cells touching the one clicked that are identical to it, or _Layer_,
  which fills every identical cell on the layer. Identical means the
  character and both colors: a fill that only writes the background still
  stops at a box's lines. A wide character is one cell two columns
  wide: clicking either half fills from it, and the fill reaches only
  the same character. Before a press, Fill outlines the glyph under
  the pointer, the cell it would match, both columns of a wide one, as
  the Dropper does; there is no outline where a fill would do nothing,
  such as outside the selection or on a locked layer. The fill lands
  when the button is let go. While it is held, the cells it would fill are drawn as they would turn
  out and traced round, so a fill that would leak through a gap shows it
  first: move out of the region before letting go, and nothing is
  filled.
- _Paste_ on Select, Lasso and Stamp is the paste mode the Edit menu sets.
  `T`, `O` and `U` pick Transparent, Over and Under. A paste waiting to be
  placed lands in whichever mode is chosen when it is set down, and is
  ghosted that way meanwhile, so the three can be tried in place before
  Enter.

Text and Select hand off to each other on intent: dragging with the Text
tool starts a selection, and clicking without dragging with Select or
Lasso puts the cursor back where you clicked. To select a single cell,
drag off it and back onto it before letting go.

**Function keys** type whatever the active hotkey set binds them to, one
character each. Outside the Text tool they load the brush with it instead,
as a click in the Characters panel does: the brush takes it, and the
Brush tool comes up unless the tool in hand already draws with it. Under
the Stamp they load a one-cell stamp of it instead, and the Stamp stays.
Clicking a key on the bar does just what its function key does. Shift-click a key to
bind it to the current character, Alt-click to clear it, or right-click
it for a menu that does both. Each key is its name, then its character in
a sunken well; pressing a key sinks its well. An unbound key's well is
stippled grey, so it is not mistaken for a key bound to a space. When the
document has the app draw block elements, rules and the other characters
it draws itself (the Document panel's _Block drawing_ setting), a key
shows the character as the canvas draws it, filling its cell, and so do the Hotkey Editor, the status
bar and the Characters panel's grid. The list before the keys, beside its _Hotkeys_ label, switches sets, so a different cast of characters can sit under
the keys for each scene. The built-in sets are always there, as the themes
are, and can be rebound like any other. Each comes from one text-art
tradition: _Latin-1_, the default, has the marks Amiga ASCII builds
edges from (¯ · ² ³ ¹ ¬ ° ¢ ´ ¿ ¡); and _CP437_ is the ANSI editors' set of
shades and half blocks, on F1 to F10 where TheDraw, PabloDraw and Moebius
put them. _Hotkey Editor…_ in the Document menu, or at the foot of a key's
right-click menu, opens the Hotkey Editor. On a
Mac the function keys need Fn held down, unless _Use F1, F2, etc. keys as
standard function keys_ is on in the system's Keyboard settings. F11 is
often the system's own (Show Desktop on a Mac, Full Screen elsewhere), so
the built-in sets keep the character they can best spare there, or leave
it unbound; any key can be clicked on the bar.

**The Hotkey Editor** lists the built-in sets and your own, with the set
in use marked, and shows the chosen set's twelve keys as fields with each
character's Unicode name beside it, over its code point and the font
that draws it, as the line under the character grid gives them. Type or paste a
character into a field to bind its key, or delete it to clear the key; a
change takes at once, and a right-click on a field gives the bar's menu.
_New…_ makes a blank set of your own, _Rename…_ and _Delete…_ act on a
set of your own, and _Use_ puts the chosen set on the bar. A built-in set
can be changed in place: the changes are kept until _Reset_ puts its keys
back as they ship, or _Save As…_ moves them into a set of your own under
a name of yours and leaves the built-in set as it was.

**Characters** are browsed by category — Unicode blocks, grouped under
Drawing, Symbols and Text — or searched by Unicode name, by alias, by
code point (`U+2500`, `2500`), or by category and section: `emoji` finds
every emoji, `people` the People & Body ones, and `people hand` narrows
those to hands. Characters found by name come before ones found only by
where they are filed. _CP437_, under Code Pages, lists the IBM PC's
character set a second time, in its own order; a search passes over that
second listing unless it names the category (`cp437` finds the whole
code page, `cp437 block` its blocks). A search always
looks through everything; the category select reads "All categories"
while it is on, and comes back when the search is cleared. The grid heads the list with the category's
name, and a search's results are grouped the same way, under each
category they were found in. Categories made of several blocks label each
block. Characters no installed font can draw are left out, except the
ones the app draws itself for this document (_Block drawing_ set to
_Built-in_), which need no font. Emoji that
take a skin tone are listed once, in the tone chosen beside the grid. The line under the grid names
the selected character, then its code point and the font that actually
drew it, or _Built-in glyph_ for one the app draws, which it shows drawn as the grid does. Click the
character at the start of that line to do what a click on it in the grid
does, and to show it in its category: the picker clears any search, opens the category and scrolls to the character
under its block's label, so its neighbours are in
reach however it was picked -- from a search, Recent, Used, a hotkey or the
Dropper. A character listed in more than one category is shown in its
Unicode block, the one the magnifier names. An emoji in a skin tone sets the skin tone to match. Hover it to see it magnified, as the status bar's character is,
out to the left of the sidebar so the grid stays in view. **Used** lists
every character the drawing already uses, in code point order, leaving out
the frame's border, title and caption. Click a character to load the brush
with it, or drag it onto the canvas: the cell under the pointer shows it, outlined, in the brush's
colours, and letting go puts it there and loads the brush with it. A
click in a tool that does not draw characters (Erase, Crop, Select, the
Dropper) switches to the Brush. In the Text tool a click types the
character at the cursor instead, and the tool stays; Character Lookup's
characters do the same. From the
keyboard the grid is one stop for Tab, which lands on the brush's
character: the arrow keys, Page Up, Page Down, Home and End move through
it, and Enter loads the brush. **Recent** holds the
characters that have actually been placed — browsing the catalog does not
fill it — and is shown in code point order, so a palette you have learned
the shape of does not reshuffle every time you use something from it.
Under them is a list named after the document's font, holding every
character that font has, under the same category headings a search uses,
so a font of a few hundred characters can be seen on one scroll.
Characters the font has that no category holds, such as a retro font's
Private Use glyphs, come last, under _Uncategorized_. A font this machine
does not have is listed as _(not installed)_, as in the Document panel,
and says so in place of its characters. Chromium lists fonts only for a
window that can be seen, so a window minimised or hidden while it opens
reads its font's characters once it is shown, and says _Loading…_ until
then. The
catalog is generated from the Unicode Character Database; regenerate it
with `npm run generate:characters`.

**Character Lookup** finds a character by how it looks rather than by its
name. Open it with the squiggle at the end of the Characters panel's search
row, or from View ▸ Show Character Lookup; drag it by its title to move it.
Each way of looking is a tab. _Shape_ takes a character drawn on the pad,
and finds it whether it is drawn small or large, while still telling `▀`
from `▄` by where it sits in the cell. _Color_ finds characters that have
colors of their own, such as emoji, by the color picked. _Wide
characters_, under the pad, finds characters two cells wide instead of
one; every character with colors of its own is two cells wide, so Color
finds wide ones only and leaves the checkbox out. The closest matches come
first. Click one to load the brush or drag it
onto the canvas, as in the picker; hover one for its name. A click also turns the picker to the
character's category and scrolls to it there, so its neighbours are in
reach. The first time it opens, it draws every
character to learn their shapes, which takes a few seconds; the line at the
foot of the window counts them, and the search covers those done so far.
It keeps what it learned until the installed fonts change.

**Fancy Text** restyles text with Unicode letterforms: script, fraktur,
circled, upside down and others, then brackets, joiners and ornaments
that add characters of their own. Open it from Edit ▸ Insert Fancy Text…. It
opens with a sample, _Ascii Plates 1996_, selected so the first key
typed replaces it. Type in the field and every style shows your text, in
the document's font and laid out cell by cell as the canvas will draw
it. Pick one with a click or the arrow keys. _Place_ (or Enter, or a
double-click on the style) closes the dialog and holds the text over the
canvas as a paste in the brush's colors, and a second Enter sets it
down. Placing leaves the clipboard as it was; to copy the text for
another app, press Cmd+C (Ctrl+C) while it is held. Esc or _Cancel_
closes the dialog without placing anything. It remembers the text and
the style until you quit, so the next line is a click away. Styles whose
characters are nearly all wider than a cell in the document's font, such
as Circled and Squared, get a blank cell after each character so they do
not cover one another; a style with only a few wide letters, like the
_m_ of Bold, is left as drawn. A style with only capitals styles small
letters as capitals too, and digits are left plain in a style that has
none of its own.

**Help ▸ Report an Issue** opens a new issue on GitHub in the browser,
with the version and the platform already filled in; **Help ▸ Release
Notes** opens the releases page.

**Help ▸ Clear Cached Data** forgets what the app has worked out about this
machine and kept: which characters its fonts can draw, and Character
Lookup's shapes. It is for when either has gone stale. Nothing you made or
chose is touched, every open window lets go of its copy, and each is worked
out again when next wanted.

**Undo and Redo** name the step they would take, in the Edit menu --
_Undo Paint_, _Redo Change theme_ -- and say in the status bar what they
did (_Undo: Paint_), which matters most for a step nowhere on screen: a
palette edit, a mask, cells scrolled out of view. Undoing what you typed
puts the text cursor back where it was before you typed it, and redo
moves it on again, as in a text editor. Undoing a move, a paste, a cut
or a delete puts the selection back where it was too, under Select and
Lasso. When the cells an undo or redo changes are out of view, the
canvas scrolls to show them. Like every status bar
message, it goes at the next click or key press. Picking a tool says how
it is used the same way, once; hover its button to read it again. A paste
says how to place it the same way, as it lands. A click on a button lets
the message go at the click, when the button acts, rather than when it is
pressed, so the footer never stands empty while a button is held.

**The status bar** reads from left to right as the canvas, the view, the
brush, then messages: the cursor position (as `x: 12 y: 9`, the labels quieter as Display's is, the y
held in place as x gains digits) and the canvas size; the zoom
and the display mode; the brush and the layer it paints on; and any
message. The canvas size, the zoom and the display mode can be clicked, and show
it by rising under the pointer. The brush is its two colors as chips and its character. The
character is drawn black on white, whatever the brush's colors, in a
white well two columns wide, centred, with its attributes: it blinks
with the canvas, and reverse swaps the black and the white.
Hover a chip for the color's name and the hex it comes out as. Hover the
character to see it magnified, black on white in its cell as the canvas
draws it, with its Unicode name, its code point, the font that drew it
and the category the character picker files it under, with the block where the category has
several, such as _Arrows › Supplemental Arrows-C_. A character the picker
does not list is _Uncategorized_. On the desktop the font is the one that
actually drew the character, so one the plate's font lacks names the
font that stood in for it. A browser can only tell whether the plate's
font has the character, and names no font when it does not. A character
the app draws itself, under _Block drawing_'s _Override Font_, says
_Built-in glyph_.

**Selections** come from the marquee or the lasso and behave the same way
afterwards. They are drawn as marching ants with no tint over the cells, so
the artwork reads true inside one. Drag inside one to move its contents --
the cells travel as a preview and stay held when you let go, so a drag
never plows through what it crosses. While they are held, the arrow keys
carry them a cell at a time, or ten with Shift; Enter sets them down, as does anything else
you do, and Esc puts them back. Set down, they stay selected, and under
Select or Lasso the arrows pick them up and carry them again, so Enter
lands a move without ending it. A lasso's cells travel in its shape, so
in Over mode they clear only the cells they land on, not the box round
them; a paste of them does the same. A wide character is in a selection
only when both its halves are: one the edge cuts through is not copied,
cut, moved or cleared, and nothing done inside the selection writes over
it, and the same goes for a layer's mask. Delete or Backspace clears what is
selected and deselects, as Cut does, and so do `E` and _Delete_ on the
options bar, which stands behind a rule after the commands that only
change what is selected. Shift adds, Alt subtracts. _Invert Selection_ in the Edit menu,
or _Invert_ on the options bar, or `Cmd+Shift+I`, selects everything the
selection left out. Shift with the arrow keys selects from the cursor, as
in a text editor, picking up Select if another tool is in hand.
Under Select or Lasso, Esc deselects and goes back to the Text tool, as
a click off the selection does, but with the cursor where it was; with
nothing selected it leaves the tool alone. Esc on a paste not yet
placed throws it away and goes back to the Text tool too. While a marquee or a lasso is dragged out, a tag on
its top-left corner gives its size in cells, such as 6×4, as Box
and Ellipse do; for a lasso it is the size of the box it spans. A lasso
being drawn shows the path traced so far as a solid line and the
straight line that will close it back to the start as a dashed one.
These outlines, like the dashed ones of a line or a shape being
dragged, are drawn as the inverse of whatever is under them, so they read on any art except an
exact mid grey. On release the shape
becomes whole cells: every cell whose centre is inside, and every cell
the path runs through, so a slanted stretch is selected as a staircase
and the ants sit on the outer edges of those cells. A selection lasts until you pick a tool that has nothing to do
with one: Select, Lasso and Pan keep it, anything that draws drops it.
_Select All_, _Invert Selection_ and a mask's _To selection_ switch to
Select when another tool is in hand. To mask a layer for longer than
that, make a mask.

**Layers** are added, duplicated, deleted and reordered from the buttons
under the list, or the Layer menu: `Cmd+Shift+N` adds one, `Cmd+J`
duplicates it, `Cmd+[` and `Cmd+]` move it down and up, and `Cmd+E`
merges it down. Click a layer's name, or press Enter on it, to make it
the active layer; `Alt+[` and `Alt+]` step to the layer below and above.
Double-click the name, or press F2 or Enter on the active one, to rename
it. _Rename Layer…_ in the Layer menu renames the active layer with the
panel folded, and _Show Layer_ and _Use Mask_ there are its eye and its
mask switch. Click a layer's row and press Delete (or Backspace) to
delete it; with the canvas in focus, Delete clears cells as usual.

A layer's character and its background show through separately. Where a
layer has no character, the character on the layer below shows; where its
background is Transparent, the background below shows. A plain space
counts as no character, so the spaces in typed text let the picture
below show between the words, just as pasted text does. A space covers
what is under it only when it draws something: an underline, a
strikethrough, reverse, or a background color of its own.

A hidden or locked layer takes nothing: the painting tools, typing,
Delete, Cut, Paste and moving a selection all refuse, and the status bar
says which, as in _Layer “Sky” is hidden. Show it to paint on it._ Alt-click
still picks up a cell from it.

**Masks** hide part of a layer without erasing anything: make a selection,
then _From selection_ in the Layers panel. The mask takes the
selection's place, so the selection goes. The mask can be inverted,
turned off and on, or turned back into a selection with _To selection_.
A mask also stops painting: a cell it hides can't be drawn into until the
mask is off. The cells the active layer's mask hides are washed in red;
_Show Layer Mask_ in the Layer menu (`Cmd+\`) turns the wash off and on.

**The Background** is the last row in the Layers panel, under a divider:
the paper, as a layer that cannot be painted on, moved or deleted. Its eye
hides the paper and nothing else. With the Background hidden, the cells
nothing has given a background to show as a checker in two tones of the
paper, half a cell per square, so a glyph with no background reads as ink
on checker and a background with no glyph reads as a flat cell. The frame
stays, standing on the checker too. Alt-click any eye to see that layer
alone; Alt-click again to bring the others back. Its colors are Default's,
set in the Theme Editor.

**The frame** is the border, the margin around it, and the title above it
and caption below, set in the Frame panel, last in the sidebar. _Use
frame_, first in the panel and outside its groups, turns the whole of it
on and off; off, as a new document has it, the panel's settings gray out
and keep their values for when it comes back.
The panel has two groups. **Border**: _Style_ picks the line, or None for
a margin and lettering with no line; _Margin_ is the columns left and
right and the rows above and below, on one row (_cols_, _rows_). Art may
be drawn over the frame, and covers it where it is. _Hide art on the
border and margin_ hides it there instead, so the frame reads as over the
art; nothing is erased, and turning it off brings the art back. With the
border set to None, the line's cells are the art's and only the margin is
hidden. A wide character that reaches the frame with either half is
hidden whole. _Reset_, at the foot of the group, puts the style, margin
and hiding back to the frame in Settings' New Documents tab; it leaves
the frame on or off as it was and the title and caption as they are, and
is grayed out while there is nothing to put back. Frame settings are not
undo steps. **Title and caption** holds the two boxes of text. The
Document menu has _Use Frame_ too; hiding the art is on the Frame panel
only.

**Colors** has one grid for both channels: the sixteen colors of the
palette, then **Default** and **Transparent** in a well of their own beside
them.
Click a color for the foreground; right-click it, Shift-click it or press
Shift+Enter on it for the background. A small square in a corner shows
which color each channel is on: top left for the foreground, bottom right
for the background. **Default**, drawn as an A, is the document's default
colors: the Background's paper and ink. A cell painted in it follows
Default wherever it goes, and exports to ANSI as the terminal's own color.
**Transparent** is for the background only and lets the layer below show
through; a left click on it says so. The two chips at the top show the
brush, with its colors named beside them; _Swap_ (`X`) exchanges them (not
while the background is transparent, since a foreground cannot be) and
_Reset_ (`D`) goes back to Default on Transparent. The two letters work
whenever the Text tool is not active.

With a selection, picking a color also recolors it, in one undo step
(_Recolor foreground_ or _Recolor background_): a click on the grid or
a swatch, or OK in the Color dialog. A foreground goes on every selected
cell holding a character; a background goes on every selected cell, empty
ones too, and Transparent takes it off. _Swap_, _Reset_ and the dropper
change only the brush.

From the keyboard the grid is one stop for Tab, and so are the Swatches.
Tab lands on the foreground's color; the arrow keys, Home and End move
between colors, and Enter or Space picks one.

**Swatches**, under the palette, keeps colors from outside it to hand.
One you pick in the Color dialog or with the dropper joins at the end and
stays until you change it, up to 32, in rows of eight; empty wells, stippled
grey, fill out the row the plus is in. Here one set serves both channels:
the left button sets the foreground and the right button the background,
and Shift-click is the right button. Double-click a swatch to change it
(the line under the Swatches says so), or press Delete with it focused
to remove it.

**The Color dialog** opens from a chip, the plus in Swatches, a
double-click on a swatch, or a color in the Theme Editor. _True Color_ picks any RGB value from a
spectrum, by its R, G and B values or its hex, or from the system's own
picker. _256 Color_ shows the 256-color table's fixed colors: the color
cube seen down its gray axis, one lightness layer at a time, and the gray
ramp under it, or type the color's index. Click a step on the lightness
strip beside the cube, or drag along it to sweep through the layers. New and Current, at the bottom,
show what is changing. Nothing changes until OK.

**The palette** is the document's own. A theme is sixteen colors and a
pair of default colors loaded into it, and choosing one sets both. The
built-in themes are two terminals' (VGA, XTerm), two machines' (Commodore
64, Macintosh II), three pixel-art palettes from Lospec (PICO-8, Sweetie
16, Island Joy 16) arranged into ANSI order, Ink and Grayscale. The
list beside _Theme_ in the Colors panel switches theme, as does _Theme_
in the Colors menu on the desktop; _Edit…_ beside the
list, or _Theme Editor…_ in the Colors menu, opens the Theme Editor, where
themes are changed, named, saved, imported and exported. Every other document carries its
own copy of the colors, so deleting or changing a theme never recolors
it.

**The Theme Editor** lists the built-in themes and your own, each with
its colors and its default pair, and opens on the one the document uses,
marked _in use_. Select a theme to see it on the right, in a box headed
with its name: a preview on three tabs (_Sample_, a color test showing
every normal color on every other and how each reads as text and as a
background; _Canvas_, your own canvas in its colors, fitted on the
backdrop and fixed there; or _JSON_, the scheme
as it exports, with _Copy_ in its corner), and its sixteen colors under
the hue each is, normal over bright, with the default foreground (_Fg_)
and background (_Bg_) beside them. Click a color, or press Enter or Space
on it, to change it in the Color dialog; a small square in its corner marks a
color that differs from the saved theme, and the theme is marked _edited_.
Changes to the theme the document uses are made in the document, so they
show on the canvas at once and can be undone once the window is closed.
Changes to any other theme stay in the window until you _Apply Theme_
(Enter, or a double-click in the list), _Save_ them over it, _Save As…_ a
new theme, or _Reset_ them; closing the window with any left asks whether
to save them. A built-in theme cannot be changed, renamed or deleted, but
_Save As…_ saves it under a new name, and the new theme appears in the
list, selected. A theme of your own is renamed with _Rename…_ (or F2 in
the list), and _Delete…_ removes it; deleting the theme the open document
uses switches it to the default theme. The default colors are colors of
their own, as a terminal's are: changing one of the sixteen never moves
them.

_Import…_, under the list, brings in a .json color scheme: a short file
naming sixteen colors and a foreground and background, in the format
Windows Terminal uses. Choose the file with _Import…_, drop it on the
window, or copy the scheme's text and paste it anywhere in the window with
Ctrl+V (Cmd+V on a Mac). The theme is added to the list under its own
name, numbered if the name is taken, and selected so you can look at it,
rename it or use it. Its cursor and selection colors do not come across.
iTerm2-Color-Schemes, the largest collection of terminal themes, publishes
each of its themes in this format. _Export…_ writes a theme as one, which
Windows Terminal takes as it is and which is easy to copy into any other
terminal's settings. Set a terminal to it and an ANSI export shows there
in the colors it was drawn in.

**Cell grid, Guides, Reference image and Preview window** are the switches at the foot
of the tool column. _Cell grid_ shows a line on every cell edge. _Guides_ shows composition
guides: dashed lines dividing the space inside the border (or the whole
canvas, with the frame off) into equal parts across and down, thirds by
default, for composing by the rule of thirds. A line falls where the
division does, between cell edges or through a cell's middle if need be.
Right-click the Guides button, which has a small triangle in its corner,
for _Show Composition Guides_ and the divisions, _Grid (2 × 2)_ to
_Grid (5 × 5)_; View ▸ Composition Guides has the same divisions. Choosing one shows the guides. _Reference image_
shows the image being traced. _Preview window_ opens a small window showing the
canvas as it will export, at first in the canvas's bottom right. Drag it
by its title anywhere in the app's window, over the sidebar and the bars
too, as a floating panel is dragged; it is kept where it was left, by its
top left, and is always kept on screen across and down as far as its
title bar. A press on it brings it in front of the floating panels and
Character Lookup, and a press on one of them sends it behind. Drag any edge
or corner to resize it to any shape, or Shift-drag to keep the canvas's
shape. Its picture zooms and pans on its own, as the canvas does:
`Ctrl`/`Cmd` with the wheel, or a trackpad pinch, zooms about the
pointer, and the wheel or a drag pans, no further than the canvas
itself can be panned. Round the canvas it shows the
canvas's backdrop. It opens fitted to the window and stays fitted as the
window is resized until it is zoomed or moved; the four-corners button
on its title bar, _Fit to Window_ in its menu, or a double-click on the
picture fits it again, and the button is greyed while it is fitted. The
zoom is not kept: it fits again when another document is opened or the
canvas changes size. On a canvas of more than 100,000 cells it
waits for each stroke or drag to end before it catches up. The grid and the guides start off. View ▸
Show has the same switches (_Cell Grid_, and the guides as _Composition Guides_), along
with Ruler Marks (`Cmd+Shift+;`, see Rulers, below) and Splines
(`Cmd+Shift+'`), which have no button. Picking up the Reference tool shows the reference image
again, when there is one. The View menu's last three items open and close the preview window,
Character Lookup and the sidebar, each named _Show_ or _Hide_ for what
choosing it will do.

**Display Mode** in the View menu chooses how the canvas is shown:

- _Standard_ is the art as you drew it, colors, attributes and all.
- _Grayscale_ shows each color as a gray as light as it, so you can check
  the values without the colors. Two colors that look nothing alike can
  turn out to be the same gray: in the VGA theme, Red and Bright Black
  are. Emoji turn gray too.
- _Plain Text_ shows the art as a copy in plain text would: the characters
  only, every one in the document's default colors, with no attributes.
  Anything made of reversed spaces disappears, as it does in plain text.
  Emoji keep their colors, since they have them in plain text too.

The selection, the mask, the cursor and the guides keep their colors in
every view. Only the display changes, never the document: export, the
swatches and the theme stay as they are. The display mode is also in the status
bar, beside the zoom, captioned _Display_: it names the mode, and a click
opens the list to choose another. _Next Display Mode_, `Cmd+Shift+G`, steps
through them in turn, round to Standard. The button is held down in Grayscale and
Plain Text, so a gray or uncolored canvas is explained at a glance. The app
always opens in Standard.

The preview shows the canvas in whichever display mode the canvas is in. Its menu, on a
right-click or the button in its title, has _Fit to Window_, _Smooth
Scaling_, and _Flip Horizontal_ and _Flip
Vertical_, which mirror the picture to show the composition fresh, so
the characters read backwards or upside down. The preview's title says
when either is on.

**Rulers** run along the top and left of the canvas, counting cells from
its top-left corner with a number every ten, and a line in each follows
the pointer. They are always shown.

**Ruler marks** are set on the rulers, and run across the canvas as cyan
lines to line things up against. There are two kinds, on either ruler: a
_mark_ is one cell edge, and a _span_ is a run of whole cells between two
edges, so its width is always a whole number. Click a ruler to add a
mark at the nearest edge. Drag along a ruler to add a span; its width is
written in its band on the ruler as you drag, and the status bar gives
the first and last cells it covers, such as _Ruler span from 8 to 19_
(_Ruler span at 4_ for one a cell wide). Hold Alt to
grow a span both ways from where you pressed. Dragging from a ruler out
onto the canvas pulls out a mark that follows the pointer, as other
editors pull out a guide. While a span is dragged its cells are washed
cyan and its middle is dotted in: a middle cell for an odd width, a
middle edge for an even one.

A mark or span is taken hold of only on its ruler, never on the canvas,
so drawing against one cannot move it. Drag a mark to move it, a span's
end to resize it (Alt moves both ends about its middle), or inside a
span to move it whole. A click anywhere on a mark or span selects it,
and the one a drag has just made, moved or resized is left selected; a
click inside a span adds nothing, so a mark inside a span is made on the
bare ruler beside it and dragged in. The selected one is drawn navy on
its ruler with its number on a tag, and a selected span's cells are
washed on the canvas as a dragged one's are. Delete or Backspace deletes
it, ahead of anything selected on the canvas, which stays selected. Esc
lets it go, and so do a press on the canvas, picking up a tool, hiding
the marks, and an undo. Drag a
mark or span up off the top ruler, or left off the left one, and let go
to delete it, or right-click it for _Delete Mark_ or _Delete Span_, which
show _Delete_ as their key. The
ruler's right-click menu also has _Show Marks_, ticked while they are shown, and
below a separator _Clear All Marks_, which deletes every mark and span on
both rulers;
it is the one place Clear is. A span's width is shown on the ruler when it
fits, and the number of the one under the pointer is always shown, on a
navy tag. The ruler has no tooltip, so as not to cover the ticks; while
the pointer is on its bare part the status bar says _Click to add a ruler
mark._ On a mark or span it says where it is, _Ruler mark at 24_ or
_Ruler span from 8 to 19_, while it is dragged as well, and the same
when it is selected: the navy says that, and _Delete Mark_ in the
right-click menu gives the key. A mark dragged off to delete says
_Release to delete the ruler mark_.

Marks and spans are counted from the canvas's top-left corner and stay on
the canvas. They are saved in the .plate and never exported. A crop moves
them with the art, deleting any it cuts off and shortening a span it cuts
through; a resize keeps them at the top-left, deleting any past the new
edges. Clear Canvas leaves them, since they belong to the sheet rather
than to what is drawn on it. Each change is one step to undo. _Ruler
Marks_ in View ▸ Show (`Cmd+Shift+;`) shows and hides them; adding one
shows them again. There is no clearing one ruler alone, and a span is never named
or laid across both rulers at once: a rectangle is a selection.

**The font** is part of the document and saved with it, because the
drawing's proportions are the font's: the same grid at a different cell
width is a different picture. It is set in the Font group of the Document panel -- family,
font size, letter spacing and line height -- under the canvas's width and
height and above the frame, where _Reset_ goes back to the
default font. The family list starts with the face the system draws
`monospace` in, marked _(system)_, followed by the installed monospaced
fonts. Until you choose otherwise in Settings, a new document
starts in whatever font the system draws `monospace` in, under that font's
real name. A document whose font this machine does not have says so in the
list, and is drawn in the default until another is chosen.

**The Font Browser** is for choosing a font by looking. _Browse fonts…_
under the family list opens it, as does _Font Browser…_ in the Document menu.
It lists the system's monospaced face, named _(system)_ as in the
family list, then the
installed monospaced ones, each with a strip of characters in its own
face, and the document's font is marked _in use_. Select a font to see it on the right. _Sample_ draws a fixed
set of letters, boxes, shades and symbols on the cell grid, as the canvas
would, at the document's font size, spacing and line height and in its
colors. _Canvas_ is the open document in the selected font. Both open
fitted to the window, and are zoomed and moved as the canvas is:
`Ctrl`/`Cmd` with the wheel, or a trackpad pinch, zooms about the
pointer, and the wheel or a drag pans, no further than the canvas
itself can be panned. _Fit to Window_, under the
picture, puts it back, and _Bold_ and _Italic_ beside it turn the whole
picture. _Cell grid_ shows the edges of each cell, and _Mark missing_
colors the characters the font does not have. _Characters_ opens on the
font's own list, named after it: every character the font has, in the
order the Characters panel lists them under the same name. The browser's
_Monospace (system)_ has no name to list under, so it opens on the first
category instead. The categories are the character picker's, less
_Recent_ and _Used_; one of those shows the
whole category, with the characters the font does not have grayed;
another font draws those, and the line under the grid names the font
that drew the one selected. _2×_ in its corner shows the characters at
twice the size, as in the Characters panel.

Under the tabs, _Faces_ lists the faces the font really has: bold or
italic text in a font without that face is drawn from the regular one.
_Ratio_ gives the cell's width to its height, as 1 : 1.99.
_Apply Font_, a double-click or Enter changes the document's family and
nothing else.

The fonts are the system's own, and the app neither keeps nor installs
any. To add one, install it with the system, in Font Book on a Mac, and
it appears when the app next comes to the front, or on _Refresh_ in the
Font Browser or the refresh button beside the family list. On the
desktop, the button beside Refresh opens Font Book, the Fonts page of
Settings on Windows, or the fonts folder elsewhere. In a browser, the
fonts have to be allowed once: the first time the Font Browser opens, the
browser asks, and if that is dismissed, Refresh asks again. Nothing else
asks; until then the family lists show the system's face alone. A browser
that has been told to block them does not ask again until fonts are
allowed for the site in its settings. Safari and Firefox cannot list
fonts, and show the system's face alone.

_Ambiguous width_ sets how many cells a character Unicode lists as
ambiguous width takes -- most box drawing, most of the block elements,
`○ ● → °`, Greek and Cyrillic letters. Unicode's list is patchy within a
block: `─ ┌ ╭ █ ▌ ▒ ▓ ■ ●` are ambiguous, but the half lines `╴ ╶ ╼`, the
dashed `╌ ╎`, `▐ ░`, the quadrants `▖ ▚ ▟` and `▪ ▫ ▬` are always narrow
and do not change. Narrow (one cell) matches a Western terminal;
Wide (two) matches an East Asian one, or any terminal set to treat them as
wide. Changing it lays the art out again, without asking even when that
overwrites something, and is one step to undo. Text export is unchanged: a
document set to Wide only lines up in a terminal set the same way. The
table comes from the Unicode Character Database; regenerate it with
`npm run generate:ambiguous`. Which characters are always wide comes from the same
database; regenerate that with `npm run generate:wide`.

_Block drawing_ sets who draws the characters that are meant to join
from one cell into the next. They are the ones terminals such as Ghostty,
kitty, WezTerm and Windows Terminal draw themselves:

| Characters | Range |
| --- | --- |
| Box drawing, `─ │ ┌ ┼ ━ ═ ╔ ╭ ┄ ╱` | U+2500 to U+257F |
| Block elements and shades, `█ ▄ ▌ ▁ ▔ ░ ▒ ▓` | U+2580 to U+259F |
| Sextants, wedges and eighths, `🬀 🬻 🭇 🭨 🭰 🭻 🮂` | U+1FB00 to U+1FB8B |
| Octants | U+1CD00 to U+1CDE5 |
| Corner triangles, `◢ ◣ ◤ ◥ ◸ ◹ ◺ ◿` | |
| Braille, `⠁ ⠿ ⣿` | U+2800 to U+28FF |

_Override Font_, the default, has the app draw them with glyphs of its own,
overriding the font's: a block is exactly its part of the cell, so a
wall of them is solid on any line height, and a shade is a dither of
square dots as a bitmap font has, the same height as the block beside
it. The dots are whole pixels, about eight across a cell, on one grid for
the whole document, so a pattern runs on from one cell into the next.
Cell edges stay on whole pixels, so a dot that straddles one is cut
there, and every column is as wide as the next give or take a pixel.
The rules are measured in the same dots: a light rule is a dot thick, a
heavy one two, and a double one two lines of a dot with a dot between,
so every join meets exactly, and a rule sits in the same place in every
cell. Braille is square dots, two across and four down, in the same
places in every cell.

Other characters are left to the font, even ones that look like lines.
`_` and `‾` are letters to a font, and most fonts leave a little space at
the ends so that a run of them shows gaps; no terminal draws them
itself. Where a line has to join, use the character made for it:
`▁` (U+2581) or `🭻` (U+1FB7B) for a low line, `▔` (U+2594) or `🭶`
(U+1FB76) for a high one, `─` for a dash and `│` for a bar.
`npm run generate:drawn-plate` writes `test-plates/drawn.plate`, a
plate of every character the app draws and of the ones other terminals
draw that it leaves to the font, for looking over. _Use Font Glyphs_ sets them as text like any
other character, in the font's own design: about as tall as the font
size, so a line height above 1 leaves a gap between rows. It is saved
with the document, and Settings ▸ New Documents has the same choice for
new ones. An exported PNG draws them the same way; at 1x a dot there is
one pixel.

**Panels** do not have to stay in the sidebar. Drag one by its title, or
press the button beside the chevron, and it floats over the canvas as a
small window you can put wherever the work wants it — the character picker
most of all, being the tallest thing in the sidebar. Clicking the title
still folds a docked panel; only a press that travels picks it up. The
button floats it to the top right, beside the sidebar and clear of its
tab. If a floating window's title bar is already there, the panel goes
just below it, so each one already out can still be dragged. A floating
panel does not fold, so it has no chevron: the one control is the button
that docks it.

A floating Characters panel can be made bigger, to show more characters
at once. Drag the grip in its bottom-right corner, or any edge or corner;
dragging the left or top edge moves that edge and leaves the other one
where it is. Wider adds columns and taller adds rows, a whole column or
row at a time, and it goes no smaller than its size in the sidebar.
Docked, it is the sidebar's width again; floated, it has the size it was
given, for as long as its place is kept. The other panels keep their
size.

A floating panel leaves nothing behind in the sidebar: the panels below
move up. Press its dock button, or drop it anywhere on the sidebar, and
it goes back to its own place; the sidebar is outlined while a panel is
held over it. The sidebar's order is fixed: to arrange panels, float
them. Where every panel is lasts until the app quits: each launch, and
each new window, starts with every panel docked.

**The sidebar collapses** to its slots, the panels' names turned on
their side. The strip across the top of the sidebar does it: the whole
strip is the button, with a chevron at its left end pointing the way
the edge will go. So does View ▸ Hide Sidebar (or Show Sidebar) or `Ctrl`/`Cmd+.`. The canvas
gets the room; the drawing stays where it was. While the sidebar is
collapsed the strip heads the slots, its chevron pointing back the
other way. Click a slot and that panel floats to the top
right as the button floats it, or drag the slot to carry the panel out
under the pointer. The slot stays sunken while the panel is out. Press
it again, or dock the panel by its button or by dropping it on the
sidebar, and it docks. Panels already floating are left where they are,
their slots sunken. The arrow keys move between slots. Every launch, and
every new window, starts with the sidebar expanded, unless _Collapse the
sidebar_ is turned on under Startup on the General tab of Settings. The
window's width never collapses or expands it.

**Space-drag** or the middle button pans, whatever the tool, and the
wheel is ignored while it does, so a wheel held down to pan cannot be
tilted or rolled into a scroll as well. `Ctrl`/`Cmd`
with the wheel — or a trackpad pinch — zooms about the pointer. View >
_Zoom Level_ jumps to a level from 25% to 400%, and _Fit to Window_
(`Cmd+9`) fits the canvas to the window and centres it; so does a
click on the zoom in the status bar, or a double-click on the Pan tool.
Panning and zooming can carry the canvas past the edge of the window,
but not off it: a large canvas stops with half the window still on it,
and one smaller than that stays whole in view. The zoom keys and menu
items zoom about the middle of the window.

A paste lands at the text cursor when the cursor is in view, and in the
middle of the view when it is not.

## Settings

_Settings…_ (`Cmd+,`) is in the application menu on a Mac and at the
foot of the Edit menu elsewhere. It has two tabs, General and New
Documents, and opens on General.

**New Documents** holds what a new document starts with: its canvas
size, its font, its theme and its frame, with the font and the frame
laid out as the Document and Frame panels lay them out. These never change a document that is already open; a
document keeps its own, and the Document and Frame panels' Reset buttons bring its
font and frame in line with the ones here. The font list starts with the system's
own monospaced font, which a new document then follows to whatever face
that is on another computer.

**General** holds the app's own settings, which every window takes when
OK is pressed, in two columns as New Documents has them: the appearance, the
backdrop, the text cursor and whether blinking text blinks on screen on
the left; on the right,
whether a new window starts with the sidebar collapsed and, in the
desktop app, whether to reopen the documents that were open when you
last quit and whether to allow control from other programs.

The appearance, the backdrop, the text cursor and _Disable blinking
text_ show in the window as they are changed, the Settings dialog
included, so each can be judged before OK; Cancel, Esc or the close box
put them back. The other settings wait for OK, and no other window sees
any of them until then.

_Appearance_ is the window's own colors, light gray or dark: _Match
system_, the default, follows the light or dark mode set in the system
and changes when it does; _Light_ and _Dark_ keep it one or the other.
In the desktop app the
menus and title bar follow it too. It is not the document's theme, which
is the art's sixteen colors. View ▸ Appearance sets it too, outside
Settings: the same three as radios, then _Next Appearance_,
`Cmd+Alt+Shift+D` (`Ctrl+Alt+Shift+D` off a Mac), which turns the window
to the other of light and dark from the one showing and fixes it there,
so under _Match system_ it always changes the window and leaves the
setting _Light_ or _Dark_. The key goes by the key's place, so it works
whatever letter Option and Shift make of D.

_Backdrop_ is the gray around the canvas. A thin gray line runs round
the canvas's edge, lighter than a dark backdrop and darker than a light
one, and the canvas casts a soft shadow outside it. _Adapt to color
theme_, the default, draws it dark behind a dark canvas and light behind
a light one, judged by the theme's default background (or the document's
own default background, where it has replaced the theme's), whatever the
appearance; _Dark_ and _Light_ keep it one or the other. A saved _Match
appearance_, an option that was dropped, reads as _Adapt to color theme_. View ▸ Backdrop,
beside View ▸ Appearance, sets it too: the same three as
radios, with no key. The Font Browser's picture, the Theme Editor's and the
preview window's are drawn on the same backdrop, with the same line and
shadow round the plate.

_Allow control from other programs_ lets the `plates` command, and through
it any program, such as Claude Code, read and change the documents you
have open. It is off until you turn it on. Anything a program changes on
the canvas is one step in Undo, named for what it was asked to do, as in
_Undo Automation: Dither bottom half_. Setting it up is covered in
[development.md](development.md).

Nothing is kept until OK; Cancel or `Esc` leaves everything as it was.
Each tab's _Restore defaults_ puts that tab back the way the app came,
and is greyed out while it already is.

Some things are kept between launches without a setting: the window's
size and position, the preview's place, size and smoothing, the grid
and guides switches, the hotkey set in use, recent characters and the
skin tone. Others start over every launch, and in every new window: the
panels are all docked, the preview and the character
lookup are closed, splines, ruler marks and the reference image are shown, paste is
Transparent, the canvas is shown in Standard, and the preview's flips are off.

## Files

A `.plate` file is versioned JSON on a single line, with the three cell
channels run-length encoded, so an empty canvas is a single run.
Documents also export to plain text, to ANSI, and to PNG at up to 4× for
print; `Cmd+Shift+E` exports a PNG at 2×. Text and ANSI exports end in
a newline, as text files do. ANSI exports are named `.utf8ans`, the name
Moebius gave UTF-8 ANSI art and BBSes and viewers took up, since a
scene `.ans` is CP437 for ANSI.SYS and its viewers would garble UTF-8
and 256-color escapes. The app does not open `.ans` files. A plate with anything blinking
on it exports as an animated PNG of two frames, lit and dark, that loops
at the canvas's rate, and the export items say so: _Export Animated PNG
2×…_. The lit frame is also what a viewer without animated PNG support
shows.

A cell's color is one of the three kinds a terminal has: a palette slot,
a fixed color from the 256-color table, or a 24-bit color of its own.
ANSI export writes each as what it is — `31`, `38;5;208`, `38;2;240;120;60`
— so the sixteen slots and the default colors are left to the terminal
that shows the file. _ANSI (all colors as RGB)_ writes every color as RGB
instead, the palette's and Default included, so the file looks the way it
does in the app wherever it is opened.

The desktop app keeps a copy of each window's unsaved changes as you
work, a couple of seconds after you stop and at least every half minute
while you do not. If the app quits unexpectedly, the next launch reopens
those documents with the changes still unsaved; save them to keep them,
or close them and choose Don't Save. If one window crashes while the app
keeps running, it reloads with its changes. The copy does not include
the undo history, and it lives in the app's own folder,
`~/Library/Application Support/ascii-plates/Recovery`, never beside your
files. Saving, reverting or closing without saving deletes it.

In the browser, New, Open and dropping a file replace the open document,
and its undo history goes with it, so when there are unsaved changes each
asks first whether to save them. The desktop app gives each document a
window of its own instead (see below). Revert to Saved, in the desktop
app, asks before throwing away the changes it replaces. Undoing back to
where the document was saved leaves it unchanged again, with no asterisk,
unless something that cannot be undone, such as the font, changed since.

The desktop app saves by writing the new file beside the old one and then
putting it in its place, so a crash or a full disk part way through a save
leaves the old file as it was.

Dropping a file on the window opens it. While one is held over the
window, a label in the middle says what letting go will do: open it in
the current window, or, for a picture, set it as the reference image. A
kind of file it plainly cannot open, such as a video, says so and shows
the no-entry cursor. A picture dropped over an existing reference
replaces it, and the label says so, since that is not an undo step.

A drop, Finder and the Dock open `.plate`, `.txt`, `.md`, `.utf8ans`, `.asc`,
`.nfo` and `.diz` files, and turn anything else away by its name before
reading it, a folder or an app included. File ▸ Open takes any file,
under _All Files_, and reads it as text, whatever it is called. Nothing
opens an image as a document; _Open Reference Image…_ does that. A
canvas is at most 1000 columns wide, 5000 rows tall and a million cells
in all, so 1000 columns run to 1000 rows and 200 columns to 5000. Text
bigger than that is offered cut down to fit before it opens, losing rows
before columns; a paste that big
is cut without asking. Plain text comes in as characters;
anything carrying escape sequences is read as ANSI — color in all three
kinds, bold, italic, underline, strikethrough, blink and reverse, cursor
movement, and
SAUCE metadata trimmed off the end — so existing art opens colored rather
than full of literal escapes. Detection is by content, not by extension,
and pasted text is read the same way. The reading is a modern terminal's:
bold is weight, blink is blink, and a bright color is `90`–`97`. Art drawn
for DOS, where bold meant a brighter foreground and blink a brighter
background, opens with those cells bold or blinking instead. Rapid blink,
`6`, is not read. An ANSI file with no line breaks at all is wrapped at
80 columns, the width of the screen it was drawn for.

## In a browser

The browser version, at https://ascii-editor.mozz.us, is the same
editor, and a plate made in one opens in the other. What a browser does not allow a page to do, it does without,
and some of it works differently. The desktop app is the full version.

**Documents.** A tab holds one document. New, Open and dropping a file
replace it, asking first when there are unsaved changes; there is no
second window, so no Open in Current Window, and no Open Recent.

**Saving** depends on the browser. Chrome, Edge and other Chromium
browsers save as the desktop app does: Open and Save As use the system's
own dialogs, and Save writes the same file again, asking once for leave
to change it. Revert to Saved reads it back. Firefox and Safari cannot write to a file you have, so there the File
menu has _Download_ in place of Save and Save As: it downloads the
`.plate` file, and each download is a new file, which the browser may
name `harbor (1).plate`. The exports download in every browser.

**Naming.** _File ▸ Rename…_ changes what the document is called, which
is the name a download or Save As suggests. In Chrome, renaming a
document opened from a file leaves the file as it is, and the next Save
asks where to save.

**Kept in this tab.** The browser keeps a copy of the open document as
you work, and the tab comes back to it after a reload, a crash, or
Reopen Closed Tab. In Chrome it remembers the file too, so Save writes
there without asking where again. A new tab starts with a new document,
as a new window of the desktop app does. Closing a tab with unsaved
changes asks first, and so does a reload. New, Open and dropping a file
replace the copy. The copy is not a file. A closed tab's copy is deleted
after a week; clearing the site's data or a private window removes it
sooner, and Safari deletes it after seven days without a visit. Download
or save to keep your work. The asterisk after the name stays until you
do.

A reload also comes back to the tab as it was: the tool and how it is
set, the brush, the zoom and where the canvas was scrolled, the text
cursor, which panels are floating or folded, the Characters panel's
category, and what was shown or hidden, the reference image and the
preview among them. That lasts as long as the tab does. A new tab starts
all of it over, as a launch of the desktop app does. The undo history, the
selection and any window left open are not kept; a block being moved is
set down where it was.

**Reference images** are kept inside the `.plate` file, which makes it
larger, rather than in the desktop app's own folder. A plate saved by
the desktop app names its picture in that folder, so in a browser the
picture cannot be found, and the plate opens without it.

**The clipboard.** Copying between tabs carries the text alone; the
colors and attributes stay in the tab they came from, where the desktop
app's windows share them. `Cmd+V` pastes from another app without being
asked, but Edit ▸ Paste in the menu has to ask the browser for the
clipboard, which may put up a permission prompt or a Paste button.

**Fonts.** The default face is the browser's own monospaced font, so a
plate can look different from one browser to the next: Chrome and
Firefox on a Mac usually draw it in Menlo, Safari in SF Mono. It is listed as
_Monospace (system)_, since a page cannot learn the font's name, and the
Font Browser cannot read its characters. Chrome, Edge and other
Chromium browsers list the installed fonts once you allow it, which the
Font Browser, the _Allow font access_ button beside the family list, or the
one in the Characters panel's font list asks for.
Firefox and Safari do not let a page list fonts, so there the system's
face is the only one on offer. There is no button to open the system's
font manager.

**Characters.** Firefox and Safari cannot tell the app which characters
no installed font draws, so the Characters panel lists them anyway, drawn
as the browser's missing-character boxes. No browser can say which font drew a character, so the
line under the character grid names none. The list named after the document's font needs
the font's file: Chrome and Edge read it once font access is allowed,
while Firefox and Safari cannot, and say so in its place. The browser's
own _Monospace (system)_ has no name to list under, so it has no list.

**Keys and menus.** The menu bar is drawn in the page. It begins with
the program's name, a menu holding About and Settings as the Mac's
application menu does; Settings is at the foot of Edit and About at the
foot of Help as well. A page has no title bar, so the document's name
sits in the middle of the menu bar, with an asterisk while there are
unsaved changes. A few shortcuts a
browser keeps for itself take `Alt` there (see Drawing above), and the
zoom keys zoom the page; the canvas zooms with the wheel or a pinch.
Edit ▸ Emoji & Symbols is not in the menu, since it is macOS that puts
it there, though the system's own shortcut for the palette may still work.

**The window.** Below 744 by 620 the page scrolls, where the desktop
window stops getting smaller with its page at 780 by 620, the title bar
not counted, so it never scrolls. Narrower than 900, the sidebar
is collapsed (see the sidebar, above).

**Desktop only.** Automation, the `plates` command that lets Claude Code
work on the open document; _Reopen documents from last session_; and
Help ▸ Show Reference Images.

**Safari** slows Character Lookup's indexing while its tab is in the
background, so the first search can take longer there.

## On a touch screen

The editor works with fingers and a pen on a tablet, in the browser
version or the desktop app on a touch screen.

- **One finger** draws as the mouse does. A press is held back for a
  moment before it draws, so a second finger can land first and make it
  a pinch.
- **Two fingers** pinch to zoom and drag to pan. A second finger that
  lands while the first is drawing takes that stroke back.
- **Tap with two fingers** to undo, and with **three** to redo.
- **Press and hold** without moving, with the Brush, Erase, Line, Box,
  Ellipse or Fill tool, to pick up the cell under your finger, as
  `Alt`-click does.
- **Double tap** ends a path with the Spline tool, and applies a crop
  from inside its frame, as a double-click does. The Spline tool's
  _Finish_ button and the Crop tool's _Apply_ do the same.
- **Shift, Alt and Cmd** sit at the foot of the tool column on a touch
  screen. Hold one with a thumb while drawing with the other hand, or tap
  it to have it down for the next stroke only; tap it again to let it up
  unused. They do what the keyboard's keys do: Shift makes a box square
  and adds to a selection, Alt picks up a cell or, held during a shape's
  drag, draws it from the center, and so on. Shift with a
  swatch sets the background, and with a hotkey binds it.
- **A pen** draws, and once one has touched the canvas a finger no longer
  does: one finger pans and two pinch, so a hand can rest on the screen.
  There is no setting for it: until a pen has touched the canvas, a
  finger draws, so a screen without a pen can still draw.
- **Hold a finger** on the character in the status bar, or on the
  Characters panel's chosen glyph, to see it magnified, as hovering does.
- The on-screen keyboard comes up only for the Text tool, and lies over
  the foot of the window: pan the canvas to bring a low row above it.
- **Add to Home Screen** from the browser's Share menu (Safari) or its
  menu (Chrome) to open the browser version on its own, without the
  address bar, with the whole height of the screen to draw in.

## On macOS

It behaves as a document-based application: the window carries the
document's name and the modified dot, with an asterisk after the name
while there are unsaved changes. In the dark
appearance the title bar is the same color as the rest of the window; in
light it looks as macOS's own does. Dragging it moves the window, and
it goes away in full screen. It has no proxy icon to drag. `.plate` files
open on double-click or when dropped on the Dock icon, and appear under
Open Recent. Closing with unsaved work asks first, and so does quitting,
once for each window that has some. Window geometry is remembered, and
the documents open when you quit are opened again at the next launch,
unless _Reopen documents from last session_ is turned off in Settings.
Edit ▸ Emoji & Symbols, which macOS adds to the menu, opens the system
character palette, which is how most emoji get picked. In the Text tool
what you pick is typed; under any other tool it loads the brush. macOS
also adds Writing Tools and AutoFill to the Edit menu, and nothing an app
can do keeps them out; they act on text fields and do nothing on the
canvas. Start Dictation, which it would add too, is turned off.

macOS hides the pointer while you type, until the mouse moves, and the
canvas takes its keys the way a text field does. Pressing Space to pan
can hide the pointer for that first press; it comes back as soon as the
drag starts and stays up for the rest of the pan. The same goes for the
single-key shortcuts outside the Text tool, such as `X` and `D`. This is
a known issue, in the app and in a browser alike: the pointer is hidden
before the app sees the key, and nothing an app can do brings it back
without giving up the character palette and input methods under tools
other than Text.

Each document opens in its own window. File ▸ New opens a new window,
and File ▸ Close Window (`Cmd+W`) closes one.
File ▸ Open… opens one too, unless the current window holds an empty,
unchanged Untitled document, which the file takes the place of; a
double-click in Finder does the same. Opening
a file that is already open brings its window to the front. A second empty
window is called Untitled 2, and so on, so the Window menu can tell them
apart.

To go through a folder of art one file at a time, use File ▸ Open in
Current Window… (`Cmd+Option+O`) instead: the file takes the place of the
document in front, in the same window, after asking whether to save any
unsaved changes. Dropping a file on the window does the same. A file
already open in another window brings that window to the front instead.

Saved themes and hotkey sets are shared, so a theme saved in one window
shows up in the others, and so are the General tab's settings:
the appearance, the backdrop, the cursor style and _Disable blinking
text_. Everything else is each window's own: the hotkey set in use,
recent characters, the emoji skin tone, the panels, the paste mode and
the rest of the View settings. A new window starts with the ones you used
last. Copying in one window and pasting in another keeps the colors and
attributes, as it does within one window.
