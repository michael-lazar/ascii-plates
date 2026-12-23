# Stamp tool

**Status: built.** Agreed in the proposal at
https://claude.ai/artifact/UPtLtpFdKdnU1ZnoDQssrj; what was done is in
`done.md`.

## 1. What it is for

Picking up a glyph or a block off the canvas and laying it down elsewhere,
often from an ad-hoc palette of emoji and glyphs drawn at one side of the
canvas. The Select tool can do this, but it takes a selection drag plus
copy and paste. The brush with Alt-click copies one cell, but it cannot
cut, and it cannot hold a block.

The old Stamp tool was removed (see `done.md`, "The Stamp tool is gone")
because it could only lay down the clipboard and had no way to pick up a
source of its own. This one is built around picking up.

## 2. Why a tool and not a brush mode

- The brush is a cell: a character, two colors and attributes, laid by a
  nib and filtered by Affects. A block of cells has its own shape, lands by
  the paste mode and must keep wide glyphs whole. It is the clipboard's kind
  of thing, not the brush's.
- The brush is never empty, but the stamp has an empty state (Petmate's
  flow: a 1×1 box, grab, paint, Esc to empty).
- Mode (Paint, Replace) is shared by Brush, Line, Box and Ellipse. A Stamp
  mode would not mean anything on those tools.
- Splitting the brush in two comes out the same as this tool. Nothing the
  brush does now belongs with the stamp.

Precedent, each checked against its docs or source (links in the proposal):
Deluxe Paint's Brush Selection tool, GrafX2's Grab brush, Aseprite's New
Brush and Petmate's Brush all pick up a block as a custom brush. Tiled's
Stamp Brush is the tile-map form of it. Deluxe Paint, GrafX2 and Aseprite
cut with a right-button grab, and Tiled cuts with Shift. Petmate has no cut;
issues #52 and #167 ask for one, #52 as a separate tool. Moebius and
PabloDraw move a block by floating it and erasing the source.

## 3. Behavior

- **Empty.** A dashed box round the cell under the pointer, round the
  whole glyph over either half of a wide one, as the Dropper's outline is.
- **Click** takes one cell. On either half of a wide glyph it takes the
  whole glyph.
- **Drag** takes exactly the box dragged, by Copy's rule (`copySelection`):
  a wide glyph comes only when both halves are inside, and one an edge
  cuts through is left where it is, neither copied nor cut. The box is not
  widened to whole glyphs.
- **Copy or Move.** A switch on the bar, captioned _Pick up_, with
  segments _Copy_ and _Move_. Holding Alt shows the other segment pressed
  for as long as it is held, and a grab made then does that. So Alt-drag
  moves when the switch is on Copy. It was _Cut_ until the behavior
  showed it was a move: Esc puts the cells back, setting them down
  empties the stamp, nothing reaches the clipboard, and the undo step
  was already _Move cells_. Moebius and PabloDraw name their block
  actions Move and Copy.
- **A move** lifts the cells into `floating`, as dragging a selection does.
  The block follows the pointer, a click sets it down as one undo step, and
  Esc puts it back.
- **Loaded.** The block is ghosted under the pointer, held by the cell that
  was pressed. Click stamps. An Alt-drag takes a new block in the other mode
  without Esc first.
- **Landing** goes by the paste mode (Transparent, Over, Under, keys
  T, O, U), shown on the Stamp's bar as it is on Select's.
- **Esc**, and the bar's button, put moved cells back, or else clear the stamp; Esc
  otherwise deselects. **Delete** throws moved cells away, leaving the hole.
- **The button** is named for the switch, not for what is in hand, so it
  changes only when the switch is clicked: _Clear_ on Copy, _Cancel_ on
  Move (grayed until cells are held). A stamp loaded on Copy and still
  there after a switch to Move keeps it _Clear_. Alt's flip does not
  rename it. Naming it for what is in hand, Cancel only while cells were
  held, was tried and reverted.
- **Right-drag** erases, as with every tool that draws.
- **Function keys and the Characters panel**, with the Stamp in hand, load
  a one-cell stamp of the character in the brush's colors and attributes,
  and the tool stays the Stamp. On Copy it repeats. On Move it is laid
  once and the stamp empties (`stampFromChar`), since a character has no
  place on the canvas to be moved from. The switch is left where it is.
- **Source.** The active layer, as Copy takes.
- The stamp starts empty in each session, as the clipboard does.

### Copy

| Where | Text |
| --- | --- |
| Tool | Stamp |
| Hint | Click or drag to pick up cells |
| Message once picked up | Click to stamp, or press Esc to clear the stamp |
| Message while moved cells are held | Click to place the cells. Press Esc to cancel or Delete to remove them. |
| Switch | _Pick up:_ Copy, Move. Tooltips _Copy the cells_ and _Move the cells_ |
| Command | Clear, tooltip _Clear the stamp (Esc)_; on Move, Cancel, tooltip _Put the cells back (Esc)_ |
| Undo labels | Stamp, Move cells |

The hint does not name Alt-drag, so it goes in the list above `TOOLS`
of gestures no hint mentions.

### Icon

The original, teal, upright and seated (from before commit `f77aa7e`):

```
......KKKK......
......KDDK......
......KDDK......
......KDDK......
....KKKKKKKK....
....KDDDDDDK....
...KccccccccK...
...KCCCCCCCCK...
..KCCCCCCCCCCK..
..KCCCCCCCCCCK..
.KKKKKKKKKKKKKK.
.KLLLLLLLLLLLLK.
.KKKKKKKKKKKKKK.
................
KKKKKKKKKKKKKKKK
................
```

Teal is also the paste modes' hue now (`style/icons.md`). The stamp is
the tool that lands blocks by those modes, so the two share it on purpose.

## 4. Settled after the proposal

- **After moved cells are set down** the stamp is empty, so a click and a
  click is a move.
- **A drag** lays the block once per block, on a lattice from where the
  drag began.
- **Held** by its middle, as the brush's nib is; even sizes lean down and
  right. This applies to a loaded block and to moved cells alike.
- **The column**: Text, Brush / Erase, Fill / Stamp, Line / Box, Ellipse /
  Select, Lasso / Dropper, Pan / Spline, Reference / Crop. The first eight
  write to the canvas and take Ctrl+1 to 8; Spline gave up its number.
- **Moved cells and a change of tool**: put back, not set down. Undo puts
  them back too.

Left out: flipping and rotating a held stamp, and Alt-drag to duplicate a
selection under Select.
