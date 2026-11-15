# User guide

How to draw with Ascii Plates: the tools, the panels, the files it reads
and writes, and how it behaves as a Mac app. For what the app is and how
to run it, see the [README](../README.md).

## Drawing

Click a cell and type. Arrow keys move the cursor; the character you last
placed becomes the current one, so the brush is always loaded with it.

**Tools** — `T` type, `B` brush, `L` line, `R` box, `O` ellipse, `G` fill,
`E` erase, `P` stamp, `S` select, `Q` lasso, `I` dropper, `N` spline,
`K` reference, `C` crop, `H` pan.
The painting tools outline the cell under the pointer and show the character
they would leave there. Single letters work whenever the Type tool is not
active; `Ctrl`/`Cmd` + `1`–`9` always works, because in Type mode every key
is a character. Only the first nine have a number — the accelerator is a
single digit — so the order puts the drawing tools first and leaves the rest
on their letters.

**Box and ellipse** are dragged out the way each shape is described. A box
runs corner to corner. An ellipse runs from its centre outwards: the press
is the middle and the drag is the radius, which is why every ellipse is an
odd number of cells across and down, and why a circle has a cell at its
middle. Both draw as an outline or filled; the choice sits under the tools
and only appears when one of them is active. Holding shift squares the shape
off against the shape of a cell, so a square is square and a circle is round
on screen — roughly twice as many columns as rows, because that is what a
monospace cell measures. The drag is not pinned to the canvas: carry it past
the edge, or press outside it, and the shape keeps growing, which is how you
get a gentle arc across a plate — the inside of a circle much larger than
it. Only the part that falls on the plate is drawn. Both show the shape
dashed as you drag, the way the line tool shows its run, with the guide
running through the middles of the cells rather than around the outside of
them, and the glyphs ghosted where they will land. The right button erases
instead of drawing.

**Stamp** puts whatever was last copied down at the cell you click, as many
times as you like, following the paste mode. The block is ghosted under the
pointer, clipped to what would really be written.

**Crop** is a frame rather than one attempt at a rectangle. Picking the
tool puts a frame around the whole canvas, with handles at the corners and
the middle of each edge: drag a handle and that edge moves, drag inside and
the frame travels whole, drag outside it and a fresh one comes out of
nothing. Inwards it trims the canvas; outwards it adds blank cells on that
side, which is the only way to add room on the left or the top — the Plate
panel's two size fields anchor the art at the top-left. Holding shift on a
corner keeps the frame's proportion. Whatever the crop would cut away is
washed over, so the framing is judged against the art rather than in the
abstract. `Enter`, the Apply button or a double-click inside cuts the canvas
to it; `Esc` or Reset puts the frame back around the sheet, and changing
tools drops it.

**Reference** lays a picture over the plate to trace from. Drop an image
file anywhere on the window, paste one, or choose _Load…_ on the options
bar, and it comes in fitted to the whole canvas at 40% opacity, with the
Reference tool in hand. Drag the picture to move it; drag a corner or an
edge to resize it freely, hold shift on a corner to keep its shape, and
hold alt to resize it about its middle. The arrow keys nudge it a cell,
or a tenth of one with alt. The options bar has its opacity, _Load…_,
_Reset_ to put it back as it was loaded, and _Remove_. It is drawn over
the art and under the grid, and it may run off the sheet onto the
pasteboard.

There is one picture at a time; a second one replaces the first and
keeps its opacity. It is saved inside the .plate file at full size, so a
plate reopens with what it was being traced from, and it never reaches an
export. Moving it, resizing it and replacing it are not undo steps --
setting up the desk is not drawing -- but its place is kept in cells, so
zooming leaves it where it was on the plate, and a crop carries it with
the art, both ways.

**Nib** is what the brush, eraser, line and shape outlines draw with: five
of them, shape and size together, with `[` and `]` to walk the ladder. One
cell, then a two-cell block, a three-cell cross, a five-cell disc, and an
eight-by-four block for laying down a wash. Each button draws the nib it
sets, cell for cell, so the row is a picture of the choice rather than a
number.

Counted in cells rather than pixels — a nib is a footprint, and "three
cells across" is the thing being chosen, even though three cells square is
an upright rectangle to look at. That is also why the largest is eight
across by four down: it is the one big enough to read as a shape, and the
shape wanted is a square, which on half-width cells means half as many rows
as columns. The disc is the same stencil the ellipse tool fills, so a dab
is a circle of exactly the size that tool would have drawn.

Shape and size were two controls for a while, which multiplied out to
fifteen buttons and only ten different nibs: the three shapes come to the
same cells at one and two, and a circle through the centres of a three-cell
grid misses nothing, so the disc is still a block at three. Five whole nibs
say the same thing without the arithmetic.

The segment appears on the options bar only when the active tool draws a
stroke; a filled shape has none, so it does not show.

Type and Select hand off to each other on intent: dragging in the Type tool
starts a selection, and clicking without dragging in Select or Lasso puts
the cursor back where you clicked.

**Function keys** type whatever the active hotkey set binds them to — a
single character or a whole run. Shift-click a key to bind it to the current
character, alt-click to clear it. Sets are switchable, so a different cast of
characters can sit under the keys for each scene. The built-in sets are
always there, as the themes are; rebinding one marks it _modified_ at the
top of the list, and picking its plain name below puts its keys back.
_New_ adds a set of your own, listed under Saved, which can be renamed
and deleted.

**Characters** are browsed by category — Unicode blocks, grouped under
Drawing, Symbols and Text — or searched by Unicode name, by alias, or by
code point (`U+2500`, `2500`). A search always looks through everything;
the category select reads "All categories" while it is on, and comes back
when the search is cleared. The grid lists the glyphs the plate's own font
has under the font's name, and the ones another installed font draws under
**Fallback**. What the font has is read
from its file, so the split is exact; characters no font can draw are left
out. Categories made of several blocks label each block. Emoji that take a
skin tone are listed once, in the tone chosen beside the grid. The line
under the grid names the selected character and the font that actually
drew it. **Used** lists every character the drawing already uses, in code
point order, leaving out the border, the title and the caption. Click a character to load the brush with it, double-click to
place it at the cursor. **Recent** holds the characters that have actually
been placed — browsing the catalogue does not fill it — and is shown in code
point order, so a palette you have learned the shape of does not reshuffle
every time you use something from it. The catalogue is generated from the
Unicode Character Database; regenerate it with `npm run generate:characters`.

**Undo and Redo** name the step they would take, in the Edit menu --
_Undo Paint_, _Redo Change theme_ -- and say in the footer what they did,
which matters most for a step nowhere on screen: a palette edit, a mask,
cells scrolled out of view. The footer's word lasts until the next step.

**The footer** shows the brush: its two colours as chips and its
character on white. Hover a chip for the colour's name and the hex it comes
out as, and the character for its Unicode name and code point.

**Selections** come from the marquee or the lasso and behave the same way
afterwards. They are drawn as marching ants with no tint over the cells, so
the artwork reads true inside one. Drag inside one to move its contents --
the cells travel as a preview and are only written down on release, so a
drag never ploughs through what it crosses. Shift adds, alt subtracts. The
footer counts the selection as it is dragged out, not only once it is
released. A selection lasts until you pick a tool that has nothing to do
with one: Select, Lasso and Pan keep it, anything that draws drops it. To
stencil a layer for longer than that, make a mask.

**Masks** stencil a layer without erasing anything: make a selection, then
_From selection_ in the Layers panel. The mask can be inverted, turned off
and on, or read back out as a selection.

**The Background** is the last row in the Layers panel, under a divider:
the paper, the border and the lettering, as one layer that cannot be
painted on, moved or deleted. Its eye hides all three together. With the
Background hidden the cells nothing has given a background to show as a checker in
two tones of the paper, half a cell per square, so a glyph with no
background reads as ink on checker and a background with no glyph reads
as a flat cell. Alt-click any eye to see that layer alone; alt-click again
to bring the others back. Its colours are Default's, set in the Colors
panel; its border, margin, title and caption are under _Border_ in the
Document panel.

**Colors** has a section for each channel. A click on one of the sixteen
under _Fg_ sets the foreground and one under _Bg_ the background; the
pressed swatch shows which slot each is on. **Default**, under each, is
the plate's default colour for that channel: the Background's paper and
ink. A cell painted in it follows Default wherever it goes, and exports
to ANSI as the terminal's own colour. Double-click Default (or press
Alt+Down on it) to choose which of the sixteen it is. **Transparent**,
under _Bg_ only, lets the layer below show through. The two chips at the top show the brush, with its colours named
beside them; _Swap_ exchanges them (not while the background is
transparent, since a foreground cannot be) and _Reset_ goes back to
Default on Transparent.

**Swatches**, under the palette, keeps colours from outside it to hand.
One you pick in the colour window or with the dropper joins at the end and
stays until you change it, up to 32. Here one set serves both channels:
the left button sets the foreground and the right button the background,
and Shift-click is the right button. Double-click a swatch to change it,
or press Delete with it focused to remove it.

**The colour window** opens from a chip, the plus in Swatches, or a
double-click on any swatch. _True Color_ picks any RGB value from a
spectrum, by its R, G and B values or its hex, or from the system's own
picker. _256 Color_ shows the 256-colour table's fixed colours: the colour cube
seen down its grey axis, one lightness layer at a time, and the grey ramp
under it, or type the colour's index. New and Current, at the bottom, show
what is changing. Nothing changes until OK.

**The palette** is the plate's own. A theme is sixteen colours and a
pair of default colours loaded into it, and choosing one sets both.
Double-click a swatch to change that slot; the theme then reads as
_modified_ at the top of the list, and picking its own name below puts
its colours back. Changing Default marks it modified too. _Save…_ keeps
the palette as a theme of your own, listed under Saved after the
built-in ones for any plate to use; _Rename_ renames one and _Delete_
removes one, putting the open plate back on the default theme if it was
using it. Every other plate carries its own copy of the colours, so
deleting or changing a theme never recolours it.

**Grid, Guides and Reference image** are the three buttons at the foot of
the tool column: the cell grid, the guides, and the picture being traced from. The guides
are a dashed outline that shows where the border sits while no rule is
drawn, and dashed lines a third and two thirds of the way across and down
the space inside the border, for composing by the rule of thirds. The
grid and the guides start off. Each is a switch, and the View menu has them too, along with Splines,
which the Spline tool shows in any case. Picking up the Reference tool
turns its picture back on.

**Rulers** run along the top and left of the canvas, counting cells from
the plate's top-left corner with a number every ten, and a line in each
follows the pointer. They are on to start with, and switched from the
View menu or Cmd+R.

**The font** is part of the plate and saved with it, because the plate's
proportions are the font's: the same grid at a different cell width is a
different picture. It is set in the Document panel -- family, size,
spacing and line height -- where _Reset_ goes back to the font a new plate
starts with. The family list starts with that default, followed by the
installed fixed-pitch fonts. Until you choose otherwise, a plate
starts in whatever font the system draws `monospace` in, under that font's
real name. A plate whose font this machine does not have says so in the
list, and is drawn in the default until another is chosen.

_Ambiguous_ sets how many cells a character Unicode lists as ambiguous
width takes -- most box drawing, the block elements, `○ ● → °`, Greek and
Cyrillic letters. Narrow (one cell) matches a Western terminal; Wide (two)
matches an East Asian one, or any terminal told to treat them as wide.
Changing it lays the art out again, asks first if that would overwrite
anything, and is one step to undo. Text export is unchanged: a Wide plate
only lines up in a terminal set the same way. The table comes from the
Unicode Character Database; regenerate it with `npm run generate:ambiguous`.

**Panels** do not have to stay in the sidebar. Drag one by its title, or
press the button beside the chevron, and it floats over the canvas as a
small window you can put wherever the work wants it — the character picker
most of all, being the tallest thing in the column. Clicking the title
still folds a docked panel; only a press that travels picks it up. A loose
panel does not fold, so it has no chevron: the one control is the button
that puts it back.

Dropping a panel on the column puts it back, at whatever height you let it
go — which is also how the column is reordered, since a panel can be taken
out and dropped in somewhere else. A line shows where it would land. The
button returns a panel to its own place instead, without disturbing the
order. Where every panel is, and the order they are stacked in, is
remembered between sessions.

**Space** or the middle button pans. `Ctrl`/`Cmd` with the wheel — or a
trackpad pinch — zooms about the pointer.

## Files

`.plate` is versioned JSON with the three cell channels run-length encoded,
so an empty canvas is a single run and a diff stays readable. Plates also
export to plain text, to ANSI, and to PNG at up to 4× for print.

A cell's colour is one of the three kinds a terminal has: a palette slot,
a fixed colour from the 256-colour table, or a 24-bit colour of its own.
ANSI export writes each as what it is — `31`, `38;5;208`, `38;2;240;120;60`
— so the sixteen slots and the default colours are left to the terminal
that shows the file. _ANSI (all colors as RGB)_ writes every colour as RGB
instead, the palette's and Default included, so the file looks the way the plate
does wherever it is opened.

Dropping a file on the window opens it. Plain text comes in as characters;
anything carrying escape sequences is read as ANSI — colour in all three
kinds, bold, italic, underline and strikethrough, cursor movement, and
SAUCE metadata trimmed off the end — so existing art opens coloured rather
than full of literal escapes. Detection is by content, not by extension,
and pasted text is read the same way. The reading is a modern terminal's:
bold is weight, and a bright colour is `90`–`97`. Art drawn for DOS, where
bold meant a brighter foreground, opens with those cells bold instead.

## On macOS

It behaves as a document-based application: the window carries the plate's
name, a proxy icon you can drag, and the modified dot. `.plate` files open
on double-click or when dropped on the dock icon, and appear under Open
Recent. Closing with unsaved work asks first. Window geometry is
remembered. Edit ▸ Emoji & Symbols opens the system character palette,
which is how most emoji get picked.
