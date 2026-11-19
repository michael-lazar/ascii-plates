# Character Lookup — how it finds a character, and how it was measured

**Status: built.** Written after the fact, as the record of how the search
works, how it is measured, and what the measurements were at each step,
for whoever revisits it. What was built, step by step, is in
[done.md](../done.md). The code is `src/core/lookup.ts` (measuring and
scoring), `src/render/glyphTemplates.ts` (drawing),
`src/workers/lookupIndex.worker.ts` and `src/ui/lookupIndex.ts` (the
index), and `src/ui/CharacterLookup.tsx` (the window).

---

## 1. What it does

Character Lookup finds a character by how it looks. **Shape** takes a mark
drawn on a pad and ranks every catalog character by how close it is.
**Color** takes a color and ranks the characters with colors of their own,
the emoji, by how much of them is that color. A third mode, **Shade**,
ranked characters by how dark they were and where the mark sat in the
cell; it was rarely the question anybody had, and was dropped.

## 2. Measuring a character

Every catalog character any installed font can draw is drawn once, in the
default font, the way the canvas draws it: centred in its one or two cells,
on the canvas's baseline. A cell is drawn 60×120 pixels and read as a grid
of 15×30 (`GRID_SCALE` 4), each grid cell one of sixteen coverage levels.

- **Which characters.** One a font cannot draw comes out as the empty
  "tofu" box, which is told the way the picker tells it
  (`render/glyphs`): by its metrics where they differ from the box's, by
  its pixels where they do not.
- **Its own colors or the brush's.** Drawn in red, a character that takes
  the brush color comes out all red, and so does a red emoji; one that
  could be an emoji (`\p{Extended_Pictographic}`, flags, keycaps) and
  passes is drawn again in blue, and only the brush's characters change.
- **Two bitmaps.** The character *in its cell* (15×30, or 30×30 wide),
  where position counts, so a low bar finds the lower blocks; and its ink
  *cropped and fitted* into a 32×32 square, where it does not, so a small
  letter drawn anywhere finds its letter.
- **A color histogram,** for the emoji: OKLab, binned, each bin's mean
  color and share. A histogram rather than a mean, because a watermelon
  averages to brown.

Each bitmap becomes a **frame**, which is all the search reads:

- **Ink:** one 16-bit entry per inked grid cell (level 3 or more): the
  cell of the map it falls in, and which way the stroke runs there, in 32
  steps round half a turn, or "no way" inside a fill. The way is read from
  the structure tensor of the gray bitmap's edges.
- **Map:** for each block of two by two grid cells, how far it is to the
  nearest ink running each of four ways (0°, 45°, 90°, 135°, a fill
  counting as every way), in whole grid cells, to no further than 15: four
  nibbles in one 16-bit number. Distances are a 3-4 chamfer transform at
  the grid's resolution, then the nearest of each block.

A narrow character comes to about 1.8 KB, the whole catalog to 15.5 MB.

## 3. Scoring a sketch

The sketch is drawn with a pen about a letter's stem wide and measured into
the same two frames, the same way. Each frame is compared with a
**symmetric chamfer distance by direction**: for each inked cell of one
side, the distance to the nearest ink of the other running the same way,
or to ink running another way plus a cost for the turn (`TURN_COST`, a
tenth of the frame's height for a right angle); averaged, both ways round,
as a share of the frame's height. Fill runs no way and is compared plainly,
so a scribbled block still finds blocks.

The score is 0.3 of the in-cell comparison and 0.7 of the cropped one.
Every character of the sketch's width is scored, both kinds, and the best
96 kept. Once 96 are found, a character whose cropped comparison alone is
already worse than the last of them is passed over without the in-cell
one: the same answer, with most of the catalog compared once.

Why direction: plain chamfer distance found the daggers for a drawn up
arrow, because a dagger's crossbar sits about where an arrowhead's
diagonals do.

## 4. The index

Nothing happens at launch. The first time Character Lookup opens, the
worker draws and measures every character (about 7 s), packs them two
hundred to a chunk of flat arrays, and sends each chunk to the window as it
is done; the footer counts them and the search covers what has arrived.
The chunks are then kept, as they are, in IndexedDB
(`ascii-plates.cache.lookup`), under the installed fonts, the Unicode
version and `INDEX_FORMAT`; later opens read them back in about a tenth of
a second, without copying. A change to any of the three builds it again,
and so does Help ▸ Clear Cached Data (see
[development.md](../development.md#cached-data)).

**Bump `INDEX_FORMAT`** in `src/ui/lookupIndex.ts` whenever what a frame
holds or how a character is drawn or measured changes, or kept indexes
will be read back as they were.

## 5. The benchmark

`scripts/lookup-bench/` is how every number below was measured, and how to
tell whether a change is worth having.

**The sketches** (`sketches.ts`) are forty marks as a person would draw
them on the narrow pad: arrows, bars, box-drawing corners and crossings,
half and full blocks drawn as scribbles, triangles, letters, punctuation,
a heart, a star. Each says which characters count as finding it, by a
pattern over their Unicode names, so an up arrow is found by any up arrow.
Each is searched as drawn and **redrawn three ways** -- a little larger or
smaller, moved, tilted and wobbled, seeded so every run redraws them the
same -- for 160 searches.

**Running it:**

```sh
npm run bench:lookup               # accuracy, build time, size, search time
npm run bench:lookup -- --misses   # and every miss, not only the as-drawn ones
npm run bench:lookup-frames        # how fast measuring is, and a fingerprint of its output
```

`bench:lookup` starts the dev server, opens the app in Playwright's
Chromium, builds a fresh index there as the window would, and searches it
with the app's own code. It reports how often the right character comes
**first**, **in the first row of eight**, and **in the first twenty-four**.
One point is 1.6 searches: a point or two either way is noise.

`bench:lookup-frames` times `frameOf` over two thousand made-up glyph
bitmaps in node and prints a fingerprint of what it produced. A change
meant only to be faster must leave the fingerprint alone; one that moves
it changes what the search sees and needs `bench:lookup`.

**Timings in the packaged app** were measured with timing calls added to
the worker, the index and the window for the occasion, and an end-to-end
script (as in `e2e/`) that launched the app on a fresh profile, opened the
window, waited for the footer to say the index was ready, then killed the
app and launched it again on the same profile. Memory is the byte length of
every array the index holds; disk is the size of the profile's IndexedDB
folder. The benchmark's own timings are Chromium's and unbundled, and come
out a little different.

**Earlier, and not kept:** while the search was tuned, a second set was
made by tracing 150 catalog glyphs to their skeletons and redrawing them
as sketches. It flattered anything built on the same tracing -- redrawing
glyphs along their skeletons scored best on it and worst on the hand-drawn
set -- so the hand-drawn set is the one that decides. It ran on a separate
copy of the scoring rather than the app's code, and was not carried over.

## 6. What was measured

### Accuracy

| Version | First | First 8 | First 24 |
|---|---|---|---|
| Plain chamfer distance, first version | 63% | 93% | — |
| Tuned: direction, crop weighted 7 to 3 | 78% | 98% | 100% |
| The same, measured with `bench:lookup`'s method | 76% | 97% | 99% |
| Compact index (shipped) | 78% | 99% | 100% |

The first two rows came from the separate copy of the scoring (§5), the
rest from the app's own code; the third row is the same search as the
second, and is the baseline the compact index was held to.

**Tuning, what helped:** counting a mark as near only ink running the same
way, in four directions read from gray rather than black-and-white
bitmaps, with fill running no way; and weighting the cropped comparison
over the in-cell one, 7 to 3 rather than half and half.

**Tuning, what did not:** pen width; grid size; a smaller cropped frame;
cutting off far distances; weighting one direction of the chamfer distance
over the other; and redrawing glyphs along their skeletons with the
sketch's pen.

**The compact index,** each against the full-size maps (76% / 97% / 99%):

| Variant | First | First 8 | First 24 | Direction maps |
|---|---|---|---|---|
| No plain distance map (always the nearest of the four) | identical rankings | | | 50.6 MB |
| 4-bit distances, in 2/3-cell steps | 77% | 97% | 99% | 25 MB |
| 4-bit distances, in whole cells | 77% | 98% | 99% | 25 MB |
| Half resolution, nearest of each block | 74% | 98% | 100% | 12.7 MB |
| Half resolution, mean of each block | 74% | 97% | 99% | 12.7 MB |
| Half resolution + 4-bit whole cells | 76% | 98% | 100% | 6.3 MB |
| … + 32 headings instead of 64 | 76% | 98% | 100% | 6.3 MB |
| … + the sketch measured the same way | 76% | 98% | 100% | 6.3 MB |

The last row is what shipped, with the early stop added (which changes no
ranking).

### Time and size

| | Before the compact index | Now |
|---|---|---|
| Work at launch | 4.7 s in the worker, every launch | none |
| Index ready, first time | 9.4 s after the build started, at the first launch | 7.0 s after the window first opens |
| Index ready, later | 4.7 s after the build started, at every launch | 0.17 s after the window opens |
| Memory | 89 MB | 15.5 MB |
| On disk | 2.8 MB | 10.5 MB |
| Shape search | 30–81 ms | median 17 ms, slowest 43 ms |
| Color search | 2.5–3.9 ms | unchanged |

**Before,** the 89 MB was: direction maps 50.6 MB, plain distance maps
12.7, ink lists 8.4, cropped bitmaps 8.0, in-cell bitmaps 4.6, headings
4.2, color histograms 0.7. The first build was drawing 4.5 s and measuring
4.6 s; later launches were measuring alone, every one. A search was 15 ms
in the first version, before direction, and 145 ms in the first version
with direction, until what turning costs was worked out ahead.

**Now,** the first build is drawing about 5.4 s and measuring about 1.7 s.
Measuring is three times faster than before with the same output (0.44 to
0.14 ms a glyph in `bench:lookup-frames`): a tighter distance transform,
gradients over a padded bitmap, and the four maps sharing one block
lookup. Drawing is the font system shaping each character the first time
(about 1.5 s), reading pixels back two or three times a character (about
1.9 s), and the work around them; the blue check for non-emoji was the one
cut worth making. Reading the kept index back takes about 60 ms; the rest
of the 0.17 s is loading the catalog and starting the worker.

## 7. Not done, and worth trying

- **Drawing at a smaller size,** `GRID_SCALE` 2 instead of 4: a quarter of
  the pixels to draw and read back. It changes every bitmap, so it needs
  `bench:lookup`, and bumping `INDEX_FORMAT`.
- **The picker's drawable check off the main thread.** It is the picker's,
  kept in local storage and done once per font set, in slices between
  frames; a worker would take it out of the window altogether.
- **The traced set, again,** on the app's own code, as a second opinion
  that is not allowed to decide.
