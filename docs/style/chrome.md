# Chrome

How the window around the plate is drawn: flat, grey and bevelled, in the
manner of a late-90s desktop application: Windows 2000's Classic scheme,
whose lighter faces and softer darkest line changed no widget of
Windows 95's, in neutral greys rather than its warm #d4d0c8. A tinted
face shifts how every palette colour beside it looks. Every value here is a token in
`:root` at the top of `src/ui/styles.css`; a rule names the token rather
than writing the value out again. Icons have their own guide, in
[icons.md](icons.md), and so do the words, in [copy.md](copy.md).

## Colour

Three greys, white and black make the chrome. Colour beyond that has to be
doing work.

| Token | Value | For |
| --- | --- | --- |
| `--chrome` | #d4d4d4 | The frame, and every face |
| `--chrome-face` | #e6e6e6 | A bevel's inner light line |
| `--chrome-shadow` | #8a8a8a | A bevel's shadow line; the Theme Editor's picture well |
| `--chrome-stipple` | #a0a0a0 | The dark half of the unavailable checker |
| `--chrome-light` / `--field` | #ffffff | A bevel's outer light line; fields and wells |
| `--chrome-dark` | #404040 | A bevel's darkest line, the focus ring, the default button's outline |
| `--text` | #000000 | Text |
| `--text-secondary` | #404040 | Text that is quieter but still read: units, hints, shortcuts, field labels |
| `--text-disabled` | #8a8a8a | Disabled controls only. About 2:1 on the chrome, on purpose |
| `--highlight` | #000080 | A selection, an open menu, a file held over the window |

### The backdrop

The canvas is not drawn on the chrome. Behind it is the backdrop,
`CHROME.backdropDark` (#2e2e2e) or `CHROME.backdropLight` (#b8b8b8) in
`src/render/renderer.ts`, chosen by `backdropColor`: by default dark
behind a dark canvas and light behind a light one, judged by the plate's
default background (_Adapt to color theme_), or as the Backdrop setting
fixes it. From 28 December 2026 it followed the chrome by default
(_Match appearance_), as Illustrator's _Match User Interface Brightness_
and GIMP's _From theme_ do (both verified), and matching the canvas was
the option. Matching the canvas is the default again and the chrome's
option is gone, which breaks from those editors on purpose: the
surround suits the art, black art is never dimmed on the light grey in
the light appearance, and the cost, the light grey inside dark chrome
behind a light canvas, is what _Dark_ is for. Neither
is the middle grey: the inverse marks (the cursor, a drag's outline)
are the difference against what is under them, and a middle grey has no
opposite. The dark one stays a step above black so a black canvas still
shows where it ends. A line about a CSS pixel wide runs round the
canvas, touching it, as Aseprite's sprite border does: `CHROME.canvasEdgeOnDark`
(#6c6c6c) on the dark backdrop and `canvasEdgeOnLight` (#6e6e6e) on the
light one, set off from the backdrop so it shows whatever the paper is.
Outside it the canvas casts a soft shadow, Photoshop's default border,
which on its own was lost on the dark backdrop and darkened the edge
cells. The preview window and the Font Browser draw both round the
plate on their backdrop too (`drawSheetEdge`). While a crop is framed
both go round the crop area instead,
and what the crop cuts away is washed in the backdrop's colour
(`CHROME.cropShade`), so it fades into the surround.

A dialog is centred over the window and then nudged onto whole device
pixels (`useWholePixels` in `src/ui/Modal.tsx`), since centring puts it
half a pixel off whenever the window and the dialog differ by an odd
number of pixels, which on a 1x screen blurs every bevel in it.

The window's own title bar on macOS is drawn by the page (`.window-title`,
`src/ui/TitleBar.tsx`), 32px tall with the document's name in
`--ui-size-display` bold, greyed while another window is in front. In dark
it is `--chrome` with the name centred and no line under it, so it reads
as one surface with the options bar. In light it copies macOS 26's own:
white, a #ebebeb hairline at its foot, the name beside the window buttons. A dialog's backdrop does not dim it. The system takes
every press on it, so anything that floats is held below
`titleBarHeight()` (`src/ui/windowTitle.ts`), `--window-title-height` in
the stylesheet.

Title bars are grey, except a dialog's. A floating window's is told from
a docked panel's by depth and a grip rather than by colour; a dialog's is
navy (`--title-bar`), since it is alone over a dimmed window; see Windows.
In dark it is slate, oklch(0.37 0.045 258): the blue was the brightest
thing on screen there.

## Bevels

Four, and nothing else. Each is a border colour and, for the two-line ones,
an inner line drawn as an inset shadow.

| Bevel | Tokens | For |
| --- | --- | --- |
| Raised | `--bevel-raised-border`, `--bevel-raised-inner` | Anything pressed, and anything that floats or frames: buttons, panels, menus, windows |
| Sunken | `--bevel-sunken-border`, `--bevel-sunken-inner` | Fields, a pressed button, and every well holding white or the canvas (`.well`) |
| Thin sunken | `--bevel-sunken-border` alone | Status cells, and swatches: around the group in the Colors panel (`.swatch-well`), around each one elsewhere, being too small to give up two pixels a side |
| Etched | a shadow line then a light one | Separators, the seams between the window's regions, group boxes |

An inset shadow paints under a box's children. Where a child has a
background that would cover the inner line -- a title bar, a list row, the
canvas -- the box takes a pixel of padding (`.panel`, `.well`) or draws the
line over the top in a pseudo-element (`.canvas-area::after`).

## Type

`--ui-font` throughout, `--mono-font` for readouts and keys. Glyphs shown as
content -- the hotkeys, the character grid, the selected character -- are
sized apart from this.

| Token | Size | For |
| --- | --- | --- |
| `--ui-size` | 12px | Everything, mono included |
| `--ui-size-small` | 11px | Hints, help text, the character grid's headings, compact buttons |
| `--ui-size-caps` | 10px | Uppercase captions: title bars, field labels, hotkey keys, ruler numbers. `--caps-tracking` |
| `--ui-size-display` | 13px | The name in About, and the theme heading the Theme Editor's group box |

Hint text -- help under a field, a heading inside a list, the captions on
a row of wells, a note beside a row -- is `.hint`: `--ui-size-small` in
`--text-secondary`. A rule for one of them sets only its layout.

## Controls

`--control-height` (21px) for a control, `--control-compact` (18px) for one
in a list row or a tight spot. A pressed button sinks: the bevel inverts and
its content moves a pixel down and right. A button in the tool column that
stays down (the selected tool, a style or view switch that is on) also
takes a one-pixel checker of white and chrome on its face (`--latch`),
so it reads apart from one being clicked. Dark draws these differently
(see [the dark design](../design/dark-appearance.md)): the tool column's
buttons are flat until the pointer is over them, and one that stays down
is filled with `--latch-fill`, a soft blue, rather than checkered; the
collapsed sidebar's panel slots do the same. The rest of what light
checkers (an options bar switch, a segment, a latched status cell)
keeps its raised face in dark, with a one-pixel blue edge
(`--latch-edge`) in place of the bevel, a faint blue tint
(`--latch-tint`) and white text, and does not nudge its label; a button's face (`--button-face`, which a
button takes as its `--chrome`) is `--surface-raised`, a step over the
panel. Tabs keep their sheet's face, being part of it. In light the face is the chrome. A checker of `--chrome-stipple` and
chrome is the other one, and means unavailable: the empty wells in the
Colors panel's Swatches wear it, a pattern no kept colour can be
mistaken for. It was the shadow tone, which drew the eye to the empty
slots; a sparser one, a pixel of shadow in every two by two, was tried
and dropped.

A button with a key of its own sinks while the key is held, as it does
while the mouse is down, for a tenth of a second at the least so a tap
is seen. It says which key with `data-shortcut` (see `src/ui/keyPress.ts`),
and only takes a key that always means it: the press is shown before
the key is handled, whatever the handler then does. A button its own key
has just disabled stays sunk until the key is up, greyed: the Stamp's
_Clear_ on Esc, the selection's _Delete_ on its key, Crop's _Apply_ on Enter. A key that
finds its button already disabled does not sink it. The paste modes sink
for T, O and U. A button its key stands in for only some of the time
takes the key only then: the Spline bar's _Delete spline_ takes the
delete key while the spline is selected by its line, and not while a
point is, when the key deletes the point.

A button for a tight spot is `.button-compact`: `--control-compact` tall,
in `--ui-size-small`. The Colors panel's Swap and Reset, the Theme
Browser's Copy and Character Lookup's Undo and Clear are drawn with it.

The buttons at the end of a title bar are flat at rest, with no groove
between them and the grip or between each other (both were taken out as
more lines than the bar needed, and the 3px gap that held the second
went with it, the buttons' own width keeping the glyphs about 7px
apart), and take a thin sunken bevel while pressed, drawn as shadows so they keep their
size. A button that opens a menu stays sunk while the menu is open.

The web menu bar's titles hot-track, as Windows 98's did: a thin raised
bevel under the pointer, and a thin sunken one while the menu is open.
So do the status bar's three cells that can be clicked, the canvas
size, the zoom and the view, whose sunken border turns thin raised
under a pointer that hovers. Only they do; the same hover on the title
bars' buttons, the colours in the Colors panel and the selected
character at the foot of the Characters panel was tried and dropped.
The colours stay flat while held as well: a sunken press on them was
tried and dropped. The selected character sinks further into its well
while held. The plus in the Colors panel's
Swatches does not hot-track: a flat cell among flat tiles was taken for
an empty one, so it wears a thin raised bevel at rest and a thin sunken
one while held. The Theme Editor's colors do sink while held, the
bevel's inner lines inside their thin edge, since a click there opens the
Color dialog rather than picking.

The default button, the one Enter presses, has a one-pixel black outline
outside its bevel (`--default-outline`; the quieter text in dark), the era's mark for it, and its focus ring drawn inside
rather than as an outline. Every dialog's submit button has it from the
modal's own rule; anywhere else a button takes `.default-button`, though
none does now. The options bar's commands do not wear it, Crop's _Apply_
and the Spline tool's _Finish_ included, though Enter does them: the
outline says which button closes a dialog, and the bar never closes. A
command's key shows instead by sinking the button while it is held.

### Segmented buttons

One of a few, chosen. Raised buttons set edge to edge, sharing a border,
the chosen one sunk with the checker on its face (in dark, edged in blue). The joined shape says
"pick one" before any button is read, which a row of separate raised
buttons cannot, since it says "any of these". On the options bar they
carry the shape style, the nib, the curve and the paste mode; separate
raised toggles carry the cell parts, any of which can be on at once.

They replaced a segmented tray: a thin sunken well holding flat buttons,
where only the chosen one was drawn. With drawings on them that worked,
since a small picture in a square reads as a button anyway; with words it
did not, and _Transparent Over Under_ read as one line of text with the
first word boxed. Every choice needs its own edge to look pressable.

### Tabs

Settings, the Color dialog, Character Lookup, the Theme Editor and the
Font Browser draw their tabs one way, through `TabStrip` (`src/ui/TabStrip.tsx`) and the
`.tabs` and `.tab-body` rules: buttons with their foot taken off over a
raised sheet, the chosen one standing three pixels taller and open into
the sheet. A tab keeps the button's bevel and never presses in.

The strip is one tab stop, on the chosen tab. Left and Right open the tab
beside it and wrap at the ends; the tab opens as the arrow lands, since
no sheet is slow to show. Settings once drew its own strip, two pixels
taller, and was the only one with the arrows.

### The options bar

One line, one height always. The tool's name in the title bars' type,
`--ui-size-caps` bold uppercase with `--caps-tracking`, so it heads the
tool column as a panel's title heads the panel and is not read as one
more title of the menu bar above it on the web; then its settings in three
zones, each opened by the etched rule: the cell (which parts it writes,
clears or picks up), behavior (how it lays cells down or how far it
reaches), and display (what you see). Commands come last, in a zone of
their own after the rule, with no caption. They once sat at the far right
after a spacer, where they read as a second toolbar and moved with the
window. Captions are `--text-secondary` with a colon, so a caption reads
as the name of what follows. A caption and its control are a pair, 4px
apart; pairs sit 12px apart, so a caption is never read with the control
before it. Each job has one widget: toggles for any-of, segmented
buttons for one-of-a-few, a checkbox for a yes or no, a dropdown for one
of many, a stepper for a number, a trackbar for a number judged by eye,
and a plain button for a command. A control that cannot act yet is
greyed in place, its caption with it, rather than hidden, so nothing on
the line moves.

The bar runs the whole width of the window, over the tool column, the
canvas and the sidebar, and ends at its last option. The sidebar's
switch ended it for a long while, a toggle like the bar's others, down
while the sidebar was expanded, a slot wide after a rule on the
collapsed sidebar's seam, so that collapsed it headed the slot column;
it was in the same place at both widths, but on a bar over the sidebar
rather than on the sidebar. Before that it stood at the foot of the
tool column, the window's width from what it moves, and before that the
sidebar had a band of its own at the bar's height with a _Collapse_
button on it, which was a second bar beside the first. It was then a
tab on the sidebar's seam, and is now a strip across the sidebar's
top; see the sidebar, below.

### The hotkey bar

One line, 26px wells in a 31px bar. A _Hotkeys_ label in the title bars'
type, the set list beside it, as wide as its longest name up to 120px, then the twelve keys past a
16px gap, the set and the keys centred together under the canvas area,
so the row moves as the sidebar opens and closes, and held 8px off
either end of the bar when the canvas is too narrow to centre on. When
the whole row fits beside the sidebar it is also held 8px clear of the
sidebar's edge rather than the window's, so in a narrow window with the
sidebar collapsed it does not run under the slots with room to spare at
the left. No ridges on the label:
those are a grip, and this bar does not move. No rule after the set.

A key is its name, then its character in a well: the field's full sunken
bevel, two columns wide whatever it holds, a narrow character centred on
the white, as the status bar's well is. The name goes first, as Moebius
and PabloDraw put it. The keys are not in banks of four: they are evenly
spaced 8px apart, more than the 3px between a name and its well, closing
to 2px as the window narrows to 744, with 8px clear at either end of the
bar. The key is a button with no bevel of
its own, as the Characters panel's selected character is, so pressing it
sinks the well further, the dark inner line doubling at the top and left
and the character moving a pixel down and right; under the pointer it
keeps its look. The current character is not marked on the bar. An
unbound key's well is stippled, as the Colors panel's empty wells are,
and does not sink, since pressing it does nothing.

### The sidebar and its slots

Three rules hold the sidebar together, and anything added to it follows
them.

- **Bars span, columns stand.** The menu bar, the options bar and the
  status bar run the window's width. The tool column and the sidebar
  stand between them and start under the options bar. A column has no
  bar of its own. The sidebar's switch, a strip across its top, is the
  one exception, and it is a button the strip's width, with nothing on
  it but the chevron, not a bar of controls.
- **A show or hide is a latch, and the sidebar's is a handle.** Anything
  that shows or hides part of the window is a toggle drawn down while
  the thing is shown, named for the thing and not for the move: _Cell grid_,
  _Guides_, _Reference Image_ and _Preview window_ at the foot of the tool
  column, each with a row in View ▸ Show (or, for the preview window, in View) and
  a key. A switch with a menu on a right-click, the Guides button's, has
  a small black triangle in its bottom-right corner. The sidebar is the one
  exception. Its switch says which way the seam goes: a push button
  named for the move, _Collapse the sidebar_ or _Expand the sidebar_,
  wearing the fold chevron turned to the seam's axis and pointing the
  way the seam will go. Its View row and key (`Ctrl`/`Cmd+.`) stay, as
  its siblings have them.
- **One move, one word, one mark.** The sidebar _collapses_ and
  _expands_, on the latch. A panel _floats_ and _docks_, on the arrow. A
  panel _folds_ and _opens_, on the chevron. No other words for these
  appear in a tooltip, a menu or the guide.

The expanded sidebar holds the docked panels in a fixed order. A
floating panel leaves nothing behind: the column closes up, and the
panel's dock button, or a drop anywhere on the sidebar, puts it back in
its place. A sunken bar was once left where a floating panel had been;
it was a third control for docking and a heading that looked pressed,
and it went.

Collapsed, every panel has a slot: a button with the panel's name in the
title bar's type, on its side, raised while the panel is behind it and
sunken with the checked face while the panel floats. A raised slot
floats its panel, on a click or a drag; a sunken one docks it. Every
name stays in the strip whether its panel is in or out, so none moves
under the pointer.

A panel floated by its button or its slot lands at the top right,
against the sidebar. A floating window whose title
bar is there already pushes it down to just below that title bar, the
era's cascade, so every title stays in reach; panels, Character Lookup
and the preview all count. The arrow keys go from slot to slot.

The switch (`.sidebar-switch`) is a strip across the top of the
sidebar's column (`.sidebar-column`), and the whole strip is the
button. It is a control's height, flat as a title bar's buttons are,
with the title bar's shadow line under it. It runs over the panels and
their scrollbar both, out of the box that scrolls, so it never scrolls
away and the scrollbar starts under it, level with the first panel
and two pixels clear of the strip, as the panels are, with two
pixels between it and the window's right edge. The chevron stands at the seam
end, nearest the canvas; collapsed, the strip heads the slots with the
chevron in its middle. It sinks while pressed as a title bar's buttons
do, a thin sunken bevel with the chevron a pixel down and right. It
was a 16 by 44 tab on the seam, hanging out over the ruler's end, the
well's bevel and the backdrop, which lined up with none of them.

### Steppers

A number with step buttons of its own, inside the field's well, one at
each end, as the era's combo box held its arrow: minus at the left, plus
at the right, drawn with a two-pixel stroke, and embossed when greyed. The browser's
spin arrows were two targets of about eight pixels on a 21px field;
these are 16 by 17. The button that would pass a limit is disabled, and
a held button repeats. They take no tab stop, since the field steps
with the arrow keys. `NumberField` draws them with `stepper`.

### Trackbars

A groove in the sunken bevel, 4px deep, and a thumb 11 by 19 that is a
raised button like any other. Never the browser's own slider, whose
rounded thumb and coloured fill belong to another system.

## Windows

A window is a raised frame, a grey title bar 19px tall with a flat close or
dock button at its end, and `--drop-shadow`, the hard offset shadow that
says it is above the rest. The title bar is itself raised, a strip lit
along the top and shaded along the bottom.

A dialog's title bar is different: `--title-bar`, the highlight's navy
(slate in dark), 18px tall, its
title in white at body size and in the case it is written, and its close
a small raised button, 16 by 14, at the end of the bar.

The buttons sit at the right end of every bar, panel and dialog alike, as
they did on the desktop the chrome is drawn from. Panel apps on the Mac
keep them there too, and the Mac's own window buttons on the left belong to
the whole window, not to a panel.

A title bar that can be dragged carries a grip after its name: raised
ridges, a light line over a shadow one, three of them, the same docked or
floating. A dialog cannot be moved, so its bar has no grip.

A window that resizes does so from every edge and corner, four pixels
in, with nothing drawn there: the pointer's arrows say what they are.
The floating Characters panel, the one panel that resizes, also has a
size grip in its bottom-right corner, over the space its footer leaves:
three ridges on the diagonal, each a light line over two shadow ones, as
the era drew a window's size grip. It has no tooltip, as the edges have
none. The preview window, which always resizes, has no grip.

A dialog's buttons come in one of two rows. A question (Unsaved, Cut,
a name, a delete) shares its width among them with `.grow`. A
window-sized dialog (Settings, Canvas Size, Color, Theme Editor, Fonts, Hotkey Editor) sets them at
the right with `.modal-actions-end`: at least 72px wide, 6 apart, 8 below
what they act on, with no rule above. Buttons that act on one part of the
window go inside that part's group box, whose foot then closes them off
from OK and Cancel, as the Theme Editor's Save and Rename do.

Dialogs have three pixels of frame inside the bevel. The preview's title
bar runs the full width inside the bevel, and its picture sits in a
sunken well in three pixels of frame under it, as dialogs have; a
floating panel has one, as it did in the sidebar, so nothing inside it
lays itself out again on the way out. Menus are raised and take the same
shadow.

## Spacing

2, 4, 6 and 8 pixels. Rows are 2 apart, a panel's body is padded 4, a group
box 6, and a dialog's sections sit 8 apart. Odd numbers belong to pressed
states, where content moves by one.
