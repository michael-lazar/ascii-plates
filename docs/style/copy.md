# Copy

How the app's words are written: labels, menu items, tooltips, status
messages, dialogs and screen-reader names. The aim is one voice
throughout: clear, direct and professional. The chrome they sit in has its
own guide, in [chrome.md](chrome.md).

These rules came out of a review of every string in the app. Where an
example below is marked _not_, it is wording that was once in the app and
was rewritten.

## Spelling

US English: center, color, gray, behavior. This is for what the user
reads, which includes the README and the [user guide](../user-guide.md).
Those follow the naming rules below too. Code comments and the internal
docs may keep whatever spelling they were written in.

## Names

**"Plate" is the app and the file format, nothing else.** Ascii Plates,
and a `.plate` file. It never means the surface being drawn on or the
document that is open.

| Thing | Call it | Not |
| --- | --- | --- |
| The surface you draw on | canvas | plate, sheet |
| What you open, save and close | document (or the file, when it is about the disk) | plate |
| The curves drawn with the Spline tool | splines | guides |
| The dashed halves, thirds, quarters or fifths (the Guides toggle; Composition Guides in the View menu) | guides | |
| The lines and spans set on the rulers | ruler marks (marks, in the rulers' own menu) | guides |
| The image traced over | reference image | picture |
| The rectangle the Crop tool drags | crop area | frame |
| The border, the margin and the title and caption, as one feature | frame | border |
| The ruled line around the art | border | frame, rule |
| The space between the canvas edge and the border | margin | outside the border |
| The craft | unicode art | ASCII art, Unicode art |

Unicode rather than ASCII, since the app draws emoji and CJK as well as
ASCII, and lowercase, since it names a craft rather than the standard.
The standard keeps its capital (_Unicode characters_). The program's own
name keeps _Ascii_, and where each form of it goes is in
[brand.md](brand.md).

Use the name the control itself shows. If a button says _Reference
image_, its tooltip and its status messages say reference image too. A
word should mean one thing: when two controls want the same name, one of
them gets a different word (the box's styles are _Shape outline_ and
_Shape fill_, because the Fill tool is already _Fill_).

Name things the way the user sees them, not how the code is built. Not
_Writes_ (the options-bar caption for which parts of a cell a tool
changes; it is _Affects_), not _fixed-pitch families_ (monospaced fonts),
not _render_ (export), not _this build_ (this version).

## Casing

| Where | Case | Examples |
| --- | --- | --- |
| Menu items, menu names, including right-click menus | Title Case | Use Frame, Fit to Window, Revert to Saved, Clear All Marks |
| Window and dialog titles | Title Case | Delete Theme, Canvas Size |
| Buttons in a dialog or window, native or the app's own, and file types | Title Case | Don't Save, Apply Theme, Save As…, Text and ANSI Files |
| Everything else | Sentence case | Zoom in, Merge down, Font size, Use frame |

"Everything else" is panel buttons and labels, options-bar captions and
buttons, tooltips, status messages and screen-reader names. The same
command can appear in both: _Use Frame_ in the Document menu, _Use
frame_ on the Frame panel's checkbox.

## Tooltips

A tooltip says what the control does.

- **Start with a verb.** _Show the reference image_, _Delete all
  splines_. A tooltip on an option describes what choosing it does:
  _Paste only non-blank cells_, not _Skip blank cells, so what is
  underneath shows through_.
- **A readout names itself.** A control that shows a value, such as the
  status bar's canvas size, zoom and display mode or the Colors panel's chips,
  gives its name, then what a click does or its shortcut in parentheses:
  _Canvas size (click to resize)_, _Zoom to fit (Cmd+9)_, _Foreground
  (click to pick any color)_.
- **Say what it does, not why.** Leave out an explanation the control
  already makes plain: _Paste every cell_, not _Paste every cell, blanks
  included, over what is there_; _Reset the reference image_, not _Fit
  the reference image to the canvas and put its opacity back to the
  default_.
- **Describe the result, not the mechanism.** _Turn the mask into a
  selection_, not _Select the cells the mask lets through_.
- **One idea per sentence.** Split with a period, never a semicolon.
  No colon followed by an explanation (not _Fixed: always at the bottom,
  never painted on_). No fragments that leave out the verb (not _shift
  for a square_).
- **End punctuation.** A single phrase has no final period: _Reset to the
  default font_. Two sentences both end in one: _Drag to draw a box. Hold
  Shift for a square._
- **Keep it short.** If the control's own label already says it, the
  tooltip can be the label made specific: _Reference image opacity_.
- **Use the standard verb** over a turn of phrase: _Reset this tab to the
  default settings_, not _Put everything on this tab back the way the app
  came_.

### Tool hints

The `hint` on each entry of `TOOLS` in `src/state/types.ts` is shown in
the status bar as a message when the tool is picked. The tool's tooltip
is only its name and number shortcut, as _Brush (Ctrl+2)_. The crop's stays up while a crop area waits for
Enter.
It names the main gesture first, then a modifier or second gesture as its
own sentence:

> Drag to select an area. Drag inside the selection to move it.

Steps in order, or two ways to act on the same thing, may share a
sentence with _, then_ or _, or_: _Drag the edges of the crop area, then
press Enter to crop_; _Drag a point to move it, or Alt-click to remove
it_.

A tool's hint must stay true: when a gesture is added or removed, change
the hint in the same commit. The comment above `TOOLS` lists the gestures
no hint mentions.

## Commas and parentheses

Copy is technical, not spoken. A comma that adds a pause, as in speech, is
the sign to rewrite. This holds for tooltips, hints, labels, status
messages and screen-reader names. Dialog text, which is read as a
paragraph, may keep a clause where splitting it reads worse.

- **No explaining clause after a comma.** Not _, so_, _, because_,
  _, which_, _, leaving_ or _, rather than_. Split it into two sentences
  or cut it: _Cannot swap. The foreground cannot be transparent._, not
  _Cannot swap, because the foreground cannot be transparent_. Steps and
  alternatives are the exception (_, then_, _, or_), as in the tool hints
  above.
- **No asides between commas.** Not _Paste every cell, blanks included,
  over what is there_.
- **Units, ranges and qualifiers go in parentheses** after the name,
  never after a comma: _Crop width (columns)_, _Reference opacity (%)_,
  _ANSI 256 color index (16-255)_, _Box Drawings Light Vertical (not in
  Iosevka)_. Use the symbol where there is one (_%_). A range takes a
  hyphen: _16-255_. A key hint that is not a shortcut goes in them too:
  _3 × 3 cells ([ and ] to resize)_.
- **Dimensions take ×**, with spaces: _3 × 3 cells_, _80 × 24_. Never
  _3 by 3_.

## Keys and gestures

Write keys as they are printed on the keyboard: Shift, Alt, Ctrl, Cmd,
Esc, Enter, Space, Delete. Gestures are hyphenated with the key
capitalized: Shift-drag, Alt-click, right-drag, Space-drag.

A shortcut goes at the end of a tooltip, in parentheses: _Select the whole
canvas (Cmd+A)_. Never write `Ctrl` or `Cmd` into a string by hand: use
`ACCEL` from `src/ui/dom.ts`, which says Cmd on a Mac and Ctrl elsewhere.

```ts
hint: `Zoom in a step (${ACCEL}+=)`,
```

## Status bar messages

A message lasts until the next click or key press, and nothing stands
in the footer under it. Instructions for something still under way are
said once, as it starts, the way a paste says how to place it
(`PASTE_HINT`) and a tool says how it is used.

- **A finished action gets a word or two,** in the past tense where that
  reads naturally: _Copied_, _Saved theme Seaside_, _Exported harbor.png_.
- **A problem says what failed, then what to do.** _Swatches are full.
  Delete one to add this color._ _Could not open harbor.plate. It was
  saved by a newer version of Ascii Plates._
- **No contractions:** _Could not_, _is not_, _cannot_.
- **No internals.** Report what the person can act on, not which step of
  the code failed. A bad file is _damaged or is not an Ascii Plates
  document_, not _File is not valid JSON_.
- **End punctuation** follows the tooltip rule: one sentence has no final
  period; two or more each end in one.

## Dialogs and menus

- A menu item or button that opens a dialog before acting ends in an
  ellipsis: _Open…_, _Canvas Size…_, _Load…_. One that acts at once does
  not.
- A confirmation names the thing in curly quotes and says what will
  happen: _Delete the theme “Seaside”? This document will be reverted to
  the default theme._
- Text beside a button that carries on from its label starts lowercase
  and has no final period, so the two read as one line: _Choose File…_
  _or paste a Windows Terminal color scheme below_.
- The desktop app's native alerts keep the platform's own wording, such as
  macOS's unsaved-changes alert (_Do you want to save the changes you
  made to…_, _Don't Save_). People read those at a glance.

## Marking a state

Four states are written after a name, each with one word or two and
never a synonym:

| State | Word | Means |
| --- | --- | --- |
| Edited | edited | A theme or one color differs from its saved or shipped version. Save or Reset settles it. Not _modified_, not _changed_. A rebound built-in hotkey set is not marked: its edits are kept as they are, and the Hotkey Editor's Reset is enabled while they differ |
| Not saved | not saved | The document names a theme this machine does not have |
| Not installed | not installed | The document names a font this machine does not have, in the Font Browser's list. Not _missing_ |
| In use | in use | The theme the document uses, in a list of others. A menu shows it as its value and needs no word. Not _active_ |

The word follows the name, lowercase, after a space, a middle dot and a
space: _Ink · edited_. Two follow in the order above: _Ink · edited · in
use_, _Harbor · not saved · in use_, _IBM 3270 · not installed · in use_. Where the app draws the list itself,
the words are quieter than the name (`--text-secondary`). A native menu
cannot do that, and shows them as they are. Build them with `marked` in
`src/core/marks.ts` rather than by hand.

The asterisk means one thing: a document with unsaved changes, in the
window title (_harbor.plate*_). That is the platform's own mark, and
macOS draws its dot in the close button beside it. Nothing else gets an
asterisk.

A tooltip does not repeat a word the control already shows: a menu whose
value reads _Ink · edited_ has no tooltip saying so. Where there is no
visible name, as on a color in the Theme Editor, the tooltip carries the
word in the same form: _Blue · edited_.

A screen-reader name uses commas instead, since a middle dot is read as
"dot" or skipped: _Ink, edited, in use_ (`spoken`).

## Built-in and saved

A list that holds the app's entries and your own (themes, hotkey sets,
and any list like them added later) shows the app's first, under
_Built-in_, then yours under _Saved_, in the order they were made. The
built-in ones never change, so they keep their places for good. A
built-in theme that has been edited stays where it is, marked _· edited_;
a built-in hotkey set stays where it is, unmarked.

- A native menu has no headings, so a rule parts the two groups, drawn
  only when there is something saved.
- In a drop-down or a menu, Saved appears only once there is something
  in it. The Theme Editor always shows it, with _No saved themes yet_
  while it is empty, since that is where an import lands.
- A theme the document names but this machine does not have sits alone
  at the very top of a drop-down or menu, set apart from the themes
  there are to pick. In the Theme Editor it is last among the saved,
  since saving it is what the window offers.

## Screen-reader names

An `aria-label` is a name, not a description: _Canvas_, _Preview_,
_Refresh installed fonts_. Where a control's visible label only makes
sense next to its caption, fold the caption into the name: the paste-mode
button showing _Under_ is named _Paste under_.

## The options bar

A setting gets a caption when its values do not say what they choose: a
number, a drawing, or words that need a noun. _Size_ names a number,
_Nib_ three drawings, _Affects_ a list of a cell's parts, _Reach_
_Touching_ and _Layer_. Words that do say it stand alone: under Box and
Ellipse, _Fill_ and _Outline_ have no caption, since the tool is a shape
already. A group without a caption still has its name for a screen
reader, as an `aria-label` on the fieldset, and its tooltips say the
setting in full. A dropdown always has one, _Mode_ on the painting tools,
since closed it shows only its value.

Captions are a noun or a short verb: _Mode_, _Affects_, _Picks_, _Nib_,
_Paste_, _Reach_, _Size_, _Opacity_. The colon after
each is drawn by the stylesheet, not written in the string. A checkbox is
its own caption: _Show_. Commands carry no
caption, so a command whose verb alone would be unclear names its object:
_Select all_. Where the tool makes the object plain, the bare verb wins
the width: the spline bar's _Cancel_, _Finish_ and _Clear all_.
Its _Finish_ was _End spline_ for a while, when it shared a group with
_Delete_ and alone said neither what ended nor that it was the spline;
beside _Cancel_, both enabled only while drawing, the pair says it.
Its _Delete_ became _Delete spline_, since the delete key deletes a
selected point and the bare verb read as doing that too.
Commands that only set up what the tool works on
come first: the selection, the crop area. A command that changes the art
stands behind a rule after them, as _Delete_ does on the Select and Lasso
bars and _Apply_ on the Crop bar. A command that wipes out everything the
tool has made stands in a section of its own at the very end of the bar,
as _Clear all_ does. _Reset_ means the same on every bar it is on, Crop, Reference and
Pan: put this tool's thing back the way it started. On the Reference
bar it stands after _Scale_, with the settings it puts back, rather
than with _Open…_ and _Clear_. _Clear_ takes the thing away: _Clear all_ on the
spline bar, _Clear_ and _Clear Reference Image_ for the reference image. A unit after a
field is short and lowercase: _%_, _cols_, _rows_.

## Checking a new string

Before adding a label, tooltip or message:

1. Does it use the names in the table above, and the name its own
   control shows?
2. Is it the right case for where it appears?
3. Does a tooltip start with a verb (or, on a readout, its name), and
   does each sentence hold one idea, with no semicolons or
   colon-then-explanation?
4. Is there a comma that only adds a pause: an explaining clause, an
   aside, or a unit or range that belongs in parentheses?
5. Are keys written as printed, and do shortcuts use `ACCEL`?
6. Does a problem say what to do next, without contractions?
7. Does it fit? Options-bar labels have to fit in the narrowest window
   (780px; the longest, Box and Ellipse, takes 629 of it), and panel labels in the label column. Long text there is cut
   off with an ellipsis rather than wrapped.
