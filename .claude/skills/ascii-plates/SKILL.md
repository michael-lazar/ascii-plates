---
name: ascii-plates
description: Read and change the document open in the Ascii Plates app (a unicode art editor) from the terminal - draw, dither, fill, recolor, manage layers, palettes, themes, hotkeys and settings. Use when the user asks for something to be done to "this picture", "the canvas", "my plate", a layer, the selection, a spline, the palette or a .plate file.
---

# Ascii Plates

You drive the running Ascii Plates app through the `plates` command. Each
call is one request to the window that was last in front. Reads are fixed
commands. Changes are short scripts that run inside the window against the
editor's own store, and each run is one step in the person's Undo.

## Running `plates`

The command is `bin/plates.js` at the root of the repository this skill
lives in, three folders up from this file. Use `plates` if it is on the
PATH, otherwise `node <repo>/bin/plates.js`. Recipe paths below are
relative to this skill's folder.

- "has not been built": run `npm run build:cli` in the repository.
- "not running, or its bridge is off": ask the person to open the app
  and turn on Settings ▸ General ▸ Allow control from other programs. Do not
  try to start the app yourself.
- `plates --help` lists every command and flag.

Every reply names its document on stderr, like
`# /Users/me/art/harbor.plate · revision 12 · unsaved changes`. Check it is
the document you meant. When `plates windows` shows more than one, say
which one you are about to change and pass `--window ID` from then on.

## The loop

1. **Look.** `plates state` for everything but the cells, then
   `plates view` for the canvas as text.
2. **Plan against coordinates you read**, never ones you counted by eye.
3. **Try it.** `plates run script.js --dry-run` runs against a copy and
   prints what would change, with the changed area as text.
4. **Do it.** `plates run script.js --label "Dither bottom half"`. The
   label is what the person sees in Edit ▸ Undo, so write it as the thing
   they asked for.
5. **Check.** The reply says how many cells changed and where. Read that
   area back with `plates view --rect`, and render
   `plates png out.png --editor` when how it looks matters. Then tell the
   person what you did and on which layer.

Before a request that will take several runs, `plates checkpoint NAME`. If
it goes wrong, or they say "undo all that", `plates undo --to NAME`. When
it went right, `plates group --since NAME --label "Decorate the tree"`
folds those runs into one step, so the person undoes it as one thing. It
refuses if the person made a step of their own in between.

To start the picture over, `plates clear` (Document ▸ Clear Canvas): every
layer gives way to one empty one, and the guides, title and caption go.
The size, font, palette, frame, swatches and reference image stay. It is
one step on Undo, and `--dry-run` says what it would take away. Use it
only when the person asks to start over, not to make room for a request.

## What a document is

- The **canvas** is a grid of cells, `x` across from 0 and `y` down from 0.
- A **cell** is `{ char, fg, bg, attrs }`. `char` is one grapheme, or `""`
  for nothing there.
- A **wide character** (emoji, CJK) takes two cells. Put it at the left
  one and the right one is taken for you. `plates glyphs "漢⣿"` gives each
  character's width, whether the document's font can draw it, and where
  its ink sits: `ink.box` as fractions of its cell (`0,0` top left, `1,1`
  bottom right), so `ﾟ` reads small and high on the left and a full-width
  `ヨ` leaves a fifth clear at each side. `--bitmap` adds the cell drawn
  as rows of `#` and `.`. Ask before you fill an area with characters
  outside ASCII.
- **Choosing shapes.** Pick characters from what they look like, not from
  memory: `plates chars --block "Block Elements" /tmp/sheet.png` lists a
  Unicode block and draws it in the document's font, each character in
  its outlined cell under its code point, and you look at the picture.
  `--category kana` takes a picker category, a query narrows either
  (`--block "Halfwidth and Fullwidth Forms" katakana`), and a name made
  of a block's words and the characters' works too
  (`--block "Halfwidth Katakana"`). A sheet holds 256; page with `--skip`.
- **Colors** are numbers: `0`-`15` a palette slot, `-1` the document's
  default color, `-2` transparent (what is under shows through), `16`-`255`
  the fixed xterm colors, and `color("#rrggbb")` for any other. Slots 0-7
  are black, red, green, yellow, blue, magenta, cyan, white, and 8-15
  their bright versions. Prefer slots: they follow the theme.
- **attrs** is a bit set: bold 1, italic 2, underline 4, strikethrough 8,
  blink 16, reverse 32.
- **Layers** stack bottom to top. `state.layers` lists them bottom first.
  Each has its own grid, and may be hidden, locked or masked. The frame
  (border, title, caption) is not on any layer. Art drawn over it covers
  it, unless `plate.frame.masked` is on. `view` shows everything
  flattened, frame included, and `view --layer NAME` shows one layer alone.
- **Splines** are straight-sided paths in fractional cell coordinates,
  used as guides. They are never exported.

`view` rules the edges and numbers the rows and columns. Read positions
off those numbers. `--colors` adds the foreground and background as two
more grids, one character per cell. `plates cells --rect X,Y,W,H` gives
exact values when you need them.

## Scripts

A script is the body of a function, in plain JavaScript. These names are
in reach, and they are always current: `plate` after you add a layer is
the plate with that layer.

| Name | What it is |
| --- | --- |
| `plate`, `state` | The document, and the whole editor state |
| `store` | The editor's store: every action the menus and tools have |
| `core` | The document model's functions, flat: `core.getCell`, `core.findCells`, `core.splinePolyline`, `core.isClosed`, `core.linePoints`, `core.cellWidth` |
| `brush` | The brush as a cell, to spread: `{ ...brush, char: "░" }` |
| `composite` | Every layer flattened into one grid |
| `edit((tx, ctx, put) => { ... }, { layer, clip })` | Write cells. `put(x, y, cell)` returns false where the write was refused. `clip: "frame"` also keeps writes inside the frame's rule |
| `inside` | The rectangle art goes in: inside the frame's rule, or the whole canvas with no frame |
| `layer("Name")` | The id of the layer with that name, made **on top** if there is none (`{ top: false }`: just above the active one). The active layer does not change |
| `cell(x, y, layer?)` | One cell, of a layer or of the composite |
| `shown(x, y, { below })` | What a cell looks like, transparency settled: `{ char, fg, bg, top, bottom, tone }`. `top`/`bottom` are its half colors, `tone` what it reads as (a ▒ is half ink, half paper). `below: "Layer"` reads what shows under that layer |
| `shape("box" \| "ellipse", { x, y, width, height }, { style, layer })` | Draw a box or ellipse that fits exactly that rectangle, with the brush and nib, as the tool would |
| `color("#rrggbb")`, `rgb(r, g, b)` | A direct color |
| `hex(color)` | Any color as `"#rrggbb"`, slots and the default looked up |
| `mix(a, b, t)`, `gradient([a, b, c], t)` | A direct color part way between colors (numbers or hex), `t` from 0 to 1 |
| `await reference()` | The reference image to read colors from: `.rect` where it sits, `.at(x, y)` and `.average(x, y, w, h)` in cell coordinates, null off the picture. Needs the app |
| `select(cells)`, `mask(layer, cells)` | Select, or mask a layer to, a rectangle, a list of `{x, y}`, or `null` for none |
| `stroke(points, { tool })` | Drag the pointer through cells with a tool, as a hand would |
| `log(...)`, `args` | Print back to the terminal; the JSON given with `--args` |

The Ellipse tool drags from the centre, and the curve passes *through*
the pointer, so a `stroke` with it is hard to aim: use `shape` for a box
or an ellipse of a known size. A run leaves the Recent characters as
they were, whatever it types.

`return` a value to have it printed. A script that throws changes nothing.

```js
// plates run rule.js --label "Rule under the title"
const y = 4;
edit((tx, ctx, put) => {
  for (let x = 4; x < 30; x++) put(x, y, { ...brush, char: "─", fg: 8 });
}, { layer: layer("Rules") });
```

For what the store can do, read the method list in `src/state/store.ts`
and the state's shape in `src/state/types.ts`, in the repository. They are
the source and never out of date. A few that come up: `addLayer`,
`removeLayer`, `moveLayer`, `mergeLayerDown`, `renameLayer`,
`setLayerVisible`, `setLayerLocked`, `selectLayer`, `setPaletteColor`,
`setTheme`, `saveThemeAs`, `resize`, `crop`, `convertDefaultColors`, `removeColors`,
`removeAttributes`, `clearCanvas`, `setTool`, `setBrushChar`,
`setBrushColor`, `bindHotkey`, `setFont`, `setFrameEnabled`, `setTextBlock`.

Recipes to copy from or run as they are, each documented at its top:

- `recipes/dither.ts` shades an area with ░ ▒ ▓
- `recipes/braille-fill.ts` fills a closed spline with braille
- `recipes/palette.ts` replaces the sixteen palette colors
- `recipes/recolor.ts` recolors every matching cell in place
- `recipes/stroke.ts` draws with a tool as the pointer would
- `recipes/gradient.ts` lays a color gradient across an area, as ░▒▓█ or as solid color
- `recipes/trace-reference.ts` paints the reference image in true color, two pixels a cell with ▀

**Half blocks and shades over other art.** A cell has one glyph, and a
transparent background shows the *color* under it, not the glyph. So a
`▀` with a transparent half laid over ░▒▓ shows a solid patch there.
Give the clear half `shown(x, y, { below: "ThisLayer" }).tone` instead.
The same holds for text: a letter with a transparent background over a
dither punches a hole in it.

## Rules

**Layers.** Put new work on a new layer named for what it is
(`layer("Dither")`, `layer("Sky")`), and split a larger piece into several.
Work on the active layer only when the request is about what is already
there (recolor, erase, move) or the person says "on this layer". Either
way, say which layer you used. Manage layers freely: rename, reorder,
merge, hide.

**What "this" means.** "This", "here" and "the selection" are
`state.selection` if there is one, then the cursor at `state.cursor`, then
the active layer. If none of those settles it, ask.

**Edits stay inside the selection.** `edit` honors the selection, locked
layers and layer masks, as a brush does. When there is a selection the
reply says so. If a run changed fewer cells than you expected, that is
the first thing to check. `{ clip: false }` writes anywhere.

**Stale reads.** If the person may have drawn since you looked, pass
`--if-revision N` with the revision from your last read. Exit code 3
means it changed: look again, do not retry blind. `plates changed --since N`
shows what moved.

**Three kinds of change.**

- *Document edits* (cells, layers, masks, the palette, splines, frame,
  font, canvas size) are undoable. Just do them.
- *Preferences* (saved themes, hotkey sets, settings, panels) are not on
  Undo. You may change them, and the bridge keeps a copy first. Tell the
  person what you changed, and that `plates prefs restore` puts it back.
- *The reference image* is not on Undo either: setting, moving or
  removing it cannot be taken back, and nothing refuses it. Ask before
  you replace or remove one.
- *What cannot be brought back* is refused with exit code 4: replacing
  the document (`store.openPlate`, `store.newDocument`), closing a window
  with unsaved changes, writing over a file that exists (a `png`,
  `screenshot` or `export` into a temporary folder may overwrite). Stop and ask
  the person. Only after they agree, run it again with
  `--allow-destructive`. Never add that flag on your own.

**Do not save unless asked.** The person saves their own work.
`plates save` is for when they tell you to.

**With the app closed.** `plates --file art.plate <command>` works on the
file itself when the app does not have it open: `state`, `view`, `cells`,
`find`, `run` and `export`. A run rewrites the file and keeps the file as
it was beside it as `art.plate.bak`, since there is no Undo there. Saved
themes and hotkey sets are not available that way.

## When something is off

- Exit code 2: the person is in the middle of a drag. The command has
  already waited a few seconds. Wait and try again.
- A script that needs something the store does not offer can still reach
  it through the menus and keys: `plates commands`, `plates command NAME`,
  `plates key Cmd+Shift+Z`. A command that opens a dialog waits for the
  person to answer it.
- `plates screenshot out.png` is the window exactly as the person sees it.
- `plates show X,Y,W,H` outlines an area in their window, to point at it.
