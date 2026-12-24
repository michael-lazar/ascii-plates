# Splines — design and proposal

**Status: built.** This was the proposal; it was reviewed, the seven
questions in §13 were answered, and the tool exists. The answers, in
order: Spline; last but one in the toolbar; `N`; the selection is killed
like any other tool that does not use one; three presets; magenta while
the tool is in hand and grey while it is not, a hairline in both; and
rasterising stays a follow-up. Kept as the record of why the code looks
the way it does -- see [done.md](../done.md) for what was actually built.
The letter has since moved to `P`, the pen's letter in every vector
program, in the sweep over the hotkeys.

Since then splines have become **straight only**. The curve, its tension
presets and corner points described below are gone: a guide is the
polyline through its points, and a file that still carries a `tension`
or a corner flag opens with both ignored.

The ask, from TODO.md:

> Add a spline tool that allows adding drawing guides above the canvas
> that [can] be repositioned, curved, deleted, etc.

---

## 1. What this is for

A plate is composed before it is drawn. Classical plates are built on
arcs, diagonals and thirds — the sweep of a drapery fold, the curve a
row of figures stands along, the oval a vignette sits inside. On a grid
of 50×16 cells none of those can be sketched in the medium itself: by
the time you have placed enough glyphs to see the curve, you have
committed to it.

So: a layer of construction lines that sit **over** the artwork, are
**not** part of it, and never reach an export. You draw them, you push
them around until the shape is right, and then you place glyphs along
them by eye. They are the pencil under the ink.

This is the first half of the ROADMAP's "Guides and snapping" item. The
snapping half is deliberately left out of this change; see §12.

### What it is not

- Not a vector layer. A spline is never rasterised into cells by this
  change, and never exported. (Rasterising it later is cheap and
  tempting — see §12 — but it is a different feature with different
  questions, and shipping it together would make this one hard to judge.)
- Not an annotation system. No text, no arrows, no colour per guide.
  One kind of mark, drawn one way.
- Not a path tool with Bézier handles. See §4 for why.

---

## 2. The shape of the model

A **spline** is a short list of control points, a flag for whether the
path closes, and a single number saying how hard it curves. Nothing
else.

```ts
/** A control point, in fractional cell coordinates. */
export interface SplinePoint {
  x: number;
  y: number;
  /** A hard kink: the curve meets this point from both sides, bent. */
  corner: boolean;
}

export type SplineId = string;

export interface Spline {
  id: SplineId;
  points: SplinePoint[];
  /** The last point joins back to the first. */
  closed: boolean;
  /**
   * How far the curve leans away from the straight line between its
   * points: 0 is a polyline, 1 is a plain Catmull-Rom curve.
   */
  tension: number;
}
```

Three facts about that, each of which is a decision:

**Coordinates are fractional cells, not pixels.** A guide at `x = 12.5`
is down the middle of column 12 at any zoom, in any font, and still
means the same thing when the font size changes under it. Pixels would
not survive a zoom, and whole cells would make a small curve lumpy — the
whole point of a guide is that it is smoother than the grid it is drawn
over.

**Points may fall outside the plate.** An arc across a plate is a slice
of a circle much larger than it, and `shapes.ts` already takes that
position for the ellipse tool. Guide points are clamped to the same
`±512` cells of reach and not to the canvas, so a crop that moves the
origin does not destroy the curve that was built around it.

**The curve is derived, never stored.** `points` is the document;
everything drawn and everything hit-tested comes from one sampler, so
what you see is exactly what you can grab.

---

## 3. Where splines live

**In the document, on the plate**: `plate.splines: Spline[]`.

The alternative is preferences, alongside `showGrid`. That would be
wrong. A guide is a fact about one composition — the arc _this_ plate's
figures stand on — not a setting the application is in. Opening a plate
and finding the construction lines gone would be the same loss as
opening it in the wrong font, which the ROADMAP already names as the
most likely cause of real damage.

What _is_ a preference is whether they are shown: `prefs.showSplines`,
the way `showGrid` is.

---

## 3a. What the crop rework already settled

This was written before the crop tool became a standing frame, and that
change answers several of the mechanics here outright. Splines should
follow it rather than invent a second way of doing the same thing.

| Crop established      | Splines take                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/crop.ts`        | A DOM-free geometry module that knows nothing about the editor: measurement, hit-testing, and the rules for moving the thing about. `core/spline.ts` is the same shape. |
| `CropView`            | The four numbers the viewport and the metrics come to between them. Splines need exactly these, so it is worth promoting to a shared `gridView` rather than copied.     |
| `state.crop`          | A standing object drawn from state rather than from a drag -- "not a rectangle you get one attempt at". A spline is the same kind of thing, only there are several.     |
| `CropGrip`            | A press resolves to what it took hold of before anything moves. `SplineGrip` is `{ point: i }`, `"curve"` or `"new"`.                                                   |
| Pixel hit-testing     | Already argued, in those words: a handle is chrome, the same size at 25% as at 1200%, so the cell it sits on says nothing about whether the pointer is on it.           |
| `PointerInfo.metrics` | Nothing to add. The gesture layer already receives what it needs to work in pixels.                                                                                     |

---

## 4. The curve

### Catmull-Rom, not Bézier

Bézier handles are the right answer when you are drawing a shape to be
filled and need exact control of the outline. Here the curve is a
sighting line, drawn fast, adjusted by eye, and never printed. What
matters is that it goes **through** the points you put down — an
interpolating spline — so that placing a point is placing the curve.
With Bézier handles every point comes with two more things to drag and
a decision about whether they are mirrored.

So: **centripetal Catmull-Rom**, which interpolates its control points,
needs no handles, and — unlike uniform Catmull-Rom — does not form cusps
or loops when two points sit close together, which they will.

### Aspect correction is not optional

A cell is about half as wide as it is tall. A curve computed in cell
space and then stretched into pixel space is not the curve you drew:
the parameterisation is wrong, so the curvature piles up on the
horizontal runs. The fix is the one `shapes.ts` already uses for a
squared-off drag — do the geometry in a space where a unit is a unit:

```
x' = x * aspect        where aspect = cellWidth / cellHeight
y' = y
```

Knot spacing is `|ΔP'|^0.5` in that space, the cubic is evaluated there,
and the samples come back divided by `aspect`. Uniform Catmull-Rom would
be affine-invariant and could skip this; centripetal is not, and
centripetal is the one worth having.

### Tension and corners

`tension` scales the tangents: 0 gives the straight polyline through the
points, 1 gives the ordinary curve. Offered as three buttons rather than
a slider, the way `NIBS` offers five whole nibs rather than a shape
crossed with a size:

| Button   | tension | What it is for                     |
| -------- | ------- | ---------------------------------- |
| Straight | 0       | Thirds, diagonals, a straight edge |
| Gentle   | 0.5     | A long shallow sweep               |
| Smooth   | 1       | The default; an ordinary curve     |

A **corner** point is a kink. The implementation is to split the point
list into runs at every corner and spline each run on its own, with the
corner point belonging to both runs — about five lines, and it means an
L of one straight arm and one curved one is a single guide rather than
two.

### Sampling

One sampler, used for drawing and for hit-testing both, so the curve you
can grab is the curve you can see:

```ts
/** The curve as a polyline, in cell coordinates. */
export function samplePolyline(spline: Spline, aspect: number, perCell: number): Point[];
```

Samples per segment are taken from the segment's chord length in cells
times `perCell`, clamped to `[4, 64]`. The caller passes a `perCell`
derived from the zoom, so a curve does not go faceted when you zoom in
on it, and a guide that spans the plate is not sampled a thousand times
at 25%.

---

## 5. The tool

A new entry in `TOOLS`:

```ts
{ id: "spline", name: "Spline", key: "n",
  hint: "Click to place points; drag one to move it" }
```

### Where it sits in the toolbar

**Last but one, before Crop.** The first nine tools get a `Ctrl+digit`
accelerator and `types.ts` says plainly what that order means: "the
tools a drawing session lives in". Inserting the spline among the
drawing tools would push `select` out of the numbered set, which is a
worse trade than the spline going without a digit. It keeps `N`.

### Gestures

With no spline in hand:

| Gesture               | What happens                                   |
| --------------------- | ---------------------------------------------- |
| Press on empty canvas | Starts a new path at that point                |
| Press on a curve      | Selects that spline and begins moving it whole |
| Press on a point      | Selects it and begins dragging it              |
| Alt-press on a point  | Deletes that point                             |
| Alt-press on a curve  | Inserts a point there, and drags it            |
| Double-click a point  | Toggles corner / smooth                        |

While a path is being drawn:

| Gesture                  | What happens                                       |
| ------------------------ | -------------------------------------------------- |
| Press                    | Appends a point; dragging before release places it |
| Press on the first point | Closes the path and finishes it                    |
| Double-click, `Enter`    | Finishes the path                                  |
| `Esc`                    | Abandons it (changed after review)                 |
| `Backspace`              | Takes back the last point placed                   |

Three rules behind that table:

- **Press-and-drag always places and then adjusts.** Whether the point
  is new or already there, the pointer holds it until release. There is
  no separate "now move it" mode.
- **Alt is the structural modifier**, as it is in the selection tools,
  where it subtracts. Here it adds a point where there is none and takes
  one away where there is one.
- **Shift constrains a drag** to the point's own row or column. (Since
  changed: see below.)

Points are placed where the pointer is, to a fraction of a cell. Holding
the accel key (`Cmd`/`Ctrl`) snaps the point to the nearest cell centre,
for the cases where a guide really should be _on_ a column. (Since
removed.)

**Since built:** Shift snaps to multiples of 15 degrees on screen. A
point being placed snaps its angle from the point before; a point or a
guide being dragged moves at a 15-degree step from where it started. The
accel key no longer snaps to cell centres: a guide is for tracing and
sketching proportions, not for laying out cells.

### Keys

- `Delete` removes the selected point; with no point selected but a
  spline selected, removes the whole spline. Only while the Spline tool
  is active — everywhere else `Delete` keeps meaning what it means.
- `Escape` abandons a path in progress; otherwise deselects.
- `Enter` finishes a path in progress.

`useKeyboard.ts` handles all three today, so each grows a guard at the
top of its case rather than a new branch somewhere else.

---

## 6. Drawing them

Splines are **chrome**, so they go in `render/preview.ts` — the module
whose first line is "drawn after the scene... previews never touch the
plate" — and are called from `CanvasView` right after `renderScene`,
underneath the drag previews and the tool cursor.

That placement is what keeps them out of every export for free:
`render/png.ts` builds a `RenderScene` and never runs the preview layer,
so there is no flag to remember to turn off.

The marks:

- The curve: a 1px hairline in one colour. **Since changed:** it was
  first drawn over a 2px white underlay, the two-pass trick
  `drawSelection` uses; the underlay was dropped because its edge rippled
  out of step with the hairline's on shallow slopes and made the curve
  look bumpy.
- Points: 5px squares, hollow on an inactive spline, filled on the
  active one, filled-and-ringed on the selected point. A corner point
  draws as a diamond, so the flag is visible without selecting it.
- **Since built:** the guide whose line is under the pointer, or is
  being carried by it, is drawn 2px, and the pointer
  is the move pointer there (`canvasPointer`). A press takes the line
  from `SPLINE_CURVE_REACH` pixels off it, and a hairline gave no sign of
  that reach. While a path is being drawn nothing lights up but its first
  point, once a press there would close it.
- Points are drawn **only** while the Spline tool is active. Under every
  other tool a guide is just the curve, which is all you want to see
  while drawing along it.

New colours in `CHROME`:

```ts
spline: "rgba(224, 0, 160, 0.85)",   // magenta: unclaimed, reads over most art
splineAlt: "#ffffff",                 // the handles' hollow fill and the ring
```

Magenta because blue is the caret and the preview wash, black and white
are the marching ants, and grey is the border guide. A guide has to be
tellable from all four at a glance.

### The name collision

`prefs.showGuides` and `RenderScene.guideRect` already exist, and mean
the dashed rectangle showing where the border would be. Two different
things called "guides" in one app is how a codebase starts lying to you.

Recommendation: **the new thing is called a spline everywhere** — the
tool, the model, the field, `View ▸ Show Splines` — and the existing
border rectangle keeps "guide". It is the user's own word for the
feature, it is accurate, and it costs no rename of a persisted
preference key.

The alternative — call the new thing "guides" and rename the border
rectangle to "border outline" — reads slightly better in a menu and
would churn `showGuides` in stored preferences for no functional gain.
Flagged for a decision in §13.

---

## 7. Undo

Spline edits belong in the one undo stack. Nothing else would be
defensible: you will nudge a point, draw three glyphs along it, and
expect `Ctrl+Z` twice to put both back.

`history.ts` has two entry kinds — per-cell patches, and whole-plate
snapshots for structural changes. Neither fits well. A snapshot clones
every layer grid twice, which is right for a crop and wrong for dragging
a point around, which you will do constantly.

So a third kind, about twenty lines:

```ts
| { kind: "splines"; label: string; before: Spline[]; after: Spline[] }
```

Tiny — a handful of points each way — and `undo`/`redo` handle it by
returning the plate with `splines` replaced.

One entry per completed gesture, named for it: `Draw spline`,
`Move point`, `Add point`, `Delete point`, `Delete spline`, `Close
spline`, `Curve spline`.

### The draft

A path being drawn is **not** in `plate.splines`. It lives on the editor
state as a draft, the way `floating` holds cells that have been lifted
and not yet set down, and lands in the document as one entry when the
path is finished. Consequences, all of them good:

- Undo during drawing is not a per-click stutter.
- A draft of fewer than two points is discarded rather than committed.
- Placing points does not dirty the document until the path exists.

To abandon a path that has already been finished: undo once.

---

## 8. The file format

```json
"splines": [
  { "points": [[6, 3, 0], [18.5, 7.25, 0], [31, 4, 1]],
    "closed": false, "tension": 1 }
]
```

Points as `[x, y, corner]` triples rather than objects — a guide is a
dozen numbers and should read as a dozen numbers in a diff.

`FORMAT_VERSION` **stays at 1**. The reader is already defensive
field-by-field, so a file without `splines` loads with none, and the
version number exists to stop a _newer_ file opening in an older build.
Bumping it would make every file this build writes unopenable by the
last one, to protect a feature whose absence costs you some construction
lines. Noted as a conscious trade: open a new plate in an old build,
save it, and the guides are gone.

`clonePlate` deep-copies the list; `deserializeSpline` clamps every
coordinate to the same reach the tool does and drops a spline with fewer
than two points.

---

## 9. What the document operations do to them

- **Crop** translates every point by `-(rect.x, rect.y)`, so a guide
  stays where it was relative to the art. Points that fall outside are
  kept, not clamped — clamping would flatten the curve against the new
  edge, and off-plate points are legal anyway.
- **Resize** leaves them alone. Art anchors at the top-left and so do
  guides.
- **Clear margin** does not touch them. It is a broom for cells.
- **Flatten / export** never sees them.

---

## 10. Files

| File                                            | Change                                                                                                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/spline.ts`                            | **new.** Model, Catmull-Rom sampler, hit-test, insert/delete point. DOM-free, so it runs in the `unit` project.                              |
| `src/core/spline.test.ts`                       | **new.**                                                                                                                                     |
| `src/core/plate.ts`                             | `splines: Spline[]` on `Plate`; `createPlate`, `clonePlate`.                                                                                 |
| `src/core/format.ts`                            | Serialise and deserialise the list.                                                                                                          |
| `src/core/history.ts`                           | The `splines` entry kind, in `undo`/`redo`.                                                                                                  |
| `src/core/ops.ts`                               | Translate points on crop.                                                                                                                    |
| `src/state/types.ts`                            | `"spline"` in `ToolId` and `TOOLS`; three `DragState` variants; `draft` and `activeSpline` on `EditorState`; `showSplines` on `Preferences`. |
| `src/state/store.ts`                            | ~10 methods (§11), plus the `splines` commit helper.                                                                                         |
| `src/state/interactions.ts`                     | The gesture table in §5.                                                                                                                     |
| `src/state/persistence.ts`                      | `showSplines`, defaulting true.                                                                                                              |
| `src/render/metrics.ts`                         | Promote `CropView` to a shared `gridView`.                                                                                                   |
| `src/render/preview.ts`                         | `drawSplines`.                                                                                                                               |
| `src/render/renderer.ts`                        | Two `CHROME` colours.                                                                                                                        |
| `src/ui/CanvasView.tsx`                         | Call `drawSplines`; a crosshair cursor for the tool.                                                                                         |
| `src/ui/icons.tsx`                              | `TOOL_PIXELS.spline` — an S-curve with two nodes on it.                                                                                      |
| `src/ui/ToolOptions.tsx`                        | The Spline segment, and its `COMMANDS` entry.                                                                                                |
| `src/ui/MenuBar.tsx`                            | `View ▸ Show Splines`.                                                                                                                       |
| `src/ui/useKeyboard.ts`                         | Guards on `Delete`, `Enter`, `Escape`.                                                                                                       |
| `src/ui/ShortcutsDialog.tsx`                    | The new keys.                                                                                                                                |
| `README.md`, `TODO.md`, `docs/roadmap-deprecated.md`, `docs/done.md` | The usual.                                                                                                                                   |

Nothing above is a rewrite of anything. The largest single piece is
`core/spline.ts`, which is self-contained maths with no dependencies on
the editor at all.

### Store surface

```
addSplinePoint(at)        finishSpline()         cancelSpline()
moveSplinePoint(id, i, to)  insertSplinePoint(id, i, at)
deleteSplinePoint(id, i)  deleteSpline(id)       clearSplines()
setSplineTension(id, t)   setSplineClosed(id, c) toggleSplineCorner(id, i)
selectSpline(id, point)   toggleSplines()
```

### The options bar

Following its own rule — steady segments first, conditional ones trail:

```
SPLINE │ ☑ Show │ Delete │ Cancel  Finish │ Clear all
```

Three groups, each about one thing. `Delete` is the selected spline's,
enabled only once it is finished: while drawing, the Delete key takes
back the last point, and a button of the same name that threw the whole
path away said the opposite. `Cancel` and `Finish` are the spline being
drawn's, enabled only while drawing, as Esc and Enter are; `Finish`
waits for a second point (`draftCanFinish`). The button was built as
`Finish`, renamed `End spline` while it shared a group with `Delete`,
and went back to `Finish` once it stood beside `Cancel`. No group or
label changes with the state, only what is enabled. Neither wears the
default-button outline: that is a dialog's mark. `Clear all` wipes out every spline, so
it stands behind a rule of its own at the very end, never beside the
button you meant. (Curve and Path segments were planned here and are not
on the bar.)

---

## 11. Tests

| Where                         | What                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/spline.test.ts`         | Curve passes through its control points; closed paths wrap; corners kink; tension 0 is the polyline exactly; aspect correction changes the samples as expected; hit-test picks the nearest point over the nearest segment; insertion lands at the right index; a two-point spline degenerates to a line. |
| `core/format.test.ts`         | Round-trip; a file with no `splines`; malformed points dropped; coordinates clamped.                                                                                                                                                                                                                     |
| `core/history.test.ts`        | Undo and redo of a `splines` entry; interleaved with cell edits.                                                                                                                                                                                                                                         |
| `core/ops.test.ts`            | Crop translates points; resize does not.                                                                                                                                                                                                                                                                 |
| `state/interactions.test.ts`  | Every row of the gesture table in §5.                                                                                                                                                                                                                                                                    |
| `render/renderer.test.ts`     | `drawSplines` against the stub context: the hairline goes down twice, points only while the tool is active.                                                                                                                                                                                              |
| `ui/ToolOptions.dom.test.tsx` | The segment appears, disables, and drives the store.                                                                                                                                                                                                                                                     |
| `e2e/smoke.spec.ts`           | Draw a guide, drag a point, export a PNG, confirm the export is unchanged by the guide's presence.                                                                                                                                                                                                       |

That last one is the test that matters most, because "never reaches the
export" is the promise the whole feature rests on.

---

## 12. Deliberately left out

**Snapping.** The obvious next thing: the brush stepping onto the
nearest point of a guide as you drag along it. It is a real feature with
real questions — what it snaps (the cell, the glyph's centre, the nib),
how you turn it off mid-stroke, what happens where two guides cross —
and bolting it on here would double the size of a change that is
otherwise easy to judge. The sampler this builds is exactly what it
would need.

**Stroking a guide with the current brush.** "Draw the curve for me" —
one command, and `core/paint.ts`'s `paintRun` already takes a list of
points in row-major order, which is nearly what the sampler produces.
Perhaps forty lines. Left out on purpose, because the moment a guide can
become art, every other decision here is up for renegotiation: whether
guides belong to a layer, whether they want a colour, whether they
should be exported after all. Worth doing next, separately.

**A Splines panel** listing the guides with per-guide visibility and
locking. Not until there are enough guides on a plate to lose one.

**Importing a guide from a selection**, or from the border rectangle.
Easy, speculative, and nobody has wanted it yet.

---

## 13. Questions for you

1. **Name.** "Spline" throughout, as recommended in §6 — or call these
   "guides" and rename the border rectangle to something else? The
   second reads better in the View menu and costs a preferences key.
2. **Toolbar position.** Last but one, no `Ctrl+digit`, keeping the nine
   numbered tools as they are — or is the spline something a drawing
   session lives in enough to displace `select` from the numbers?
3. **`N` for the letter.** Free, mnemonic for "node", unclaimed by
   anything. Happy with it?
4. **Does a selection survive picking up the Spline tool?** _(Answered:
   no -- it is killed, like every other tool that does not use one.)_
   `types.ts`
   says a selection dies under any tool that is not Select, Lasso or
   Pan, because leaving the ants crawling promises that the next thing
   drawn will be about that rectangle. The Spline tool draws no cells
   at all, so it makes no such promise — I would add it to
   `keepsSelection`, but it is a judgement call against a rule you
   wrote deliberately.
5. **Three curve presets, or a tension number?** Presets follow the nib
   precedent; a number is more honest about what it is.
6. **Magenta.** _(Answered: magenta while the tool is active, grey while
   it is not, and a hairline in both.)_ It is the only strong colour not
   already spoken for, but
   it is loud over a monochrome plate. Grey — the border guide's colour,
   at a different dash — would be quieter and harder to pick out.
7. **Rasterising.** §12 parks "stroke along this guide" as a follow-up.
   If you want it in this change instead, say so now: it changes whether
   guides should carry a colour and whether they belong to a layer, and
   both are much cheaper to decide before the model is written than
   after.

---

## 14. Order of work

Each step is committable on its own and leaves the app working.

1. `core/spline.ts` and its tests. No UI, no state — the maths stands up
   or it does not.
2. The document: `plate.splines`, cloning, the format, crop, and the
   history entry kind. Still nothing on screen, but a plate can now hold
   and carry guides.
3. Drawing: `drawSplines`, the `CHROME` colours, `showSplines` and the
   View menu item. Guides written by a test fixture become visible.
4. The tool: the `ToolId`, the icon, `PointerInfo`'s cell size, the
   gestures, the store methods, the keys. The feature works.
5. The options bar, the shortcuts dialog, the status-bar hint.
6. README, ROADMAP (strike the first half of "Guides and snapping"),
   TODO → DONE.
