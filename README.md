# Ascii Plates

An editor for unicode text art, built around one specific kind of picture:
the **plate** — a scene inside a ruled border, with a title above it and a
caption below, in the manner of a 16th or 17th century engraving.

It is not a general-purpose ascii editor. The constraints it holds to are
the ones that kind of work actually has:

- **A cell holds one grapheme, one foreground, one background.** True
  textmode throughout. Layers are transparent per cell rather than blended,
  and flattening always yields something a terminal could print.
- **Double-width is first-class, not an edge case.** Emoji, CJK and
  presentation selectors measure correctly, occupy two columns, are written
  and erased as a unit, and never end up half-drawn. A brush stroke steps by
  the character's width instead of smearing it.
- **The border and the title/caption are overlays, not art.** Adjusting the
  inset to eyeball the margin never disturbs what is underneath.

## Running it

```sh
npm install
npm run dev          # browser, http://localhost:5173
```

Desktop build:

```sh
npm run electron:start      # build and launch
npm run electron:pack       # package into release/
```

For desktop development, run `npm run dev` in one terminal and
`npm run electron:dev` in another.

## Checks

```sh
npm run check        # typecheck, lint, tests
npm test
npm run lint         # biome, covers formatting too
```

## Using it

Click a cell and type. Arrow keys move the cursor; the character you last
placed becomes the current one, so the brush is always loaded with it.

**Tools** — `T` type, `B` brush, `L` line, `G` fill, `E` erase, `S` select,
`Q` lasso, `I` dropper, `C` crop. Single letters work whenever the Type tool
is not active; `Ctrl`/`Cmd` + `1`–`9` always works, because in Type mode
every key is a character.

**Function keys** type whatever the active hotkey set binds them to — a
single character or a whole run. Shift-click a key to bind it to the current
character, alt-click to clear it. Sets are switchable, so a different cast of
characters can sit under the keys for each scene.

**Characters** are searchable by Unicode name, by alias, or by code point
(`U+2500`, `2500`). The catalogue is generated from the Unicode Character
Database; regenerate it with `npm run generate:characters`.

**Selections** come from the marquee or the lasso and behave the same way
afterwards. Drag inside one to move its contents; shift adds, alt subtracts.

**Masks** stencil a layer without erasing anything: make a selection, then
_From selection_ in the Layers panel. The mask can be inverted, turned off
and on, or read back out as a selection.

**Space** or the middle button pans. `Ctrl`/`Cmd` with the wheel — or a
trackpad pinch — zooms about the pointer.

## Files

`.plate` is versioned JSON with the three cell channels run-length encoded,
so an empty canvas is a single run and a diff stays readable. Plates also
export to plain text, to ANSI, and to PNG at up to 4× for print.

Dropping a file on the window opens it. Plain text comes in as characters;
anything carrying escape sequences is read as ANSI — colour, bold-as-bright,
cursor movement, and SAUCE metadata trimmed off the end — so existing art
opens coloured rather than full of literal escapes. Detection is by content,
not by extension.

## Layout

```
src/core/     the document model and every operation on it, framework-free
src/render/   canvas renderer, cell metrics, PNG export
src/state/    editor store and pointer gestures
src/ui/       React components
electron/     desktop main and preload processes
scripts/      the Unicode catalogue generator
```

`src/core` has no dependency on React or on the DOM, and neither does the
renderer — it draws through a narrow `Canvas2D` interface, which is what lets
the same code serve the screen and the PNG export, and lets the tests record
draw calls without a browser.
