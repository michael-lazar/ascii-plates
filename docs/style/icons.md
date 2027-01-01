# Icons

How the toolbar and panel icons are drawn, and what to hold to when adding
one. Written after redrawing the set, so it reflects decisions that were
actually made rather than intentions.

The short version: an icon is told apart by its **silhouette first and its
colour second**. Interior detail is the last resort, not the first move.

**The tool column is not pixel art any more.** The tools, the attribute
switches and the view switches are Fluent UI System Icons (MIT, the text
shipped in `public/licenses`, not credited on screen), at 20px unscaled, one ink
(`.fluent-icon`: black in light, `#e8e8e8` in dark), picked one by one in
Regular or Filled (https://claude.ai/artifact/2ToEFnJFoyodbEdXeUZJ3z,
kept for revisiting the weights): Filled for Type, Fill, Stamp
(Fluent's classification), Line, Dropper, Crop and B, I, U, S; Regular
for the rest, Select being square_hint, dashed as the Lasso is; table, frame, image and picture*in_picture_enter for the
view switches, the reference switch sharing the Reference tool's image.
Fluent has no blink or reverse, so those are drawn in its manner: a lit
cell beside a dashed unlit one, and an R knocked out of a rounded block.
They were judged in place through a temporary preview against the pixel
set, which won on nothing but its era; the pixel set is kept as data in
`icons.legacy.tsx`. Everything else drawn in the chrome (the cell parts,
the Fill reaches, the nib marks, the drop label, Fit to Window) is still
pixel art, and the rest of this file is about that. \_The set* and _The
attribute switches_ below describe the pixel tool column as it was.

---

## Why they are drawn rather than borrowed

This was weighed as a buy-versus-build and it was not close.

Modern line packs — Lucide, Feather, Phosphor, Tabler, Heroicons — are
hairline, monochrome and uniform in mass. Adopting one would change the
flavour of the sameness, not the sameness. Modern colour packs are the
wrong era and the wrong grammar: rounded, glossy, soft-shadowed, with no
art-tool vocabulary. Windows-era rips are Microsoft's artwork, and an OS
icon set has no lasso, dropper or crop — the exact ones needed are
the exact ones it lacks. Pixel sets from itch.io and OpenGameArt cover
about half the list, and filling the gaps from a second source puts two
palettes and two line weights in one toolbar, which reads worse than
uniform hairlines do.

Thirteen tools and roughly sixteen panel glyphs in one language, including
vocabulary that only exists in paint programs, does not exist off the
shelf. It is also not much work once there is a system, which is what the
rest of this file is.

## What makes an icon legible

Vision sorts small things in a fixed order, and the order matters more
than the drawing:

| Cue                 | Speed            | Survives 16px |
| ------------------- | ---------------- | ------------- |
| Hue                 | Pre-attentive    |
| Mass and silhouette | Pre-attentive    |
| Orientation         | Pre-attentive    |
| Interior detail     | Needs a fixation |

Hue and mass resolve in peripheral vision, before you have looked at
anything. Interior detail needs a fixation, and it is the first casualty
of small sizes, blur, and a glance taken while your attention is on the
canvas — which is every glance a toolbar gets.

The set this replaced used only the last row. That, and not the quality
of the drawing, is why every tool looked like every other tool.

**Colour is a redundant accelerator, never the carrier.** Around one man
in twelve has a colour vision deficiency, and the window may be looked at
in any light. Every icon must be identifiable from its silhouette alone;
the hue is then added so that it does not have to be.

## The rules

1. **16×16, whole pixels.** Every edge lands on an integer. SVG renders
   with `shape-rendering="crispEdges"`, so nothing goes soft at 1× and 2×
   stays exact.

2. **Hard black keyline.** Every form is outlined in `#000`. This is what
   made Paint and Office 95 readable on `#c0c0c0`, and it is not
   negotiable — a mid-grey mass simply disappears into the chrome.

3. **Flat fills, two tones per hue.** A light tone and a shadow tone. No
   gradients, no dithering, no anti-aliasing. Enough for form, not enough
   to attract attention.

4. **Light from the upper left.** Highlight top and left, shadow bottom
   and right, consistently across the whole set. This is most of what
   makes a set read as a set rather than as a collection.

5. **Object colour, not code colour.** The eraser is pink because erasers
   are pink; the brush has a wooden handle because brushes do. Memorable
   and self-explanatory beats an arbitrary legend nobody learns. Do not
   invent a colour key where tools are, say, blue for selection and red
   for destruction — it has to be taught, and it will not be.

6. **Separate art per size.** The 12px panel glyphs get their own 12×12
   grid. Downscaling a 16 grid to 12 breaks pixel alignment; the era drew
   each size by hand and so should we.

### One rule that was retired

`styles.css` opens by saying there is no decorative colour — that the only
colour on screen should be the artwork's own. That rule is withdrawn. It
was never really about colour; it was about the chrome not competing with
the canvas, and a keylined 16×16 icon at the edge of the window does not
compete with anything. Everything else in that comment still stands: no
gradients, no animation, flat grey bevelled chrome.

## The palette

Near the VGA sixteen, but softened — pure `#00ff00` and `#ff00ff` are
period-correct and genuinely unpleasant. Each hue carries a light tone and
a shadow tone so form can be modelled without a gradient.

| Key | Hex       | Role         |     | Key | Hex       | Role           |
| --- | --------- | ------------ | --- | --- | --------- | -------------- |
| `K` | `#000000` | keyline      |     | `Y` | `#f2cc1e` | yellow         |
| `D` | `#4a4a4a` | dark grey    |     | `B` | `#1d3a9e` | blue, shadow   |
| `G` | `#8a8a8a` | mid grey     |     | `b` | `#5b8ce8` | blue, light    |
| `L` | `#d8d8d8` | light grey   |     | `C` | `#0e7f93` | teal, shadow   |
| `W` | `#ffffff` | highlight    |     | `c` | `#58cfe0` | teal, light    |
| `R` | `#b82828` | red, shadow  |     | `E` | `#1a7a33` | green, shadow  |
| `r` | `#e4584e` | red, light   |     | `e` | `#5ec264` | green, light   |
| `P` | `#cc5f7e` | pink, worn   |     | `V` | `#5b2d91` | violet, shadow |
| `p` | `#f4a9bd` | pink, fresh  |     | `v` | `#9a6fd4` | violet, light  |
| `N` | `#9c6b32` | wood, shadow |     | `.` | —         | transparent    |
| `n` | `#dfb878` | wood, light  |     |     |           |                |

Adding a hue is allowed but costs something: it is one fewer hue available
to separate a future pair. Reach for an existing one first.

## Sizes and states

Pixel icons render at **16px**, panel glyphs at **12px**; the Fluent tool
column at 20px. Pixel art must render at its authored size or a whole
multiple of it; anything else resamples and goes soft. This is why the
pixel tool icons were 16 and not the 19 the old vector set used.

Two states the era had and we should keep:

- **Pressed** shifts the icon one pixel down and right, so the glyph
  appears to sink with the button.
- **Disabled** is the classic emboss: the icon's dark pixels (`K`, `D`,
  `G`) in white offset by `(+1, +1)`, then the same pixels in
  `--text-disabled` on top; light pixels drop out. The dark pixels rather
  than the whole silhouette, since a framed sheet greyed whole is one grey
  square. The pixel view switches had `VIEW_ICON_GREYED` for this; the
  white offset is the `.tool-button:disabled svg` filter. A greyed Fluent
  icon is faded to 0.35 instead, unembossed.

Neither needs new artwork. Both fall out of the pixel data.

## The source format

Each icon is sixteen strings of sixteen characters, one character per
pixel, indexed into the palette above. A short renderer walks each row,
merges runs of the same colour, and emits one `<rect>` per run —
typically 20–40 rects per icon, which is smaller than the path data it
replaces.

```js
/** A pipette: bulb, collar and barrel, top-heavy and pointed. */
const DROPPER = [
  "................",
  ".....KKKKKK.....",
  "....KGGGGGGK....",
  "...KGWGGGGGGK...",
  "...KGWGGGGGGK...",
  "...KGGGGGGGGK...",
  "....KGGGGGGK....",
  "...KKKKKKKKKK...",
  "...KKLWLLLLKK...",
  "...KKKKKKKKKK...",
  ".....KrrrrK.....",
  ".....KrrrrK.....",
  "......KRRK......",
  "......KRRK......",
  "......KRRK......",
  ".......KK.......",
];
```

It keeps the icons in the repo as readable, diffable, editable text; it
needs no build step, no binary assets and no sprite sheet; and for a
program whose subject is pictures made of characters, the icons being
pictures made of characters is the right joke to make once and never
mention again.

## Adding an icon

1. **Name the object, not the action.** Draw a thing that exists — a
   bucket, a brush, a pipette — rather than an abstraction of what the
   tool does. Things are recognised; abstractions are decoded.

2. **Check the budgets below.** Pick a hue and a silhouette family that
   are not already spoken for. If both are taken, you are about to make a
   confusion pair and should change one of them before drawing anything.

3. **Draw it.** Keyline first, then the two tones, then the highlight.

4. **Run the three tests**, all of which the toolbar will run on you:

   - **Squint.** Blur it to about 1.5px. If it merges with a neighbour,
     the silhouettes are too close — fix the mass, not the detail.
   - **Greyscale.** Desaturate the row. Everything must still be
     identifiable, because for some users it always is greyscale.
   - **Row.** Look at it beside its actual neighbours at 16px on
     the chrome (`--chrome`), never in isolation. An icon is only ever seen in company.

5. **Write down what keeps it apart** from its nearest neighbour, in the
   comment above it, in the form _this versus that, resolved on X_. If
   you cannot finish that sentence, the icon is not done.

### The hue budget

| Hue          | Spent on                           |
| ------------ | ---------------------------------- |
| Wood and red | Brush                              |
| Yellow       | Line (handles only)                |
| Blue         | Box                                |
| Green        | Ellipse                            |
| Violet       | Fill                               |
| Pink         | Erase                              |
| Teal         | Stamp                              |
| Red          | Dropper                            |
| White        | Pan, Crop                          |
| None         | Type, Select, Lasso                |
| Grey shadow  | The six attribute switches         |
| A picture    | Reference: blue sky, yellow, green |

Three icons are deliberately achromatic. They are drawing aids rather than
objects — a letter, a marquee, a freehand marquee — and their forms are
far enough apart to carry themselves. Pan is a white cross and Crop a
white sheet, which is an absence of hue rather than a choice of one; they
are told apart by shape, a radial cross against a square.

Reference borrows three hues at once -- a blue sky, a yellow sun and a
green hill -- because it is a picture, and a picture in one colour is not
one. It is not mistaken for Box or Ellipse, which spend blue and green
on one flat figure each: it is the only icon with a picture in it, and
the only sheet of colour that runs from edge to edge. Its switch at the foot of the column is the same
drawing in greys, so the tool and the thing it moves read as one.

### The silhouette budget

| Family                | Spent on                               |
| --------------------- | -------------------------------------- |
| Letterform            | Type                                   |
| Diagonal implement    | Brush                                  |
| Thin diagonal rule    | Line                                   |
| Solid figure          | Box, Ellipse                           |
| Cylinder, tipped      | Fill                                   |
| Tilted block          | Erase                                  |
| Dashed outline        | Select, Lasso                          |
| Upright, top-heavy    | Dropper                                |
| Upright, bottom-heavy | Stamp                                  |
| Sheet with trim marks | Crop                                   |
| Sheet with a picture  | Reference                              |
| Four-way cross        | Pan                                    |
| Letterform, shadowed  | Bold, Italic, Underline, Strikethrough |
| Cell, shadowed        | Blink, Reverse                         |
| Cell, split in half   | Attr                                   |

## The set

| Tool      | Object                     | Hue                 | Kept apart from                                                                          |
| --------- | -------------------------- | ------------------- | ---------------------------------------------------------------------------------------- |
| Type      | Bold `A` on a baseline     | black               | Everything — it is the only letterform                                                   |
| Brush     | Wood, ferrule, loaded tip  | wood, red           | Line, on thickness and temperature                                                       |
| Line      | Rule between two handles   | yellow              | Brush, on thickness; it is the sparsest thing in the row                                 |
| Box       | A solid rectangle          | blue                | Select, on mass — a block of colour against one-pixel dashes                             |
| Ellipse   | The same, corners rounded  | green               | Box, on its corners and hue; Lasso, on mass                                              |
| Fill      | Paint can, tipped, pouring | violet              | Everything — the only violet, and the only thing pouring                                 |
| Erase     | Tilted block, crumbs       | pink                | Everything — the only pink, and the only tilted block                                    |
| Select    | Marching ants, rectangular | none                | Box, on mass; Lasso, on curvature                                                        |
| Lasso     | Marching ants, freehand    | none, wood          | Select, on curvature and the rope tail; Ellipse, on weight                               |
| Stamp     | Upright stamp on a surface | teal                | Dropper, on where the weight sits: bottom-heavy and seated against top-heavy and pointed |
| Dropper   | Pipette, bulb and barrel   | red                 | Brush, on standing upright rather than lying on a diagonal                               |
| Crop      | A sheet with trim marks    | white               | Select, on mass — a solid sheet against dashes on nothing                                |
| Reference | A picture on a sheet       | blue, yellow, green | Crop, on what is on the sheet — a full picture against an empty one                      |
| Pan       | A four-way move cross      | white               | Everything — nothing else is radially symmetrical                                        |

### The attribute switches

Bold, italic, underline and strikethrough sit in a block of their own
between the tools and the view toggles, and they are letterforms: B, I,
U and S, because that is what every editor has taught these four buttons
to look like, and a picture of "bold" that is not a bold letter has to be
learned.

That spends the letterform silhouette four more times, and Type's A was
supposed to be the only one. They are kept apart from it by three things
at once: they are grouped behind their own grooves, none of them is an A,
and each casts a mid-grey shadow down and to the right that no tool
casts. Among themselves they are resolved on silhouette: weight (B)
against slant (I), and a bar under the letter (U) against a bar through
it (S).

They were picked from eight drawings of each letter. The shadow was the
deciding treatment: it makes the four read as a set, and as a different
kind of control from the tools above them.

Blink and reverse, under the four, are not letters, because no editor has
taught a letter for either. They are drawn as what each does to a cell,
in the same shadow. Blink is a solid cell beside the same cell in dots,
the two frames a blinking plate exports as; it is the only switch of two
masses. Reverse is a block of ink with an R cut out of it, in the
letters' own footprint, so it sits level with B, I, U and S. Between the
two, resolved on mass: two narrow cells against one square block, and
the block with a letter in it.

Blink was picked from eight drawings. The ones turned down were radial --
rays, a sparkle, an asterisk -- which put them against Pan, the only
radially symmetrical icon; a closed eye, which is the layer panel's
"hidden"; a light bulb, the only hued switch, which reads as "idea"; and
a block with its letter knocked out, which is what reverse wanted.
Reverse was first drawn as a narrow cell to match blink's, but beside
the letters it read as small; it is the block again, at the letters'
size, with a two-pixel R.

### The cell parts

The options bar's _Affects_ and _Picks_ toggles draw one cell four ways,
in pixels (`CHANNEL_ICON` in `icons.tsx`): a bare `#` for the character,
a white cell with a blue `#` for the foreground, a blue cell with the `#`
knocked out for the background, and for the attributes a cell split
down the middle, its left half ink and its right half paper, with no `#`
in it. Kept apart on mass, a bare glyph against an outlined box against
a solid box against a half-and-half one, so the four hold up in
greyscale and not only by their blue. They are not mistaken for Box,
which also spends blue: they live on the options bar, never in the tool
column, and Box has no hash in it.

Their colours are tokens, so they follow the appearance
(`CELL_PALETTE`): the keyline round a cell is `--icon-keyline`, black in
light and light grey in dark; the ink drawn straight on the button,
Char's hash and Attr's ink half, is `currentColor`; the paper is
`--field`, white in light and dark in dark; the blue on paper is
`--icon-blue-ink` and the blue filling a cell `--icon-blue`, the first
going light in dark with the paper. Pixel art on the options bar sits
with the nib marks and the stepper's glyphs, which are pixel marks too,
rather than with the Fluent tool column.

They shipped first with fixed black keylines and a black hash, which
vanished on the dark bar. Line drawings in the tool column's Fluent
manner, the word processor's idiom of a `#` over a bar and on a block,
stood in for a while and read worse in light: Bg's black hash on the
mid-blue was one smudge. The pixel cells came back re-inked, picked over
the line ones retuned, a pixel set in one ink and one hue, and a `#`
over a bar in pixels for Fg
(https://claude.ai/artifact/DRKejzR6Tgqkce5pxLALqo, set D, light keyline
and dark field). The line drawings are kept in `icons.alternates.ts`.

The glyph is a hash because the letterform is spent on Type and the attribute
switches, and a hash is as much the stuff of ASCII art as any letter.

Each toggle is named beside its drawing, _Char_, _Fg_, _Bg_ and _Attr_,
as every choice on the options bar is: the drawings alone had to be
learned.

The attributes toggle was picked over two rounds in an artifact
(_Affects Attributes_). Reverse video is the swap of the foreground and
the background, so the split cell reads against the two buttons beside
it: Bg's cell on the left, Fg's on the right, both in black and white.
It casts none of the attribute switches' grey shadow, because on the
options bar its family is the cell parts, and they cast none. It shipped
first with Fg's thin `#` across the split, white on the ink half and ink
on the white, and seen on the bar that was still too busy; the hash went,
and that drawing is kept with the runners-up. The runner-up
was Char's hash slanted like Italic and standing on Underline's rule,
which belongs to the switches rather than the cell parts.

The pixel cells were picked from eight sets, with the word processor's
idiom, then in red and yellow, the close second. The runners-up are
kept; see below.

### The paste modes and the shape styles

Both are words alone: _Transparent_, _Over_ and _Under_, and _Fill_ and
_Outline_. Every choice on the bar is a raised button, so a word alone
looks pressable, and no drawing says what a paste mode does as plainly
as its name.

The paste modes carried a drawing beside the word until the options bar
icons were revisited for light and dark
(https://claude.ai/artifact/DRKejzR6Tgqkce5pxLALqo): first stacked pixel
sheets outlined in black, then two sheets in the cell parts' Fluent
line, the block teal. Neither added much to the word, so they went.
Both sets are kept in `icons.alternates.ts` (`PIXEL_PASTE_MODE_PIXELS`,
`LINE_PASTE_MODE_SHEETS`). The shape styles were a box empty or filled,
first alone, then beside the words, and the drawings went when the shape
tools' bar needed the room.

Splines had a Curve choice too, Straight or Smooth, drawn as a corner
with a node at each end, square or rounded. It went when splines became
straight only; the drawings are kept with the runners-up.

### The Fill reaches

_Touching_ and _Layer_ are words alone, the one segment on the bar
without a drawing. They had one for a while: a box on the sheet with a
cursor clicked inside it, Touching painting the box violet and Layer the
sheet around it too. It was picked over four rounds (_Reach Icons_) and
dropped after a fifth (_Fill Reach Icons, Round Five_). It ran edge to
edge where its neighbours sit on the button with a margin, its violet
was flat where theirs is lit, the two were told apart only by which
area was painted, and its frame, box and arrow carried more black than
anything beside it.

No editor has taught a drawing for this. Photoshop, GIMP and Krita name
the choice in words; Paint.NET alone draws it, a region against a globe.
The redrawn pairs in the fifth round (matching patches on a sheet, a
grid of cells, the globe) were sounder, but each was still a picture to
learn of something the words already say.

### The lookup squiggle

The button at the end of the character picker's search row opens
Character Lookup, and is a mark drawn freehand: the kind of mark the
lookup's pad takes. It is a hairline glyph at 12px, like the eye and the
padlock, in a button 24px wide, and the only freehand line in the sidebar.

It was a reading glass in the tools' pixel art, picked from fourteen
drawings over two rounds. That was large for the row and the only shaded
drawing in the sidebar, and a glass beside a search field says "run the
search", which the button does not do. Twenty line drawings over two more
rounds replaced it (_Lookup Icon Variations_,
https://claude.ai/artifact/9zsnDm6dYrZhdGXBWaxdwJ). The first round was
glasses, and a glass over a filled cell was the pick; the second was
everything but a glass. The runner-up was a viewfinder, four corner marks
round a cell. A crosshair on a cell came out as the Layers panel's plus at
this size, a cell with a question mark is how a missing glyph is drawn,
and the pencil is still the Brush's silhouette.

### The drop label

The label over a file held above the window carries an icon at 32px,
twice a tool's, so it is drawn on a 32 grid of its own rather than a 16
scaled up, as rule 6 asks. Same palette, keyline and light. All three are
one dog-eared page with something on it: grey rules for a document, the
Reference tool's sky, sun and hill for an image, and for a kind the app
does not open, the page of text with a small red stop on its corner.
Kept apart on what fills the page, and the refusal on the only red.
They were picked from studies in an artifact (_Drop Label Icons and
Copy_); the first refusal set, red discs with a cross, a bar or a slash,
was turned down as matching neither the app nor the two pages beside it.

### The pairs that were always going to collide

Nearest-neighbour analysis is most of the real work, and these four are
where it was spent:

- **Box and select** are both rectangles. Resolved on mass and hue: a
  solid blue block against the thinnest possible black dashes on
  nothing.
- **Ellipse and lasso** are both closed loops. Resolved on mass, hue
  and the tail: a solid green disc against a thin dashed loop with a
  rope hanging off it.

Box and Ellipse were a ring of cells for a while, the shape as it lands
on the plate, and before that a keylined frame and ring. The ring of
cells was broken into pieces, as the marching ants are, and the two
pairs were mixed up in use. Outlines and solids were drawn eight ways
each (_Box and Ellipse Icons_): an unbroken outline, however heavy, was
still a hollow square the size of the marquee, and a solid is not. The
keylined solid in one flat tone was picked. The shadow tone along its
bottom and right shipped first and went the same day: one pixel of it
barely showed at 16px, and the figure is plainer without.

- **Brush and line** are the two diagonals, both running down-left.
  Resolved on thickness and temperature: a fat warm implement against two
  black pixels of rule between two yellow handles.

**Select and lasso share a treatment on purpose.** Both are black
marching ants, separated by curvature and by the lasso's solid rope tail.
They are the one place in the set where coherence was chosen over
separation, because the shared treatment encodes something true: they
produce the same kind of thing.

### Where the grid runs out

Fill took ten drawings to get right, and the reason is worth keeping.

It began as a bucket: a vessel, a handle and a falling stream. That is
three objects, and sixteen pixels will seat two of them properly. Worse,
the handle hangs on the same side the paint pours from, so the two fought
for the same ground whichever way the bucket was turned. Tipped to a true
profile the trapezoid stopped reading as a bucket at all and started
reading as a wedge, a goblet or a funnel, in that order.

What fixed it was dropping the handle and changing the object: a
cylindrical can has no handle to place, so the pour gets the pixels the
handle was taking. The icon went from the worst in the set to one that
reads at a glance, and nothing else changed.

So: **if an icon needs three objects to say what it is, it is too
complicated for this grid.** Cut one, or pick a different object that
needs fewer. Every icon in the set is one object, or one object and a
surface.

### The nib marks

The three nib shape buttons on the options bar draw their marks from a
few lines of code rather than authored pixels: a block, a plus and a
disc, in whole pixels and in the button's text colour, so a disabled
button greys its mark with its label. The block is nine pixels and the
other two eleven, since they have less ink for their size and the three
should read as one weight. They show the shape only; the size is the
field beside them.

They replaced a ladder of five buttons, each drawing a whole nib, shape
and size together. That went when size became a number.

### Fit to Window

The preview window's Fit to Window button is the one title bar mark in
whole pixels, as the nib marks are, in the button's text colour: four
corners, eleven pixels square, two pixels thick, with arms of four. The
other title bar marks are hairlines on the twenty grid drawn at twelve
pixels, which come out a pixel and a third wide and, centred in a
nineteen-pixel button, start half a pixel off the grid; an eleven-pixel
mark centres on a whole pixel. A greyed mark is embossed, as a greyed
stepper's is.

It was picked from eight drawings (_Fit to Window Icon_,
https://claude.ai/artifact/2DSrPGMgcLDu6xFKtAVvSd); the lighter
one-pixel corners looked faint beside the close cross. Menu, close,
float, dock and the panel chevrons were redrawn to match and put back:
the float arrow came out too heavy at two pixels, and the cross, drawn a
pixel a row with two pixels on each, did not meet in the middle.

## Deliberately not done

- **No anti-aliasing, and no hinting at it.** A soft edge on a 16px grid
  reads as a mistake next to twelve hard ones.
- **No gradients, bevels or drop shadows inside the artwork.** The bevel
  belongs to the button, not to the glyph. The one exception is the
  shadow on the six attribute switches, which is there to mark them as a
  family apart from the tools; see _The attribute switches_.
- **No glyphs from a font.** The characters that came closest were all
  meant for something else, and half of them rendered differently from
  one machine to the next. That was true of the old set and is still the
  reason.
- **No animation, hover transition or press transition.** The pressed
  state is a one-pixel offset, which is instant because the era's was.

## Pointers

The canvas's pointers are not pixel icons and do not follow this file's
rules. They are a copy of the Mac's crosshair and things drawn from its
parts: ink `#232323`, a one-point white halo, a soft shadow, drawn as
vectors at 1x and 2x in `src/ui/pointers.ts`. They are monochrome
because they sit over the artwork, whose colours they must not be
mistaken for. A new one is built from the same parts, and a badge
beside the crosshair has to read at 7 points: bars and simple strokes
do, and a scissors did not.

## Where the art lives

`src/ui/icons.alternates.ts` holds the options-bar sets that were drawn and
not chosen: the word-processor cell parts, the caret-and-arch curves, and
the corner drawings for the Curve choice, Gentle among them, from before
splines were straight only, the curved Spline tool icon, and the Fill
reaches: the box that shipped and was dropped, with cast shadows, and
as a split sheet, and the shape styles' empty and filled boxes, and the
ring of cells that Box and Ellipse were, and the lookup's reading glass
and its viewfinder, the second as path data for the hairline. Nothing
imports it either; the grids are in the same format, and `pixelIcon`
renders any of them.

The Fluent tool column is in `src/ui/icons.tsx` (`TOOL_ICON`,
`ATTR_ICON`, `VIEW_ICON`), as path data. The pixel grids still in use are
there too.

`src/ui/icons.legacy.tsx` holds the hairline set the pixel set replaced,
exported as `LEGACY_TOOL_ICON` and `LEGACY_SHAPE_STYLE_ICON`, and the
pixel tool column the Fluent icons replaced, as `PIXEL_TOOL_PIXELS`,
`PIXEL_ATTR_PIXELS` and `PIXEL_VIEW_PIXELS`, one grid per button, each
above its comment. Nothing imports it. It is
kept so the old drawings are recoverable without going through the history,
and so the two can be put side by side.

The panel and row glyphs -- the eye, the padlock, the chevrons, plus and
minus -- are still hairline, and still live in `icons.tsx` alongside the
pixel ones. They are binary pairs where what matters is which of the two is
showing, rather than telling one glyph from twelve others, so they were not
suffering from the problem the tools had. Drawing them on their own 12x12
grid is the obvious next step and has not been taken.
