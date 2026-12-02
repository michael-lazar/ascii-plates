# Chrome

How the window around the plate is drawn: flat, grey and bevelled, in the
manner of a mid-90s desktop application. Every value here is a token in
`:root` at the top of `src/ui/styles.css`; a rule names the token rather
than writing the value out again. Icons have their own guide, in
[icons.md](icons.md), and so do the words, in [copy.md](copy.md).

## Colour

Three greys, white and black make the chrome. Colour beyond that has to be
doing work.

| Token | Value | For |
| --- | --- | --- |
| `--chrome` | #c0c0c0 | The frame, and every face |
| `--chrome-face` | #dfdfdf | A bevel's inner light line |
| `--chrome-shadow` | #808080 | A bevel's shadow line; the canvas backdrop |
| `--chrome-light` / `--field` | #ffffff | A bevel's outer light line; fields and wells |
| `--chrome-dark` | #000000 | A bevel's darkest line |
| `--text` | #000000 | Text |
| `--text-secondary` | #404040 | Text that is quieter but still read: units, hints, shortcuts, field labels |
| `--text-disabled` | #808080 | Disabled controls only. About 2:1 on the chrome, on purpose |
| `--highlight` | #000080 | A selection, an open menu, a file held over the window |

Title bars are grey, except a dialog's. A floating window's is told from
a docked panel's by depth and a grip rather than by colour; a dialog's is
navy, since it is alone over a dimmed window; see Windows.

## Bevels

Four, and nothing else. Each is a border colour and, for the two-line ones,
an inner line drawn as an inset shadow.

| Bevel | Tokens | For |
| --- | --- | --- |
| Raised | `--bevel-raised-border`, `--bevel-raised-inner` | Anything pressed, and anything that floats or frames: buttons, panels, menus, windows |
| Sunken | `--bevel-sunken-border`, `--bevel-sunken-inner` | Fields, a pressed button, and every well holding white or the canvas (`.well`) |
| Thin sunken | `--bevel-sunken-border` alone | Status cells and swatches, which are too small to give up two pixels a side |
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
takes a one-pixel checker of white and chrome on its face, so it reads
apart from one being clicked.

A button with a key of its own sinks while the key is held, as it does
while the mouse is down, for a tenth of a second at the least so a tap
is seen. It says which key with `data-shortcut` (see `src/ui/keyPress.ts`),
and only takes a key that always means it: the press is shown before
the key is handled, whatever the handler then does.

A button for a tight spot is `.button-compact`: `--control-compact` tall,
in `--ui-size-small`. The Colors panel's Swap and Reset, the Theme
Editor's Copy and Character Lookup's Undo and Clear are drawn with it.

The buttons at the end of a title bar are flat at rest, ruled off from the
grip by an upright etched groove, and from each other by another. They
hot-track, as Windows 98's flat toolbar buttons did: a thin raised bevel
under the pointer, and a thin sunken one while pressed, both drawn as
shadows so they keep their size. A button that opens a menu stays sunk
while the menu is open. The menu bar's titles do the same, so anything
flat that can be pressed answers the pointer alike. A grip does not: it
is taken hold of, not pressed. Nor does a dialog's close, which is raised
already.

On the web, a title band above the menu bar carries the document's name
as Save names its file, with `.plate` on the end, in bold as it is spelt
rather than in the title bars' caps, and without a grip, since it cannot
be dragged. It is the desktop window's title bar, which framed the menu bar
from above; without it the menu bar read as a twin of the options bar.

The default button, the one Enter presses, has a one-pixel black outline
outside its bevel, the era's mark for it, and its focus ring drawn inside
rather than as an outline. Every dialog's submit button has it from the
modal's own rule; anywhere else a button takes `.default-button`, as the
options bar's _Apply_ for a crop does.

### Segmented buttons

One of a few, chosen. Raised buttons set edge to edge, sharing a border,
the chosen one sunk with the checker on its face. The joined shape says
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
canvas and the sidebar, and ends with its options. The sidebar's switch
ended it for a while, alone in the corner with nothing of its own to be
the end of; before that the sidebar had a band of its own at the bar's
height with a _Collapse_ button on it, which was a second bar beside the
first and a push button doing a latch's job. The switch is in the tool
column now (see below).

### The sidebar and its slots

Three rules hold the sidebar together, and anything added to it follows
them.

- **Bars span, columns stand.** The menu bar, the options bar and the
  status bar run the window's width. The tool column and the sidebar
  stand between them and start under the options bar. A column has no
  bar of its own.
- **A show or hide is a latch.** Anything that shows or hides part of
  the window is a toggle drawn down while the thing is shown, named for
  the thing and not for the move: _Sidebar_ stands with _Grid_, _Guides_,
  _Reference Image_ and _Preview_ at the foot of the tool column, last,
  and like them has a View row and a key (`Ctrl`/`Cmd+.`). The column
  never moves with the sidebar's width, so the switch is in the same place
  at both widths and a second press undoes the first. Its tooltip says
  what a press would do.
- **One move, one word, one mark.** The sidebar _collapses_ and
  _expands_, on the latch. A panel _floats_ and _docks_, on the arrow. A
  panel _folds_ and _opens_, on the chevron. No other words for these
  appear in a tooltip, a menu or the guide.

The sidebar is five slots in a fixed order, and every slot is always
drawn. A panel docked in the expanded sidebar is its own slot. Otherwise
the slot is a button with the panel's name in the title bar's type:
raised while the panel is behind it, which only happens in the collapsed
sidebar, and sunken with the checked face while the panel floats. A
raised slot floats its panel, on a click or a drag; a sunken one docks
it. Collapsed, the names are turned on their side. Expanded, a sunken
slot is the height of a folded panel and ends with the dock mark. So a
floating panel always has a place to go back to that can be seen, and
the collapsed sidebar is the expanded one with every panel behind its
slot, not a second widget.

A panel floated by its button or its slot lands beside the sidebar,
level with where it was. The arrow keys go from slot to slot.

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

A dialog's title bar is different: `--highlight` navy, 18px tall, its
title in white at body size and in the case it is written, and its close
a small raised button, 16 by 14, at the end of the bar.

The buttons sit at the right end of every bar, panel and dialog alike, as
they did on the desktop the chrome is drawn from. Panel apps on the Mac
keep them there too, and the Mac's own window buttons on the left belong to
the whole window, not to a panel.

A title bar that can be dragged carries a grip after its name: raised
ridges, a light line over a shadow one, three of them, the same docked or
floating. A dialog cannot be moved, so its bar has no grip.

A dialog's buttons come in one of two rows. A question (Unsaved, Cut,
a name, a delete) shares its width among them with `.grow`. A
window-sized dialog (Settings, Canvas Size, Color, Theme Editor, Fonts, Hotkey Editor) sets them at
the right with `.modal-actions-end`: at least 72px wide, 6 apart, 8 below
what they act on, with no rule above. Buttons that act on one part of the
window go inside that part's group box, whose foot then closes them off
from OK and Cancel, as the Theme Editor's Save and Rename do.

Dialogs and the preview have three pixels of frame inside the bevel; a
floating panel has one, as it did in the sidebar, so nothing inside it
lays itself out again on the way out. Menus are raised and take the same
shadow.

## Spacing

2, 4, 6 and 8 pixels. Rows are 2 apart, a panel's body is padded 4, a group
box 6, and a dialog's sections sit 8 apart. Odd numbers belong to pressed
states, where content moves by one.
