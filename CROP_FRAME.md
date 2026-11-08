# The crop frame

A proposal for turning the crop tool into a frame you can take hold of,
rather than a rectangle you get one attempt at. Written to be read before
anything is built; once it is built this becomes an entry in
[DONE.md](DONE.md) and the file goes away.

---

## What is there now

Picking up Crop and dragging lays down a dashed rectangle. Release leaves
it standing. Enter, or Apply on the options bar, cuts the plate to it.
Escape or a click drops it.

Four things are wrong with that, and they are all the same thing:

**The rectangle is a drag.** It lives in `state.drag` as
`{ kind: "crop", from, to }`, which is the slot every other gesture in
the editor also writes to. `drag` means "a gesture is under way" --
`cancelDrag` clears it, previews switch on it, a pan writes over it. A
pending crop is not a gesture under way; it is a decision waiting to be
confirmed, and it is kept in the one field that nothing else is allowed
to leave anything in.

**You get one attempt.** There is no way to adjust a rectangle once it is
down. A frame one column out has to be thrown away and dragged again,
and dragged from a corner you must now hit exactly, since the second
attempt has no more help than the first.

**It only ever shrinks.** The drag is clamped to the plate, so the tool
cannot do the other half of the job -- giving yourself another ten
columns to draw into. That lives in the Plate panel's two number fields,
anchored top-left, with no way to add room on the left or the top at all.

**Nothing is drawn but a dashed box.** No handles, so nothing says the
rectangle can be touched. No wash over what is about to be lost, so the
box is a line rather than a picture of the result. No readout of the size
it would leave behind.

---

## The proposal

Choosing the Crop tool arms a **frame**, which starts as the whole
canvas. The frame has eight handles -- four corners, four edges -- and is
dragged by them. Dragging a handle inwards cuts; dragging it outwards
adds blank cells on that side. Dragging inside the frame moves it whole.
Apply commits one history step; Escape puts the frame back around the
whole canvas; changing tools drops it.

That is the user's sentence -- drag the corners of the canvas to resize,
then apply -- taken literally, with the one extension that falls out of
it for free: if a corner can be dragged, it can be dragged either way,
and the tool becomes the canvas-size tool rather than only the trimming
half of one.

### The gesture, in full

| Press | Does |
| --- | --- |
| On a corner handle | Moves both edges that meet there |
| On an edge handle | Moves that edge |
| Inside the frame | Moves the frame whole, size unchanged |
| Outside the frame | Drags out a new frame from scratch, as today |
| Double-click inside | Applies |

- Dragging an edge past its opposite flips the frame rather than
  collapsing it, the way a marquee dragged up and left still describes a
  rectangle. The handle under the hand stays under the hand.
- Shift on a corner holds the frame's proportion, taking cell aspect into
  account, the way shift already squares a box drag on screen rather than
  in cells.
- The frame is clamped to `MIN_DIMENSION`..`MAX_DIMENSION` (1..1000) on
  each axis, and nothing else. There is no clamp to the plate, because
  going outside it is the point.
- Apply does nothing, and is disabled, when the frame is exactly the
  canvas. Without that guard, arming the tool and pressing Enter would
  push an undo step that changes nothing.

### Why the frame starts as the whole canvas

Because the handles then sit on the canvas edge, which is where the
sentence says they are. It also gives the tool something to say the
moment it is chosen -- eight marks on the corners of the sheet, which is
the whole of the affordance -- instead of an empty mode waiting for a
drag it never advertised. The old drag-a-fresh-rectangle gesture is kept
for anyone with the habit, on a press outside the frame.

---

## Decisions worth your attention

These are the ones where I have picked an answer and would rather you saw
it than discovered it.

**1. Outward dragging extends the canvas.** `cropPlate` already supports
this without a line of change: `copyRegion` leaves anything outside the
source grid blank, and the border-inset arithmetic already handles a
rectangle that starts at a negative coordinate -- the margins grow with
the sheet. So "extend" is not new machinery, it is a clamp being removed.

**2. The tool keeps the name Crop.** It will do more than crop, and
"Crop" is what the toolbar, the C key, the menu item and the printer's
corner-mark icon all say. _Canvas_ or _Frame_ would be more accurate and
would cost a rename across all four plus the README. My preference is to
leave it -- a crop tool that can also let the sheet out is a smaller
surprise than a tool with no name anyone recognises -- but it is your
call, and it is cheapest to make now.

**3. Extending a masked layer should open the new ground, not stencil it
off.** `cropMask` builds a zero-filled array and copies what overlaps, so
today every cell outside the old grid comes out `0`, which means hidden.
Paint the new strip and nothing appears, with nothing on screen saying
why. A mask is a decision taken about the art that was there; land added
beside it was never part of that decision. So cells outside the old grid
should come out `1`. This is a real behaviour change inside `cropPlate`,
not part of the UI, and it only shows up once extending is possible --
which is why it has gone unnoticed.

**4. The frame is not in history and is not saved.** It is transient, like
a selection: dropped on a tool change, on opening a document, on
applying. Undo undoes the crop, not the framing.

**5. Keyboard reach is Enter and Escape, and nothing more.** Arrow keys
keep moving the cursor. Nudging an edge by key would want a notion of
which edge is "current", which is a selected-handle mode the tool does
not otherwise need. The keyboard path to an exact size stays the Plate
panel's number fields, which already exist and already work.

---

## How it is built

### State

The pending frame comes off `drag` and gets a field of its own:

```ts
// EditorState
/** The crop tool's standing rectangle, or null when the tool is not armed. */
crop: Rect | null;
```

`drag` keeps a crop variant, but now it means what every other variant
means -- a gesture in progress -- and carries which handle is in hand:

```ts
| {
    kind: "crop";
    handle: CropHandle;        // "nw" | "n" | ... | "move" | "new"
    /** The frame as it was when the press landed. */
    origin: Rect;
    /** The cell the press landed on, so the drag is a delta. */
    from: Point;
  }
```

Worked as a delta from `origin` rather than from the live frame, so a
drag that reverses lands back exactly where it started -- the same reason
a pan carries the viewport it began with.

### Geometry: a new `src/core/crop.ts`

Pure functions, no DOM, tested on their own:

- `CROP_HANDLES` and the `CropHandle` type.
- `cropHandleAt(rect, px, py, metrics, viewport): CropHandle | null` --
  corners first, then edges, then the interior. Hit-tested in **pixels**,
  not cells, because a handle is chrome: it is the same size at 25% zoom
  as at 1200%, where one cell is forty pixels across.
- `moveCropHandle(origin, handle, dx, dy): Rect` -- in cells, with the
  flip, the proportion lock and the dimension clamps.
- `cropFrame(plate): Rect` -- the whole canvas, which is where a frame
  starts and what Escape returns it to.

Hit-testing in pixels means `PointerInfo` has to carry the cell metrics.
It already carries `px`, `py` and `cellAspect`, and `cellAspect` is
`metrics.cellWidth / metrics.cellHeight` -- so the honest change is to
carry `metrics: CellMetrics` and derive the aspect from it at the one
place that squares a shape drag. One field in, one field out, and the
test helper `at()` gains a default.

### Drawing: `drawCropFrame` in `preview.ts`

Drawn after the scene, like every other preview, and never touching the
plate:

- A scrim over everything inside the current canvas and outside the
  frame: these are the cells that go. Dark and translucent, so the art
  under it is still legible enough to judge the cut by.
- The frame outline, solid rather than dashed. A dashed box is the
  vocabulary of a gesture in flight; this is a standing object.
- Eight handles, filled, with a contrasting edge so they read over
  artwork of any colour -- the same problem `CHROME.inverse` already
  solves for the shape previews.
- No scrim on the part of the frame that is outside the canvas: it is
  backdrop grey already, and the outline around it is what says the sheet
  will reach there.

The pointer's cursor (`nwse-resize` and friends) is set imperatively on
the canvas element from `CanvasView`'s pointer-move handler. Routing a
hovered-handle through the store would re-render the tree on every pixel
of mouse movement, for a CSS property.

### The rest

- `commitCrop` reads `state.crop`, checks it is not the whole plate, and
  calls `store.crop(rect)`. Everything that calls it -- Enter, the Apply
  button, the Edit menu, the desktop menu -- keeps working unchanged.
- `setTool` clears `crop` when leaving the tool and sets it to the whole
  canvas when entering. `store.crop()` resets the frame to the new
  canvas, so the tool is immediately armed again on the result.
- The options bar gains **Reset** beside **Apply**. `Apply` is enabled
  when the frame differs from the canvas; `Reset` when the same. The
  `enabled` predicate's `Pick<EditorState, ...>` grows a `crop`.
- The status bar's selection cell reports `crop 40 × 20` while the tool
  is armed, in the place it reports `sel ...` for a marquee -- for the
  same reason, which is that the size is the thing being decided. Its
  pinned width is taken from the larger of the plate and the frame, since
  a frame can now be bigger than the plate it is on.
- `TOOLS`' hint for crop changes from "Drag a box, then Enter to crop" to
  something like "Drag the edges, then Enter to apply", and the README's
  shortcut line and ShortcutsDialog's Enter entry follow.

### Files touched

| File | Change |
| --- | --- |
| `src/core/crop.ts` | New. Handles, hit-testing, resize arithmetic. |
| `src/core/ops.ts` | `cropMask` opens cells outside the old grid. |
| `src/state/types.ts` | `crop` on state, new crop `DragState`, tool hint. |
| `src/state/interactions.ts` | The gesture; `PointerInfo.metrics`; `commitCrop`. |
| `src/state/store.ts` | Arm and drop the frame; reset it after a crop. |
| `src/render/preview.ts` | `drawCropFrame`, replacing the crop drag case. |
| `src/ui/CanvasView.tsx` | Call it; set the resize cursor. |
| `src/ui/ToolOptions.tsx` | Reset; new enablement. |
| `src/ui/StatusBar.tsx` | The crop readout. |
| `src/ui/MenuBar.tsx`, `useDesktopMenu.ts` | Enablement reads `crop`. |
| `README.md`, `ShortcutsDialog.tsx` | Wording. |

### Tests

- `src/core/crop.test.ts` -- new, and the bulk of it: every handle moves
  the edges it should, flipping past the opposite edge, the clamps at 1
  and 1000, proportion lock, hit-test precedence and slop at both ends of
  the zoom range.
- `src/core/ops.test.ts` -- a crop rectangle that starts outside the plate
  grows it and leaves the new cells blank; the border inset follows; a
  masked layer's new ground is open.
- `src/state/interactions.test.ts` -- the existing `describe("crop tool")`
  block is rewritten: arming, each press target, a drag that reverses,
  apply, reset, and the frame surviving a pan.
- `ToolOptions`, `useKeyboard`, `MenuBar` -- enablement and Enter against
  `state.crop` instead of `state.drag`.
- `e2e/smoke.spec.ts` -- drag a corner, apply, assert the status bar's
  canvas size changed. The one check that the whole chain is wired.

---

## Out of scope

Deliberately, and worth saying so:

- **No numeric fields for the frame on the options bar.** The Plate panel
  has them for the canvas, the bar is one line tall, and a frame is a
  thing you judge by eye.
- **No aspect-ratio presets.** This is a plate editor, not a photo
  cropper; there is no 16:9 anything here.
- **No rule-of-thirds overlay.** Same reason.
- **Crop to Selection and Crop to Border stay menu items.** They are one
  shot each and take no framing.

---

## To answer before I start

1. Crop that also extends -- yes, or keep the tool to trimming only?
2. Keep the name Crop, or rename to Canvas?
3. The mask fix in decision 3: in this change, or split out as its own?
