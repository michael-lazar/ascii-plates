# Next steps

**Status: abandoned.** Kept as a record, not as a list to work from.
What is wanted from it was moved to [CLAUDE.md](../CLAUDE.md), as open or
parked issues: flip, rotate and symmetry, SAUCE and XBIN, signing and
notarization, and an accessibility audit. Everything else here is
dropped; some of it was never the owner's idea. Some of it has since been
built anyway (the font in the document, a window per document, the
reference image, crash recovery on the desktop, CI). Section 6 still says
why things are out of scope.

Written after building the editor, so it reflects what the code actually
does and where it strains. Ordered by what I would reach for first, not by
size.

Features are weighed against the app's purpose. Text-art editors
(Moebius, PabloDraw, lvllvl, Petmate) and general art tools have plenty
this lacks, but much of it exists to serve constraints this app does not
share — 80-column terminals, bitmap fonts, animation.
Where something is deliberately out of scope, it says so and why.

---

## 1. Rough edges in what exists

Things I know are weak, from building and driving it. These are small and
would bother a daily user soonest.

**Typing is one undo step per character.** Every keystroke commits its own
history entry, so undoing a word takes as many presses as it took to type.
Consecutive typing should coalesce into one step while the cursor keeps
advancing along the same row and no other command intervenes. The
`Transaction` already supports this; it needs a timer or a "still typing"
predicate in the store, not new machinery.

**The font is a preference, not part of the document.** A plate's
proportions depend entirely on the font, letter spacing and line height it
was drawn in — the same grid at a different cell width is a different
picture. Those three values belong in the `.plate` file, with the global
preference acting as the default for new plates. This is the gap most
likely to cause real loss: open an old plate after changing the font and
the composition is wrong, with nothing recording what it should have been.

**Masks can only be set from a selection.** You cannot paint one. A mask
brush — paint to reveal, alt-paint to hide — is how masks are actually used
in an art tool.

**No crash recovery in the browser.** The desktop app keeps a recovery
copy of every window's unsaved changes and reopens them after a crash;
the browser build has only `beforeunload`. A copy there wants IndexedDB,
since one reference image can fill localStorage, and a heartbeat per tab
so a tab still open is not taken for one that crashed.

**Selections move but do not transform.** No flip, no rotate, no scale.
Flip is the interesting one — see below.

**The renderer's own drawing is only checked shallowly.** The component
suite records draw calls against a stub 2D context and the end-to-end suite
confirms a PNG export really is a PNG, but nothing compares pixels. A
golden-image test over a handful of plates would catch glyph positioning
and colour regressions that neither layer can see today.

---

## 2. Things the plate format itself wants

These follow from what the app is _for_ — printed plates in a series — and
have no equivalent in a general text-art editor.

**Export to PDF.** A plate is a print object. PNG at 4× is a workaround for
not having vector output. PDF would give real text at any size, correct
glyph shapes, and a page box in physical units. For a body of work meant to
look like engraving, this is the export that matters most. The renderer
already draws through a narrow interface; a PDF backend is another
implementation of it rather than a rewrite.

**More than one border.** Classical plates often carry two or three rules
at different insets, sometimes with different weights. The border is
already a computed overlay with an inset, so this is a list of border
specs instead of one, and a panel that edits the list.

**Custom border styles.** The eight glyphs of a border are data. Letting a
style be defined from the character picker — pick a corner, pick an edge —
turns the border into something you design rather than choose from a menu.
Ornamental dingbat borders are entirely in keeping with the reference
material.

**Document metadata and plate numbering.** Title, author, series, date,
plate number, notes. A series wants consistent numbering, and a caption
that can interpolate it (`Plate {n}.`) rather than being retyped. This also
feeds PDF and SAUCE.

**Plate templates.** Plates in a series share a size, border, inset, and
caption style. Saving that as a template, and starting a new plate from it,
is the difference between a series and a pile of files.

**Printing.** Related to PDF but distinct: a print path with physical page
setup, margins and scale.

---

## 3. Drawing tools worth adding

**Flip and rotate a selection — with a mirror map.** This is the most
interesting unbuilt feature in the app. Flipping text art horizontally is
not a pixel flip: `┌` must become `┐`, `╭` become `╮`, `◀` become `▶`, `←`
become `→`, `/` become `\`. That mapping is a table over the characters
this kind of art uses, and without it a flip produces garbage. With it,
symmetrical composition — which classical plates lean on heavily — becomes
a single operation. The table is the work; the transform around it is
trivial.

**A shading ramp.** `░▒▓█` and the half-blocks are how gradients and
volume get made in text art. A tool that cycles a cell up or down a ramp,
and a brush that paints along one, is standard in every ANSI editor and
absent here. Which ramp is in use should be selectable, since the right one
depends on the font.

**A stamp library.** The stamp tool places whatever was last copied, over
and over, which covers the repetitive half of this. What is still missing
is the library: saving a selection as a _named_ fragment — a column, a
figure, a wave motif — so a scene's parts outlive the clipboard. That is
storage and a panel; the placing is already done.

**Find and replace characters.** Swap every `─` for `━`, or every cell of
palette slot 4 to slot 12, across the plate or within a selection.
Mechanical, tedious by hand, trivial to automate.

**Richer selection.** Grow and shrink, select by character, select by
colour, magic wand. All of these are operations over the stencil the
selection model already uses, so each is small.

**Paste into selection.** Clip a paste to the current stencil.

**Symmetry mode.** Mirror strokes across a vertical axis as they are drawn.
Depends on the mirror map above.

---

## 4. Workflow

**Multiple documents.** One window, one plate. A series means closing and
reopening. Either tabs or genuine multiple windows — on macOS, multiple
windows is the idiomatic answer, and the main process is already structured
around a single `mainWindow` that would need to become a set.

**A reference underlay.** An image behind the grid, dimmed, not exported,
to trace figures from. For plates built on figure drawing this is how the
composition actually starts. It is a render-layer change plus a file
reference in the document.

**Snapping to a guide.** The guides themselves are built -- splines drawn
over the artwork, repositioned, curved and deleted, saved with the plate
and never exported. What is left is the stroke stepping onto the nearest
point of one as it is dragged along it, which is a real feature with real
questions: what it snaps (the cell, the glyph's centre, the nib), how it
is turned off mid-stroke, what happens where two guides cross. The
sampler it would need is already there.

**Stroking a guide with the brush.** The other half of the same thought,
and perhaps forty lines: `paintRun` already takes a list of points in
row-major order, which is nearly what the spline sampler produces. Held
back on purpose, because the moment a guide can become art, every
decision behind it is up for renegotiation -- whether guides belong to a
layer, whether they want a colour, whether they should be exported after
all.

**A character cast per document.** Hotkey sets are global. A plate usually
has a cast of twenty or thirty characters it draws from; that set belongs
with the document, and the picker should be able to show just it.

**Navigator and zoom-to-selection** for plates larger than the window.

---

## 5. Interchange

**SAUCE metadata on ANSI export.** Title, author, group, date — the
standard record the ANSI scene attaches to art files. Import already skips
the SAUCE block; writing one is the other half, and it pairs with document
metadata above.

**More import formats.** XBIN and binary text are what archived ANSI art
actually ships as. CP437 decoding with a code page table would let a lot of
existing work open here.

**Export presets.** Remember scale and options per plate; batch-export a
series in one action.

---

## 6. Deliberately not doing

**Animation frames.** Petmate and lvllvl have them. A printed plate does
not move. If this ever grows a reason — a sequence of plates viewed in
order — it would be a series feature, not a timeline.

**Collaborative editing.** Moebius has it, and it is the right call for a
scene with shared canvases. This is a personal tool.

**Semi-transparent layers, blend modes, anti-aliasing, colour mixing.**
Excluded by the model on purpose: a cell holds one grapheme, one
foreground, one background, and flattening always produces something a
terminal could print. Everything in this document is compatible with that.

**Figlet, image-to-ANSI conversion, dithering, generative effects.** Out of
scope by the brief, and I agree with the brief: they produce output that
looks like a demo and nothing like hand-placed work.

**Bitmap fonts (CP437, Topaz).** Tempting, since they are what ANSI art
means by "font", and they would make the shading ramp exact. But this app's
material is emoji and CJK, which bitmap fonts cannot render at all. If it
ever matters, it would have to be per-document and mutually exclusive with
the wide-character support, which is a large fork in the model for a case
this app was not built for.

**A switch for autosave.** What autosave writes is a recovery copy in
the app's own folder, never the file, and it is gone once the document
is saved or closed. Since it is written a slice at a time it costs
nothing you can feel, so turning it off would only lose work after a
crash. An interval is no better: a copy two seconds after editing stops
is already sooner than any number of minutes someone would type.

**Quitting without being asked to save.** Considered as a setting under
_Reopen documents from last session_: Quit would close at once, and the
next launch would bring the unsaved windows back from their recovery
copies (mockup: https://claude.ai/artifact/CUBBbPCm4GqMXrDejbknb1). Not
worth it. The copy does not hold the undo history, so a window would
come back edited with nothing to undo, and keeping the history would
mean a format of its own and a slower quit, for a saving of one alert
per window.

---

## 7. Engineering

**Signing and notarization.** The packaging is configured for it and falls
back to ad-hoc. A Developer ID certificate and an app-specific password
turn on a distributable build; without them, a downloaded DMG will be
blocked by Gatekeeper.

**Continuous integration.** A workflow running `npm run check` on every
push, and building all three platforms on a tag. Worth having before the
repo is public.

**Auto-update.** `electron-updater` against GitHub releases, if this is
ever distributed to anyone else.

**Rendering performance.** Every state change recomposites the whole plate
and repaints the whole canvas. At 50×16 that is free and the simplicity is
worth keeping. It has not been measured at 300×200 with several layers,
which is where it would start to matter; the fix, if needed, is caching the
composite per layer-revision and repainting only dirty rows. Measure first.

**Character catalogue indexing.** 11,608 entries searched by linear scan
over a prebuilt lowercase haystack. Fast enough to feel instant, but a
prefix index built in a worker would scale if the catalogue grows to
include every CJK ideograph by name.

**Accessibility.** The canvas is reachable and typable, and controls are
labelled, but panel focus order has not been audited and there is no
keyboard path to every control.
