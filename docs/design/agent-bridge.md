# Agent bridge — design and proposal

**Status: built.** This was the proposal, written after comparing four
ways to control the running app from a Claude Code terminal. The
comparison, with diagrams, is at
https://claude.ai/artifact/7wfqUtrWWjbvaYVRZcmj4U. The three questions in
section 10 were answered as suggested: one undo step a run, `plates`
fails when the app is not running, and the agent functions were built
in the order use asked for them. Kept as the record of why the code
looks the way it does. How to work on it is in
[development.md](../development.md), and what Claude is told is in
`.claude/skills/ascii-plates/SKILL.md`.

What was built differently from what is below:

- **The page is asked, and has no channel of its own.** The main process
  runs one line of script in the window, a call to
  `window.__asciiPlatesAgent.request`. The preload bridge gained only the
  Settings switch.
- **A script's names are live.** `plate` is the plate after the script's
  own last change, which a script handed its names once could not have.
- **A script that throws changes nothing.** Its steps are undone and
  dropped, and preferences it changed are put back.
- **`--file` keeps a `.bak`.** There is no Undo for a file on disk, so a
  run that rewrites one leaves the file as it was beside it.
- **Character search is by name only.** Searching by shape needs a
  sketch, which a terminal has no way to give.
- **`changed` compares against reads, not a log.** The canvas is kept at
  each revision the agent read, and `changed --since` compares with that.
- **The reply to a run says what it did**: how many cells changed and
  where, which layers came and went, which preferences changed, and
  whether a selection clipped it.
- **Windows is not tested.** The named pipe is written and has not been
  run.

The scripts below are sketches from before the code existed. The real
ones are the recipes beside the skill.

The ask:

> I am interested in being able to control my art application from
> claude code via a skill. I might have a window open and be editing a
> file. I might open a separate claude code terminal and run a skill. I
> might say something like "Add a dithering pattern to the bottom half
> of this picture", or "Create a new color palette based on this...",
> or "Fill in the spline area with braille characters." The agent would
> need to read all of the state of the GUI, including layers, themes,
> settings, etc. And be able to control basically everything including
> brush strokes, layers, hotkeys, etc.

---

## 1. What this is

A plate is open in a window. In a terminal beside it you tell Claude
what you want, and the change appears on the canvas as a step you can
undo.

Three pieces make that happen:

- The app opens a **local socket** and answers requests on it.
- A small command line tool, **`plates`**, sends those requests.
- A **skill** teaches Claude the cell model and how to use the tool.

Reads are a few fixed commands. Writes are short scripts that run inside
the window against the editor's own store.

### What it is not

- **Not a feature of the app's UI.** Nothing here gets a button, apart
  from a switch in Settings and a mark in the status bar.
- **Not a way to add effects to the app.** Dithering and generated
  effects stay out of the app (the reasons are in
  [roadmap-deprecated.md](../roadmap-deprecated.md) §"out of scope"). The
  bridge is how to have them without the app taking them on, and it
  keeps what it makes on its own layers (section 6).
- **Not a stable interface.** Scripts call store methods by name. That
  is acceptable because the skill lives in this repository and changes
  with the store.

## 2. What the code already settles

Four things about how the app is built make this small.

- **One store holds everything.** Plate, layers, selection, tool, brush,
  palette, themes, hotkey sets, panel layout and view switches are all
  in `EditorState` (`src/state/types.ts`). The menu and the keyboard
  call the same `EditorStore` methods a bridge would, and there are
  about 190 of them.
- **The model runs without a window.** `src/core` has no React or DOM in
  it. The same code runs in the window, in the tests and in plain node.
- **Edits are already labelled steps.** `store.edit(label, run)` opens a
  transaction, runs a function and commits one named undo step. Writes
  through the paint context respect locked layers, masks and the
  selection.
- **The canvas is text.** A cell is one grapheme, a foreground, a
  background and attributes. Claude can read the picture as rows of
  characters, with no screenshot needed to know what is where.

Two things work against it. Each window is its own page with its own
store, so something has to choose which window a request is for. And the
preload bridge is deliberately narrow, so a control channel is a new,
deliberate opening in it.

## 3. The four ways in, and why this one

| | A. File on disk | B. Drive the GUI | C. Typed commands | D. Script bridge |
|---|---|---|---|---|
| Sees unsaved work, selection, tool | No | Partly | Yes | Yes |
| A change is one undo step | No, a reload drops history | One per gesture | Yes | Yes |
| Reach | The document only | Everything visible, slowly | What has been wrapped | The whole store and core |
| Code added to the app | A file watcher | A launch flag | Socket, plus a handler and schema per command | Socket and one handler |
| Cost of each new feature | None | None, until a selector breaks | A command, a schema, docs | None |
| What breaks it | Unsaved changes in the window | A renamed label | Little | A renamed store method |
| Works with the app closed | Yes | No | No | No |

- **A** has Claude edit the saved `.plate` with a node script while the
  app watches the file. It sees only what is saved, and cannot reach
  themes, hotkeys or settings, which are not in the file.
- **B** attaches the way the end-to-end tests do and clicks and types.
  It is seconds per action, so a dither is out of reach, and the canvas
  is not in the DOM to be read.
- **C** is a fixed list of operations with schemas, usually an MCP
  server. "Control basically everything" means wrapping 190 methods and
  then each new feature again.
- **D** is chosen. It reaches the whole editor through one handler, and
  a script can loop, compute and borrow the app's own maths in one round
  trip.

C and D share the hard part: the socket, choosing a window, and the
handoff from the main process to the page. They differ only in what is
sent. Commands that prove useful can be pinned as typed ones on the same
socket later.

A skill and a command line tool were chosen over an MCP server because a
skill costs nothing until it is called, and a script is easier to pass
as a file than as a JSON argument. An MCP server becomes worth it for
the Claude desktop app, which has no shell.

## 4. The pieces

```
┌─ Claude Code terminal ─┐          ┌─ Ascii Plates ──────────────────────┐
│                        │          │  main process                       │
│  skill  SKILL.md       │          │  ┌───────────────┐                  │
│         recipes/*.ts   │  socket  │  │ control.sock  │                  │
│  plates state          ├──────────┤  │ window router │                  │
│  plates view           │          │  └───┬───────┬───┘                  │
│  plates run dither.js  │          │      │  IPC  │                      │
└────────────────────────┘          │  ┌───┴────┐ ┌┴───────┐              │
                                    │  │ neon   │ │Untitled│  one store   │
                                    │  │ .plate │ │        │  per window  │
                                    │  └────────┘ └────────┘              │
                                    └─────────────────────────────────────┘
```

**In the main process.** A Unix socket in the app's data folder (a named
pipe on Windows), readable only by the user. It keeps track of which
window was focused last and forwards each request there, or to a window
named by file.

**In each window.** One new channel through the preload bridge and one
module that answers it: serialize state, render a view, or run a script
with `store`, `plate` and `core` in scope and return what it returns.

**The `plates` tool.** A node script with no dependencies. It prints
JSON or text, and exits non-zero with the exception's message when a
script throws.

```
plates windows                    the open documents, and which is in front
plates state                      everything but the cells, as JSON
plates view [--layer] [--rect]    the picture as rows of text
plates png  [--editor] [--rect]   the picture as an image
plates run script.js --label ...  run a script as one undo step
plates undo [--to checkpoint]
plates --file art.plate ...       the same, on a plate that is not open
```

**The skill.** A `SKILL.md` that explains cells, palette slots, layers
and masks, lists the commands, and points at the store's type
definitions. Beside it, a folder of worked recipes. It lives in this
repository; link it into `~/.claude/skills` to use it from a terminal
opened anywhere.

## 5. Reading and writing

### Three ways to read

- **State as JSON.** Everything in `EditorState` except the cell grids:
  size, the layer list with visibility, locks and masks, the active
  layer, selection, tool, brush, palette, swatches, guides, frame, font,
  preferences, and the revision number.
- **The picture as text.** The composited plate, one layer, or a
  rectangle of either, as rows of characters. Colours and attributes
  come as parallel rows only when asked, since they triple the size.
- **The picture as a PNG.** Rendered by the export code and read back as
  an image. This is how Claude checks what text cannot show: how the
  font draws a glyph, whether the colours work together.

### Three ways to write

- **Cells in a transaction.** The script paints through `core` inside
  one `edit`. Thousands of cells are one undo step named for the
  instruction.
- **Store methods.** `addLayer`, `setPaletteColor`, `bindHotkey`,
  `setTool`, `setSelection` and the rest, exactly as the menus call
  them.
- **Replayed gestures.** For a real brush stroke with the current nib,
  the script feeds points to the pointer handlers in
  `src/state/interactions.ts`, which is what the canvas does with a
  mouse.

### The three examples

"Add a dithering pattern to the bottom half of this picture." Claude
reads the size and the lower half as text, then runs a loop over those
rows.

```js
// plates run --label "Dither bottom half"
const ramp = [" ", "░", "▒", "▓"];
const bayer = [[0, 2], [3, 1]];
const top = plate.height >> 1;
edit((tx, ctx) => {
  for (let y = top; y < plate.height; y++) {
    const depth = (y - top) / (plate.height - top);
    for (let x = 0; x < plate.width; x++) {
      const level = Math.floor(depth * 3 + bayer[y % 2][x % 2] / 4);
      core.paintCell(tx, ctx, x, y, { ...brush, char: ramp[level] });
    }
  }
});
```

"Create a new color palette based on this..." No canvas reading at all.
Claude reads the sixteen colours from the state, works out new ones, and
sets the slots. Each `setPaletteColor` is its own undo step today, which
is what `group` is for.

```js
// plates run --label "Palette: harbor at dusk"
const next = ["#14161f", "#b4534b", "#5f8f6b", "#c9a45c" /* ...twelve more */];
group(() => {
  next.forEach((hex, slot) => store.setPaletteColor(slot, hex));
});
```

"Fill in the spline area with braille characters." Claude finds the
closed guide in the state. The script asks the app's own
`splinePolyline` for the outline and tests each braille dot, two across
and four down in every cell, against it.

```js
// plates run --label "Braille fill"
const guide = plate.splines.find(core.isClosed);
const outline = core.splinePolyline(guide);
const DOT = [[1, 8], [2, 16], [4, 32], [64, 128]];
edit((tx, ctx) => {
  for (let y = 0; y < plate.height; y++)
    for (let x = 0; x < plate.width; x++) {
      let bits = 0;
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 2; c++)
          if (inside(outline, x + (c + 0.5) / 2, y + (r + 0.5) / 4)) bits |= DOT[r][c];
      if (bits) core.paintCell(tx, ctx, x, y, { ...brush, char: String.fromCharCode(0x2800 + bits) });
    }
});
```

## 6. How it behaves

**Layers.** Claude creates, names, reorders and merges layers itself. By
default it splits its work: a new layer for each instruction, or several
when the work has parts ("sky", "shading"). It paints there without
changing the active layer. Told "on this layer", it works in place.
Either way the result is one undo step.

**Full control, with a guard.** Claude may touch everything. What
differs is how much care each kind of change gets. The bridge enforces
it, so it does not depend on Claude remembering an instruction.

| Kind of change | Examples | What the bridge does |
|---|---|---|
| Undoable | Cells, layers, masks, the plate's palette, guides, frame, font, canvas size | Runs it as one named step. |
| Restorable | Saved themes, hotkey sets, settings, panel layout | Keeps a copy of the preferences before the first such change in a run, and reports what changed. `plates prefs restore` puts them back. |
| Lost for good | Writing over a file on disk, replacing a document that has unsaved changes (New, Open, Revert), closing a window | Refuses, and says what would be lost. Runs only with `--allow-destructive`, which the skill tells Claude to use only after asking. |

The third row can be backed by Claude Code itself: allow `plates run` in
the permissions and leave `plates run --allow-destructive` to prompt.
The confirmation is then Claude Code's own, and not Claude's word that
it asked.

**Who it is for.** One person, for now. The skill reads the store's
types directly, so no stable interface is needed. Shipping it later gets
its own install instructions.

**The file route.** `plates --file art.plate run script.js` builds a
store around the file in node, as the store's own tests do, and runs the
same scripts. Two limits: saved themes and hotkey sets live in the app's
storage, so they are not there; and if that file is open in the running
app, the tool sends the request to the window instead of writing behind
it.

## 7. Built for the agent

A person has eyes and a pointer. Claude has neither, so some things the
UI never needed are worth building for it. Most are thin wrappers over
code that exists.

### Seeing

- **Rows with rulers.** `view` prints column and row numbers and marks
  the second cell of a wide character. Models miscount columns in a long
  row, and an emoji or CJK character takes two cells. Without this,
  off-by-one placement will be the most common mistake.
- **The editor's view, not the export.** A PNG with the guides, the
  reference image, the selection and a labelled grid drawn in. The
  export leaves guides and the reference out on purpose, but "fill the
  spline area" and anything traced need them visible.
- **The reference image.** Its bytes and where it sits in cell
  coordinates.
- **Find cells.** Every cell matching a character, foreground,
  background or attribute, on one layer or the composite, as coordinates
  and bounding boxes. This is the matching behind the parked Select
  Similar issue, so it is worth writing once in `src/core` for both.
- **What changed since.** Given a revision number, the rows and
  rectangle that differ now, so Claude re-reads only what was touched.
- **What the font can draw.** Whether the plate's font has a glyph for a
  character, how many cells it takes, and where its ink sits in them,
  measured from the canvas's own drawing (`plates glyphs`, `--bitmap`).
- **Character search.** Character Lookup's index from the terminal: find
  characters by name, or list a whole block or picker category and draw
  it as a labelled sheet in the plate's font (`plates chars --block`).

### Acting

- **Grouped steps.** `group(label, fn)` folds any number of store
  actions into one undo step. History needs a new entry kind that holds
  several others and undoes them in reverse.
- **Paint on any layer.** The paint context already takes a layer id, so
  a script can draw on a layer without making it the active one. A
  `layer("Dither")` helper finds or creates one by name.
- **Dry run.** Run a script against a copy of the plate and return how
  many cells would change, their bounding box and the result as text.
  Nothing lands.
- **Checkpoints.** Mark the history before an instruction, and
  `undo --to` the mark afterwards. One instruction may take several
  runs, and "undo everything you just did" should be one request.
- **Selections and masks from cells.** Set the selection or a layer's
  mask from any list of cells. A mask can only be made from a selection
  in the UI today.
- **Save, export and open without dialogs.** A native dialog blocks the
  main process until someone clicks it, which `e2e/app.ts` already has
  to work around.

### Talking back

- **Show where.** Scroll the changed region into view and outline it for
  a moment. The store's view request can already reveal a rectangle; the
  outline is new.
- **Named history.** Steps from the bridge carry a prefix, so the Edit
  menu reads "Undo Claude: Dither bottom half".
- **What "this" means.** A rule in the skill, not code: "this" or "here"
  is the selection first, then the cursor, then the active layer.

## 8. The hard parts

- **Which window.** Default to the window focused last, and have every
  reply name the document it acted on. The skill tells Claude to say
  which plate it is about to change when more than one is open.
- **A gesture in progress.** A script runs to completion in one tick of
  the page, so it cannot interleave with a stroke. If a drag is in
  progress when the request arrives, the bridge refuses while
  `state.drag` is set and the tool retries.
- **Stale reads.** Claude reads, thinks, then writes. If something was
  drawn in between, its script is working from an old picture. The state
  carries a `revision` counter, so `run --if-revision N` can fail
  cleanly and make Claude look again.
- **Things not in the store.** Open dialogs, a panel's scroll position
  and the Character Lookup query are held by React components. The
  fallback is to send the command strings the native menu sends, or a
  key press. Expect a short list of things to move into the store as
  they are met.
- **The skill drifting.** Recipes name store methods, and methods get
  renamed. Keep the recipes as `.ts` files that `npm run typecheck`
  covers, so a rename fails the build.
- **What a script can do.** The page has no Node, but it can save a
  plate to a path it names without a dialog, and it holds the themes and
  preferences. Anything that can reach the socket gets that. The socket
  is readable by the user only, off until switched on in Settings, and
  the status bar shows when something is connected.
- **The web build.** A browser tab cannot open a socket for a terminal
  to find. The bridge is desktop only.

## 9. Order of work

1. **Read-only bridge.** Socket, window routing, `windows`, `state`,
   `view` with rulers, `png`, and a skill that only looks. This proves
   the plumbing, and is enough to ask for a critique of a plate.
2. **Scripts.** `run` with one undo step per call, grouped steps,
   painting on any layer, the revision check, the refusal mid-drag, and
   the guard on changes that cannot be undone. The three examples work
   here. This is the bulk of the value.
3. **Agent functions, gestures and commands.** Dry run, checkpoints,
   find cells, the editor's-view PNG and the rest of section 7, in the
   order real use asks for them. Then replayed strokes, menu commands
   and key presses.
4. **Hardening and the file route.** The Settings switch, the status bar
   mark, typechecked recipes, an end-to-end spec that drives the app
   through `plates`, and `--file`.

Stages 1 and 2 are a few hundred lines each, most of it in the main
process and the tool. The larger continuing effort is the skill:
recipes and guidance get better only by using it on real plates and
writing down what went wrong.

## 10. Open questions

1. **One undo step per run, or per instruction?** Per run is simpler and
   checkpoints cover the rest. Per instruction is tidier in the Edit
   menu but has to cope with drawing between Claude's runs. I would
   start with per run.
2. **Does `plates` start the app?** If nothing is running, it can fail
   with a clear message or launch the app and wait for a window. I would
   fail for now.
3. **Which agent functions come first?** Rulers on `view` and painting
   on any layer are needed from the start. The others are best ordered
   by what goes wrong in real use.
