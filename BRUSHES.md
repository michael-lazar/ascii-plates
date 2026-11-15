# Brushes — UI design and proposal

**Status: not built.** This is a plan for how brushes would look and
behave, written so the idea can be picked up later. It deliberately
stops short of the algorithms: each engine below says what it has to
do, not how. Section 12 is the order I would build it in, and section 13
is the questions still open.

The ask:

> Brushes in the manner of Procreate, but limited in scope. Different
> patterns -- braille, half-blocks, ASCII that picks characters for
> smooth edges. Sub-character algorithms: a cell split into sub-cells,
> and characters aware of their weight within a cell. Preset brushes,
> parameters like size and weight that can be tweaked, and saved edits.
> Not a brush built from scratch in the UI.

---

## 1. What this is for

Today the brush lays down **one character, whole cells at a time**. The
nib decides which cells, and the character decides what goes in them.
That works for placing glyphs by hand, which is most of what this app
does. It cannot draw a curve finer than a cell, though. A cell is
roughly 8 by 16 pixels, and a stroke that wants to bend inside one has
no way to do it.

Text art gets around this with characters that are themselves little
pictures of part of a cell: `▀` is the top half, `▗` is the bottom-right
quarter, `⣿` is eight dots. Pick the right character for each cell and a
grid of 50 by 16 can hold a 100 by 64 drawing. Choosing those characters
by hand, one cell at a time, is slow work. A brush can do it for you as
you draw.

So a **brush** here is the stroke you make with the pointer, plus an
**engine** that turns the stroke into characters. The engine is code.
The settings it runs with are data, and the user can change those.

### What it is not

- **Not image-to-ASCII.** Nothing here takes a picture in. The
  algorithms are related (character masks, coverage matching) and the
  engines will borrow from them, but the input is always a hand-drawn
  stroke. That keeps this on the right side of ROADMAP §6, which rules
  out conversion and dithering because their output "looks like a demo
  and nothing like hand-placed work". A brush is still hand-placed.
- **Not a change to the cell model.** A cell still holds one grapheme,
  one foreground and one background. No hidden bitmap is stored
  alongside the art. Whatever a brush draws, the plate still holds
  ordinary characters, and the export is the same as it is today.
- **Not a brush builder.** Nobody writes an engine in a dialog. Within
  an engine, the user can change every parameter it exposes, save the
  result under a new name, and edit any character list it uses. That is
  as far as customizing goes.

---

## 2. Three words: engine, preset, live brush

This split carries the whole design. Krita draws it most clearly, and it
fits the constraint in the brief: brushes need custom code, but people
should still be able to tweak them.

| Term | What it is | Who makes it | Where it lives |
| --- | --- | --- | --- |
| **Engine** | An algorithm: how a stroke becomes characters. Declares its parameters. | Code, in `src/core/brushes/` | The app |
| **Preset** | An engine id plus a value for every parameter, under a name. | Built-in (shipped) or Saved (the user's) | User data, beside themes and hotkey sets |
| **Live brush** | The preset in hand, plus any changes made since it was picked. | The user, by moving a slider | Session state |

The app already handles built-in and saved entries this way twice, for
**themes** and for **hotkey sets**:

- Built-in entries are always there and cannot be deleted.
- Changing one marks it *modified*, and the modified copy is listed at
  the top.
- Picking its plain name below puts the original values back.
- *Save…* keeps the changes as a new entry under **Saved**, which can be
  renamed and deleted.

Brush presets should work exactly the same way. Users have already
learned this pattern from two places, and a third pattern for the same
idea would be worse than reusing it.

**A plate never refers to a brush.** The art is plain characters, so
deleting or changing a preset can never alter a drawing. Themes make the
same promise.

---

## 3. How other editors do it

The three things worth comparing are how a brush is **picked**, how it
is **tweaked** in the moment, and how it is **edited and saved**.

### Procreate

- **Picking:** the *Brush Library*, a popover with categories down the
  left and brushes on the right. Each brush is shown by a stroke drawn
  with that brush, not by a name or an icon.
- **Tweaking:** two vertical sliders on the canvas edge, for size and
  opacity. Each brush remembers its own size.
- **Editing:** tapping a brush opens *Brush Studio*, a full-screen
  editor. Sections are listed on the left (Stroke path, Taper, Shape,
  Grain, Dynamics, Apple Pencil, Properties…), their parameters are in
  the middle, and a **drawing pad** on the right shows the result as
  you change it. Edits to a built-in brush stick, and *Reset brush*
  undoes them. Duplicating a brush is the usual first step to making
  your own.
- **Lesson:** draw each brush's own stroke as its preview, and put a
  scratch pad in the editor. Both matter more here than in Procreate,
  because a braille brush and a half-block brush are hard to tell apart
  by name.

### Photoshop

- **Picking:** the *Brush Preset Picker*, a dropdown on the options bar
  showing a thumbnail and the size, plus a *Brushes* panel with folders.
- **Tweaking:** size, hardness, opacity and flow sit on the options bar.
  `[` and `]` change the size.
- **Editing:** the *Brush Settings* panel has checkboxes down the left
  (Shape Dynamics, Scattering, Texture…). Each one turns a group of
  parameters on and opens it. Changes are live and unsaved until you
  make a new preset. *Tool Presets* save a brush together with the
  tool's other settings.
- **Lesson:** the options-bar dropdown is the right primary picker for
  an app that already has an options bar. Photoshop's parameter groups
  that can each be switched on are more than this needs.

### Krita

- **Picking:** a *Brush Presets* docker with tags, and a pop-up palette
  on right-click showing favorites in a ring.
- **Tweaking:** size, opacity and flow on the toolbar.
- **Editing:** the *Brush Editor*. Its first choice is the **brush
  engine** (Pixel, Color Smudge, Sketch, Particle, Hatching…), and the
  parameter list changes completely with it. A preset that has been
  changed is marked *dirty*. There is a choice between *Overwrite
  brush* and *Save new brush preset*, and an option to keep changes for
  the session without saving them.
- **Lesson:** this is the model to copy. Engines are code, presets are
  data, and the editor's parameter list comes from the engine. Braille,
  half-block and ASCII-contour are exactly what Krita means by engines.

### Clip Studio Paint

- **Picking:** Tool → *Sub Tool* palette, where each sub tool is a
  preset.
- **Tweaking:** the *Tool Property* palette shows a short list of
  parameters.
- **Editing:** *Sub Tool Detail* shows every parameter. An eye icon next
  to each one decides whether it also appears in Tool Property. There
  are *Restore initial settings* and *Register all settings to initial
  settings* commands.
- **Lesson:** a short list of everyday parameters on the bar, and
  everything else in the editor, is the right split. Letting the user
  choose which parameters go on the bar is more configuration than this
  app needs. The engine should choose instead (see §6).

### Aseprite

- **Picking:** brush type (circle, square, line at an angle) and size on
  the context bar, plus a *custom brush* made from a selection.
- **Editing:** none to speak of. A brush is mostly its shape.
- **Lesson:** the **pixel-perfect** stroke option. It removes the
  L-shaped corner pixels a one-pixel freehand line leaves behind. A
  one-dot braille or half-block line needs exactly this, or every
  diagonal comes out stepped.

### Text-art editors: Moebius, PabloDraw, REXPaint

- **Moebius** has a *Half Block* brush (each half takes a color, so a
  cell is two square pixels), a *Shading* brush (each pass moves a cell
  up `░▒▓█`), and *Clear Block*. Each is a separate tool, not a preset.
- **REXPaint** has apply toggles for glyph, foreground and background
  on every drawing tool. That is the same idea as the **Writes**
  buttons here.
- **Lesson:** the half-block brush and the shading brush are standard
  in this kind of editor, and adding them would bring this app level
  with the others. Giving each its own tool is what doesn't scale.
  Moebius has three brush tools and no way to add a fourth. Making each
  one an engine behind the one Brush tool fixes that.

### The image-to-text libraries

**Chafa**, **drawille** and the various ascii-image converters are where
the algorithms come from, though not the UI. They are useful for one
idea: chafa describes its output alphabet as **symbol classes** (block,
border, braille, sextant, ascii…) that can be combined. That maps
directly onto a "characters" parameter on an engine (§6).

### Side by side

| | Pick | Quick tweak | Full editor | Engine = algorithm | Built-in edits | Preview |
| --- | --- | --- | --- | --- | --- | --- |
| Procreate | Library popover | 2 side sliders | Brush Studio | No (one engine, many knobs) | Stick; *Reset* | Each brush's own stroke, plus a drawing pad |
| Photoshop | Bar dropdown + panel | Options bar | Brush Settings panel | No | Live, unsaved | Thumbnail + stroke |
| Krita | Docker + pop-up palette | Toolbar | Brush Editor | **Yes** | *Dirty*; overwrite or save new | Stroke + scratchpad |
| Clip Studio | Sub Tool palette | Tool Property (user-picked) | Sub Tool Detail | Partly | Stick; *Restore* | Stroke |
| Moebius | Separate tools | — | — | One tool each | — | — |
| **Here (proposed)** | **Bar dropdown** | **Options bar: size + up to 2 that the engine picks** | **Brush Settings dialog** | **Yes** | ***Modified* at top, like themes** | **Each brush's own stroke, plus a drawing pad** |

---

## 4. The engines

What a first set would cover. "Sub-cells" is how finely the engine
divides a cell. "Colors" is how many distinct colors one cell can show
under that engine. This matters because a cell has only a foreground
and a background.

| Engine | Sub-cells | Characters | Colors / cell | Notes |
| --- | --- | --- | --- | --- |
| **Glyph** | 1 × 1 | The loaded character | fg + bg | Today's brush, unchanged. The default preset. |
| **Half-block** | 1 × 2 | `▀ ▄ █` and space | 2 | A cell is about 1:2, so a half is about square. Each half takes its own color: the top is fg, the bottom is bg. |
| **Quadrant** | 2 × 2 | `▘▝▖▗▚▞▌▐▀▄▙▛▜▟█` | 2 | The renderer already draws all of these as exact rectangles (`render/blocks.ts`). |
| **Sextant** | 2 × 3 | U+1FB00–1FB3B | 2 | Unicode 13. Few fonts have these glyphs, see §10. |
| **Octant** | 2 × 4 | U+1CD00… | 2 | Unicode 16. Fewer fonts still. |
| **Braille** | 2 × 4 | U+2800–28FF | 1 ink + bg | Every combination of dots exists as a character, so any 2×4 bitmap can be drawn exactly. The dots never touch, so this reads as stippling, not as solid fill. |
| **Shade** | — (density) | `░▒▓█`, or a user ramp | fg + bg | Each pass moves a cell one step along the ramp. ROADMAP §3's "shading ramp" would be built as this engine. |
| **Contour (ASCII)** | Sampled, e.g. 4 × 8 | A character set, e.g. ASCII | fg + bg | For each cell, picks the character whose shape best matches the stroke's coverage of that cell. This is the "characters aware of their weight" engine. |

The first five sub-cell engines all share one property: **the
character is the bitmap.** `⣇` *is* dots 1, 2, 3, 7 and 8. The engine
can decode any cell back into sub-cells, change some of them and encode
the result again. So painting across existing braille adds to it rather
than overwriting it, and nothing has to be stored outside the cell.

Contour does not share this. `(` is not an exact bitmap, only the
closest match to one, so decoding it gives an approximation. In
practice Contour builds its bitmap within a single stroke, picks
characters when the stroke ends, and treats what was already on the
plate as approximate. That is acceptable for a brush, but it does mean
this engine behaves a little differently, and its settings should say
so.

**Rules (box drawing that joins up)** is a tempting engine to add:
`─│┌┐` chosen so that strokes join at their ends. It probably belongs
here eventually, but its sub-cells are the cell's edges, not areas of
the cell, which makes it different enough to put off.

### What the first presets would be

| Preset | Engine | What's different about it |
| --- | --- | --- |
| Glyph | Glyph | — (today's brush) |
| Pixel | Half-block | Size 1, pixel-perfect on |
| Pixel Marker | Half-block | Size 4, round |
| Quadrant | Quadrant | Size 2 |
| Braille Pen | Braille | Size 1, pixel-perfect on |
| Braille Marker | Braille | Size 4, round |
| Stipple | Braille | Size 6, scatter 60%, density 30% |
| Shade | Shade | `░▒▓█`, one step per pass |
| Ink | Contour | ASCII printable, smoothing high |
| Line Art | Contour | `/\|_-()'.,` only, thin |

---

## 5. Where it shows up

No new tool. The Brush tool is still `B`, and it is still the only tool
that uses a preset at first. Everything below changes what the Brush
tool's options bar shows, adds one dialog, and touches the footer and
the cursor.

### 5.1 The options bar (the primary surface)

This is the bar as it is today, for the Brush:

```
 🖌 Brush │ Writes [Char][Fg][Bg] │ Nib [·][▪][✚][●][▬]
```

With presets, the **preset picker** goes first, right after the tool
name. It shows the preset's own stroke and its name, and is followed by
whatever that engine puts on the bar:

```
 Glyph engine — no change past the picker
 🖌 Brush │ [ ✱✱✱ Glyph          ▾] │ Writes [Char][Fg][Bg] │ Nib [·][▪][✚][●][▬] │ [Settings…]

 Braille engine
 🖌 Brush │ [ ⣠⣴⣾ Braille Marker ▾] │ Writes [Fg][Bg] │ Size [·][•][●][⬤][◯] │ [Draw|Erase] │ Density [▮▮▮▯▯] │ [Settings…]

 A built-in preset after its size was changed
 🖌 Brush │ [ ⣠⣴⣾ Braille Marker* ▾] │ …
```

Details:

- **The picker** works the way the theme list does: a dropdown grouped
  **Built-in** and **Saved**, with a modified preset at the top as
  `Braille Marker (modified)`. On the bar, an asterisk marks a modified
  preset.
- **Size keeps the nib ladder's idea.** The app chose five whole nibs
  over a size number, and the reasons hold here too. So **each engine
  supplies its own five rungs**, in its own units: cells for Glyph and
  Shade, dots for Braille, halves for Half-block. Each button draws its
  rung at dot resolution, the way the nib buttons draw their cells
  today. `[` and `]` still move along the ladder. Any other size can
  still be set in Settings, in the same way a nib that has no button is
  still a legal nib.
- **The engine picks up to two more controls for the bar.** Braille
  picks Density; Shade picks Step; Contour picks Smoothing. This is the
  Clip Studio Tool Property idea, except the engine chooses rather
  than the user. It keeps the bar the same width whichever engine is
  in hand, and leaves out the rarely used settings.
- **Draw / Erase** appears only for engines that can decode cells
  (§4). Erase removes sub-cells and leaves the rest of the cell alone,
  so a dot can be taken out of a braille cell. Holding Alt flips the
  mode while the key is down. The right button erases, as it already
  does for the shape tools.
- **Writes** loses *Char* under any engine other than Glyph, because
  those engines choose their own characters. *Fg* and *Bg* keep their
  meaning: turn *Fg* off and Braille changes the dots without
  recoloring them.
- **Settings…** opens the dialog in §5.2. Double-clicking the picker
  opens it as well.

### 5.2 The Brush Settings dialog (Brush Studio, made smaller)

This is a dialog in the app's own style: a navy title bar, compact and
modal. Sections are on the left, parameters in the middle, and a
drawing pad on the right. The sections are fixed, and each engine fills
in whichever ones apply to it. A section the engine leaves empty is not
listed.

```
┌─ Brush Settings ───────────────────────────────────────────────── [×] ┐
│ Preset [ Braille Marker (modified)  ▾]      Engine: Braille · 2×4    │
│ ┌────────────┐ ┌────────────────────────────┐ ┌─────────────────────┐ │
│ │ Stroke     │ │ Size        [   4 ] dots   │ │                     │ │
│ │▶Tip        │ │ Shape       (●) Round      │ │   ⢀⣠⣴⣶⣶⣦⣄⡀          │ │
│ │ Engine     │ │             ( ) Square     │ │  ⣰⣿⠟⠋⠉⠙⠻⣿⣆         │ │
│ │ Color      │ │             ( ) Cross      │ │  ⠻⣿⣦⣄⣀⣠⣴⣿⠟          │ │
│ │ Pressure   │ │ Density     [ 100 ] %      │ │    ⠙⠛⠿⠿⠛⠋           │ │
│ │            │ │ Pixel-perfect  [ ]         │ │                     │ │
│ └────────────┘ └────────────────────────────┘ │ [Clear]             │ │
│                                               └─────────────────────┘ │
│ [Reset to built-in]                     [Save as…] [Cancel] [  OK  ]  │
└───────────────────────────────────────────────────────────────────────┘
```

- **The drawing pad** is a small canvas, about 24 × 6 cells, in the
  plate's font and colors. It has its own throwaway grid and its own
  undo. It is the most useful part of the dialog, because sub-cell
  parameters are hard to judge from their numbers.
- **Preset** at the top changes which preset is being edited without
  closing the dialog.
- **OK** keeps the changes on the live brush. If the preset is
  built-in, it now shows as modified. **Save as…** writes a new Saved
  preset and switches to it. **Reset to built-in** appears only for a
  modified built-in. A Saved preset gets **Save** instead, which
  overwrites it, as Saved themes do.
- **The engine cannot be changed here.** Changing it would throw away
  every parameter, and would be the "build a brush from scratch" the
  brief rules out. To get a different engine, pick a preset that uses
  it.

The sections, and what usually goes in each:

| Section | Parameters | Applies to |
| --- | --- | --- |
| **Stroke** | Spacing (how far apart dabs fall), Smoothing (lag that steadies the line, like Procreate's StreamLine), Pixel-perfect | All |
| **Tip** | Size, Shape (round / square / cross, the nib shapes), Density (share of the tip's sub-cells that are set), Scatter | All sub-cell engines |
| **Engine** | Engine-specific: the characters (§6), threshold, how many steps per pass, matching mode | Each engine |
| **Color** | Two-color rule (§7), Over other characters (replace / leave alone) | All sub-cell engines |
| **Pressure** | Size and density with pen pressure, on or off | Only when a pen has been seen |

### 5.3 The cursor and the ghost

Painting tools already outline the cells under the pointer and show the
character they would leave there. Brushes extend both:

- **Under a sub-cell engine the outline is drawn at sub-cell
  resolution.** The tip's dots or halves are drawn as a thin outline
  inside the cells, so you can see exactly which sub-cells the next dab
  covers, not just which cells.
- **The ghost shows the result.** Hovering shows each covered cell's
  current character merged with the dab, faded, which is the
  character the cell will actually get. This is the same ghosting the
  line and shape tools use.

### 5.4 The footer and the character panel

- The footer's brush character becomes the **preset's own short
  stroke** whenever the engine is not Glyph. Hovering it shows the
  preset's name and engine.
- **Picking a character in the Characters panel switches to the Glyph
  preset.** Choosing a character is a statement that you want to draw
  with it, and `writesBrushChar` already hands the brush over on that
  basis. Using a braille preset should not quietly cancel that choice.
- **The dropper** loads Glyph with the character it picks, as it does
  today. It could instead recognize a braille cell and switch to a
  braille preset, but that is one step past what anyone would expect.

### 5.5 A Brushes panel? Not at first

Procreate and Krita both give brushes a panel of their own. Here the
sidebar already holds Characters, Colors, Layers and Document, and a
list of about ten presets fits in a dropdown. A panel is worth adding
if Saved presets grow past what a dropdown can show comfortably, or
once favorites and tags exist (§13). The dropdown's grouped list would
move into the panel unchanged.

---

## 6. Parameters, declared by the engine

The UI should never know about braille. An engine **declares** its
parameters, and the bar, the dialog and the stored format are all
generated from that declaration. This is what makes engines code and
presets data. It also means a new engine needs no UI work, unless it
needs a new kind of control.

There are five kinds of parameter, and each one has a single control
it is always shown with:

| Kind | Control | Example |
| --- | --- | --- |
| **Range** | Number field with unit; ladder of buttons if it is the size | Size 1–16 dots, Density 0–100 % |
| **Choice** | Radio group, or segmented buttons on the bar | Shape: round / square / cross |
| **Toggle** | Checkbox, or a toggle button on the bar | Pixel-perfect |
| **Characters** | A well of characters, edited with the character picker | Shade's ramp, Contour's alphabet |
| **Classes** | Checkboxes over named character classes | Contour: ASCII, Box, Blocks, Braille… |

**Characters** is the most important of these. It covers what the
brief asked for: the user can customize a brush beyond tweaking
numbers, without writing any code. Shade's ramp can become `.:-=+*#%@`.
Contour's alphabet can become only the characters a given font draws
well. It is the same well and picker the hotkey bar uses to bind a key,
so nothing new has to be learned.

A rough sketch, for whoever builds it:

```ts
type ParamSpec =
  | { id: string; label: string; kind: "range"; min: number; max: number;
      step: number; unit: "cells" | "dots" | "%" | "steps"; default: number }
  | { id: string; label: string; kind: "choice";
      options: { id: string; label: string }[]; default: string }
  | { id: string; label: string; kind: "toggle"; default: boolean }
  | { id: string; label: string; kind: "chars"; default: string }
  | { id: string; label: string; kind: "classes";
      options: { id: string; label: string }[]; default: string[] };

interface BrushEngine {
  id: string;                    // "braille"
  name: string;                  // "Braille"
  /** Sub-cells per cell, or null for an engine that writes whole cells. */
  grid: { cols: number; rows: number } | null;
  params: ParamSpec[];
  /** Which section of the dialog each parameter sits in. */
  sections: Record<string, "stroke" | "tip" | "engine" | "color" | "pressure">;
  /** The ids, at most two, that go on the options bar after Size. */
  bar: string[];
  /** The five sizes the ladder offers, in the engine's own units. */
  rungs: number[];
  /** A cell read back into sub-cells; null when the cell is not one of this engine's. */
  decode(cell: Cell): SubCells | null;
  // …and the part this document stays out of: turning a stroke into cells.
}
```

A preset on disk is the engine id and its values, nothing else:

```json
{
  "name": "Braille Marker",
  "engine": "braille",
  "params": { "size": 4, "shape": "round", "density": 100, "pixelPerfect": false }
}
```

Values that are missing get the engine's default, and unknown ones are
dropped. While the app is alpha, that is all the migration presets
need. A preset whose engine no longer exists is shown greyed out in the
list with "engine not available".

---

## 7. What happens at a cell's edges

These are UI questions as much as algorithm ones, because each answer
becomes a parameter or a fixed rule.

**Two colors per cell.** A half-block cell is `▀` in fg over bg, which
gives exactly two colors. Paint red into the top half of a cell whose
halves are blue and green, and one of them has to go. The choices are:
*replace the half being painted* (correct but surprising), or *recolor
the whole cell* (simple but loses detail). This belongs in the **Color**
section as a choice with a sensible default. It should not be decided
in code and left unexplained.

**Braille has one ink color.** All the dots in a cell are the
foreground. Painting a dot in a new color recolors every dot in that
cell. This is a fact about braille, not a choice, so the dialog should
state it rather than offer a setting.

**Other characters already in a cell.** A braille brush crossing an `@`
can either replace it or leave it alone. *Over other characters:
Replace / Leave alone* is a choice in **Color**. "Leave alone" is what
lets you shade around lettering.

**Wide characters.** Every sub-cell engine writes narrow characters
only. A stroke reaching half of an emoji follows the rule the brush
already has: the emoji is written and erased as a whole, so it is
replaced whole or not at all.

**Writes, masks, layers and undo** behave as they do today: one stroke
is one undo step, labeled with the preset (*Undo Paint: Braille
Marker*). Masks clip it. It paints on the active layer.

---

## 8. Keyboard

| Key | Action | Note |
| --- | --- | --- |
| `[` / `]` | Step down / up the size ladder | Unchanged, now in the engine's units |
| `,` / `.` | Previous / next preset in the list | Photoshop uses the same keys for this |
| `Alt` held | Draw ↔ Erase while held | Only for engines that can decode cells |
| `Shift`-click | Line from the last point | Unchanged |

Neither `,` nor `.` is bound today, though in the Type tool both are
characters, so they work only outside it, as the tool letters do.

---

## 9. Where presets are stored

Presets are kept with themes and hotkey sets in user data, and are
global, not per plate. A plate holds only the characters a brush left
behind. So a plate opened on a machine that does not have the preset
still looks exactly the same.

Sharing presets (export a `.brush` file, drop one on the window) is
cheap once the format exists, and is not needed at first.

---

## 10. Fonts

Whether a sub-cell engine works depends on the font.

- **Coverage is already known.** `render/coverage.ts` reads the
  plate's font's `cmap` exactly. The picker can mark a preset whose
  characters the font lacks: *"Menlo has no sextants. They will come
  from a fallback font."*
- **The renderer can draw sub-cells itself.** `render/blocks.ts`
  already draws the half and quadrant blocks as exact rectangles, not
  as text, because a font's version of them leaves seams. Sextants and
  octants are also rectangles and could be added to that table. Braille
  could be drawn as dots on the same principle. On the canvas, that
  makes coverage matter much less. It still matters for an ANSI export
  shown in someone else's terminal, and for the PNG only if the
  renderer is not drawing them itself.
- **Contour's choices depend on the font.** The shape of `(` differs
  between fonts. Contour needs each candidate character's coverage
  measured in the plate's font, which means drawing each one offscreen
  once per font and caching the result. That is the only engine with
  this cost, and the main reason it comes last in §12.
- **Ambiguous width.** The shade characters are East Asian Ambiguous,
  which `core/ambiguous.ts` already handles. Check this again for
  every new character class added.

---

## 11. What not to build

- **An engine picker in the Settings dialog.** See §5.2: that would be
  building a brush from scratch.
- **Opacity, flow, blending.** A cell has no partial ink. Shade's ramp
  and Braille's density are the nearest this app gets to opacity, and
  they work by choosing characters, not by blending.
- **Textures and grain.** These are Procreate's main feature and have
  no equivalent in a cell grid.
- **Choosing which parameters appear on the bar.** The engine chooses.
  If that turns out wrong, the fix is to change the engine.
- **One tool per engine,** as Moebius does. One Brush tool with presets
  scales; separate tools do not.

---

## 12. Order of work

Each step is useful on its own and could ship by itself.

1. **The model, with Glyph as the only engine.** Turn today's brush
   into the Glyph engine and one built-in preset. Nothing visible
   changes; the picker is hidden while it would have one entry. This
   step proves the engine interface against the brush that already
   exists.
2. **Half-block, Quadrant, Braille.** These have exact bitmaps and are
   easy to decode, and the renderer already draws two of them. This
   step adds the picker, the engine-supplied ladder, Draw/Erase, the
   modified/Saved handling, and the Settings dialog with generated
   controls and the drawing pad. Most of the UI work is in this step.
3. **Shade.** Adds the *characters* parameter and its well, and
   replaces the ROADMAP's shading-ramp item.
4. **Sextant and Octant,** with the renderer drawing them as rectangles
   so the font no longer matters on the canvas.
5. **Contour.** Adds per-font coverage measurement and the *classes*
   parameter. This is the algorithmic research step.
6. **Other tools use the brush.** Line, the shape outlines, and
   stroking a spline (ROADMAP §4) drawn with the active preset. A
   braille ellipse is the obvious payoff, but it reopens questions
   ROADMAP deliberately holds back, so it should come last.

---

## 13. Open questions

1. **Size per preset, or one size for all?** Procreate gives each brush
   its own size. Photoshop shares the size across brushes. Units differ
   between engines (cells vs. dots), so per-preset seems forced. Does
   changing the size mark a built-in as *modified*, though? Krita
   treats it as a change and Procreate does not. My recommendation:
   size is remembered per preset and does **not** count as a
   modification.
2. **Should the eraser take presets too?** A braille eraser, so
   Draw/Erase does not need to live on the Brush's bar? Or is Alt on
   the Brush enough?
3. **Favorites or tags,** once there are more than about fifteen
   presets? That is the point where a Brushes panel (§5.5) becomes
   worth its space.
4. **Does a preset carry colors?** Photoshop's Tool Presets do. Here,
   colors belong to the plate's palette, so probably not.
5. **What should Contour do with what is already on the plate,** given
   that it can only approximate existing characters (§4)? Treat
   existing cells as fixed, re-pick them, or let the user choose?
6. **Should ROADMAP §6 be updated** to say that sub-cell brushes are in
   scope and conversion is not, so the next reader doesn't find the two
   documents contradicting each other?
