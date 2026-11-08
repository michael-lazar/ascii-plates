# Icons

How the toolbar and panel icons are drawn, and what to hold to when adding
one. Written after redrawing the set, so it reflects decisions that were
actually made rather than intentions.

The short version: an icon is told apart by its **silhouette first and its
colour second**. Interior detail is the last resort, not the first move.

---

## Why they are drawn rather than borrowed

This was weighed as a buy-versus-build and it was not close.

Modern line packs — Lucide, Feather, Phosphor, Tabler, Heroicons — are
hairline, monochrome and uniform in mass. Adopting one would change the
flavour of the sameness, not the sameness. Modern colour packs are the
wrong era and the wrong grammar: rounded, glossy, soft-shadowed, with no
art-tool vocabulary. Windows-era rips are Microsoft's artwork, and an OS
icon set has no lasso, dropper, stamp or crop — the exact ones needed are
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
| Hue                 | Pre-attentive    | Yes           |
| Mass and silhouette | Pre-attentive    | Yes           |
| Orientation         | Pre-attentive    | Yes           |
| Interior detail     | Needs a fixation | Barely        |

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

Tool icons render at **16px**, panel glyphs at **12px**. Pixel art must
render at its authored size or a whole multiple of it; anything else
resamples and goes soft. This is why the tool icons are 16 and not the 19
the old vector set used.

Two states the era had and we should keep:

- **Pressed** shifts the icon one pixel down and right, so the glyph
  appears to sink with the button.
- **Disabled** is the classic emboss: the silhouette in white offset by
  `(+1, +1)`, then the same silhouette in `#808080` on top.

Neither needs new artwork. Both fall out of the pixel data.

## The source format

Each icon is sixteen strings of sixteen characters, one character per
pixel, indexed into the palette above. A short renderer walks each row,
merges runs of the same colour, and emits one `<rect>` per run —
typically 20–40 rects per icon, which is smaller than the path data it
replaces.

```js
/** A rubber stamp. Upright and symmetrical: nothing else in the row is. */
const STAMP = [
  "......KKKK......",
  "......KDDK......",
  "......KDDK......",
  "......KDDK......",
  "....KKKKKKKK....",
  "....KDDDDDDK....",
  "...KccccccccK...",
  "...KCCCCCCCCK...",
  "..KCCCCCCCCCCK..",
  "..KCCCCCCCCCCK..",
  ".KKKKKKKKKKKKKK.",
  ".KLLLLLLLLLLLLK.",
  ".KKKKKKKKKKKKKK.",
  "................",
  "KKKKKKKKKKKKKKKK",
  "................",
];
```

It keeps the icons in the repo as readable, diffable, editable text; it
needs no build step, no binary assets and no sprite sheet; and for a
program whose subject is pictures made of characters, the icons being
pictures made of characters is the right joke to make once and never
mention again.

## Adding an icon

1. **Name the object, not the action.** Draw a thing that exists — a
   bucket, a glove, a pipette — rather than an abstraction of what the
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
     `#c0c0c0`, never in isolation. An icon is only ever seen in company.

5. **Write down what keeps it apart** from its nearest neighbour, in the
   comment above it, in the form _this versus that, resolved on X_. If
   you cannot finish that sentence, the icon is not done.

### The hue budget

| Hue          | Spent on                  |
| ------------ | ------------------------- |
| Wood and red | Brush                     |
| Yellow       | Line (handles only)       |
| Blue         | Box                       |
| Green        | Ellipse                   |
| Violet       | Fill                      |
| Pink         | Erase                     |
| Teal         | Stamp                     |
| Red          | Dropper                   |
| White        | Pan                       |
| None         | Type, Select, Lasso, Crop |

Four icons are deliberately achromatic. They are drawing aids rather than
objects — a rule, a marquee, a freehand marquee, a pair of crop marks —
and their forms are far enough apart to carry themselves. Pan is a white
glove, which is an absence of hue rather than a choice of one.

### The silhouette budget

| Family                | Spent on      |
| --------------------- | ------------- |
| Letterform            | Type          |
| Diagonal implement    | Brush         |
| Thin diagonal rule    | Line          |
| Heavy geometric frame | Box, Ellipse  |
| Vessel with a handle  | Fill          |
| Tilted block          | Erase         |
| Upright, bottom-heavy | Stamp         |
| Dashed outline        | Select, Lasso |
| Upright, top-heavy    | Dropper       |
| Asymmetric brackets   | Crop          |
| Hand                  | Pan           |

## The set

| Tool    | Object                     | Hue        | Kept apart from                                             |
| ------- | -------------------------- | ---------- | ----------------------------------------------------------- |
| Type    | Bold `A` on a baseline     | black      | Everything — it is the only letterform                      |
| Brush   | Wood, ferrule, loaded tip  | wood, red  | Line, on thickness and temperature                          |
| Line    | Rule between two handles   | yellow     | Brush, on thickness; it is the sparsest thing in the row    |
| Box     | Heavy bevelled frame       | blue       | Select, on mass — densest rectangle against the lightest    |
| Ellipse | The same frame, rounded    | green      | Box, on curvature and hue; Lasso, on weight                 |
| Fill    | Bucket, handle, drip       | violet     | Stamp, on hue and on having a handle                        |
| Erase   | Tilted block, crumbs       | pink       | Everything — the only pink, and the only tilted block       |
| Stamp   | Upright stamp on a surface | teal       | Dropper, on where the weight sits                           |
| Select  | Marching ants, rectangular | none       | Box, on mass; Lasso, on curvature                           |
| Lasso   | Marching ants, freehand    | none, wood | Select, on curvature and the rope tail; Ellipse, on weight  |
| Dropper | Pipette, bulb and barrel   | red        | Stamp — top-heavy and pointed against bottom-heavy and flat |
| Crop    | Two offset corner marks    | none       | Select, on weight and asymmetry                             |
| Pan     | A white glove              | white      | Everything — nothing else is a hand                         |

### The pairs that were always going to collide

Nearest-neighbour analysis is most of the real work, and these four are
where it was spent:

- **Box and select** are both rectangles. Resolved on mass and hue: a
  thick blue bevelled frame against the thinnest possible black dashes on
  nothing — opposite ends of the density scale.
- **Ellipse and lasso** are both closed curves. Resolved on weight, hue
  and continuity: a solid green band against a thin dashed loop with a
  tail hanging off it.
- **Stamp and dropper** are both upright and bilaterally symmetrical.
  Resolved on where the weight sits: the stamp is bottom-heavy,
  flat-based and seated on a surface line; the dropper is top-heavy and
  tapers to a point in mid-air.
- **Brush and line** are the two diagonals, both running down-left.
  Resolved on thickness and temperature: a fat warm implement against two
  black pixels of rule between two yellow handles.

**Select and lasso share a treatment on purpose.** Both are black
marching ants, separated by curvature and by the lasso's solid rope tail.
They are the one place in the set where coherence was chosen over
separation, because the shared treatment encodes something true: they
produce the same kind of thing.

## Deliberately not done

- **No anti-aliasing, and no hinting at it.** A soft edge on a 16px grid
  reads as a mistake next to twelve hard ones.
- **No gradients, bevels or drop shadows inside the artwork.** The bevel
  belongs to the button, not to the glyph.
- **No glyphs from a font.** The characters that came closest were all
  meant for something else, and half of them rendered differently from
  one machine to the next. That was true of the old set and is still the
  reason.
- **No animation, hover transition or press transition.** The pressed
  state is a one-pixel offset, which is instant because the era's was.

---

## Appendix: the artwork

The thirteen grids as drawn. This belongs in `src/ui/icons.tsx` once the
set lands; it is parked here so it is not lost in the meantime, and this
whole section should be deleted when it moves.

```js
  type: [
    "................",
    ".....KKKK.......",
    ".....KKKK...bbbb",
    "....KK..KK...bb.",
    "....KK..KK...bb.",
    "...KK....KK..bb.",
    "...KKKKKKKK..bb.",
    "...KKKKKKKK..bb.",
    "..KK......KK.bb.",
    "..KK......KK.bb.",
    ".KK........KKbb.",
    ".KK........KKbb.",
    "............bbbb",
    "................",
    ".GGGGGGGGGGGGGG.",
    "................",
  ],
  brush: [
    "...........KKK..",
    "..........KnNKK.",
    ".........KnNNK..",
    "........KnNNK...",
    ".......KnNNK....",
    "......KnNNK.....",
    ".....KnNNK......",
    "....KLLLK.......",
    "...KLWLLK.......",
    "...KWLLLK.......",
    "..KKLLLK........",
    "..KRRKK.........",
    ".KRRRK..........",
    ".KRRK...........",
    "KRRK............",
    "KKK.............",
  ],
  line: [
    "............KKK.",
    "............KYK.",
    "............KKK.",
    "..........KK....",
    ".........KK.....",
    "........KK......",
    ".......KK.......",
    "......KK........",
    ".....KK.........",
    "....KK..........",
    "...KK...........",
    "..KK............",
    ".KKK............",
    ".KYK............",
    ".KKK............",
    "................",
  ],
  box: [
    "................",
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KbbbbbbbbbbbbK.",
    ".KbbbbbbbbbbbBK.",
    ".KbbKKKKKKKKbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbBKKKKKKKKBBK.",
    ".KBBBBBBBBBBBBK.",
    ".KBBBBBBBBBBBBK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  ellipse: [
    "................",
    ".....KKKKKK.....",
    "...KKeeeeeeKK...",
    "..KeeeeeeeeeeK..",
    ".KeeeeKKKKeeeeK.",
    ".KeeeKK..KKeeeK.",
    "KeeeK......KeeeK",
    "KeeK........KeeK",
    "KeeK........KEEK",
    "KeeK........KEEK",
    "KeeeK......KEEEK",
    ".KeeeKK..KKEEEK.",
    ".KEEEEKKKKEEEEK.",
    "..KEEEEEEEEEEK..",
    "...KKEEEEEEKK...",
    ".....KKKKKK.....",
  ],
  fill: [
    "................",
    "......KKKK......",
    "....KK....KK....",
    "..KK........KK..",
    ".KKKKKKKKKKKKKK.",
    ".KvvvvvvvvvvvvK.",
    ".KvvvvvvvvvvvvK.",
    "..KVVVVVVVVVVK..",
    "..KVVVVVVVVVVK..",
    "..KVVVVVVVVVVK..",
    "..KVVVVVVVVVVK..",
    "...KVVVVVVVVK...",
    "...KKKKKKKKKK...",
    "....KvK.........",
    "...KvvvK........",
    "...KVVVK........",
  ],
  erase: [
    "................",
    "........KKKK....",
    "......KKppppK...",
    "....KKppppppK...",
    "..KKppppppppK...",
    ".KWppppppppPK...",
    ".KWpppppppPPK...",
    ".KWPPPPPPPPPK...",
    "..KPPPPPPPPK....",
    "...KPPPPPPK.....",
    "....KPPPPK......",
    ".....KKKK.......",
    "................",
    "..GG...GG...GG..",
    "KKKKKKKKKKKKKKKK",
    "................",
  ],
  stamp: [
    "......KKKK......",
    "......KDDK......",
    "......KDDK......",
    "......KDDK......",
    "....KKKKKKKK....",
    "....KDDDDDDK....",
    "...KccccccccK...",
    "...KCCCCCCCCK...",
    "..KCCCCCCCCCCK..",
    "..KCCCCCCCCCCK..",
    ".KKKKKKKKKKKKKK.",
    ".KLLLLLLLLLLLLK.",
    ".KKKKKKKKKKKKKK.",
    "................",
    "KKKKKKKKKKKKKKKK",
    "................",
  ],
  select: [
    "................",
    "................",
    ".KKK..KKK..KKKK.",
    ".K............K.",
    ".K............K.",
    "................",
    ".K............K.",
    ".K............K.",
    ".K............K.",
    "................",
    ".K............K.",
    ".K............K.",
    "................",
    ".KKK..KKK..KKKK.",
    "................",
    "................",
  ],
  lasso: [
    "................",
    "....KKK..KKK....",
    "..KK........KK..",
    "..K..........K..",
    ".K............K.",
    "..............K.",
    ".K............K.",
    ".K............K.",
    "..K.........K...",
    "..K.........K...",
    "...KK.....KK....",
    ".....KKKKK......",
    ".....KnnK.......",
    "....KnnK........",
    "....KnK.........",
    "...KnK..........",
  ],
  dropper: [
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
  ],
  crop: [
    "................",
    "...KK...........",
    "...KK...........",
    "KKKKKKKKKKKK....",
    "KKKKKKKKKKKK....",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "....KKKKKKKKKKKK",
    "....KKKKKKKKKKKK",
    "...........KK...",
    "...........KK...",
    "................",
  ],
  pan: [
    ".....KK.........",
    "....KWWK.KK.....",
    "....KWWKKWWK....",
    "..KKKWWKWWWKKK..",
    ".KWWKWWKWWWKWWK.",
    ".KWWKWWKWWWKWWK.",
    ".KWWKWWKWWWKWWK.",
    "KKWWWWWWWWWWWWK.",
    "KWWWWWWWWWWWWWK.",
    "KWWWWWWWWWWWWK..",
    ".KWWWWWWWWWWWK..",
    ".KWWWWWWWWWWK...",
    "..KWWWWWWWWK....",
    "..KWWWWWWWWK....",
    "...KLLLLLLK.....",
    "...KKKKKKKK.....",
  ],
```
