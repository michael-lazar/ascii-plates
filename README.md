# [><((('>] Ascii Plates

A Unicode art editor for plain text and ANSI.

It is built around one kind of picture, the one it is named for: a **plate** in the sense of a 16th or 17th century engraving — a scene
inside a ruled border, with a title above it and a caption below.

It is not a general-purpose Unicode art editor. The constraints it holds to are
the ones that kind of work actually has:

- **A cell holds one grapheme, one foreground, one background.** True
  textmode throughout. The grapheme may be bold, italic, underlined or
  struck through -- the four styles a terminal has an attribute for, and
  no others. Layers are transparent per cell rather than blended, and
  flattening always yields something a terminal could print.
- **Double-width is first-class, not an edge case.** Emoji, CJK and
  presentation selectors measure correctly, occupy two columns, are written
  and erased as a unit, and never end up half-drawn. A brush stroke steps by
  the character's width instead of smearing it.
- **The sheet is a layer, and the frame sits on it.** The paper is the
  **Background**: a fixed layer under the art, with an eye in the Layers
  panel and its colors in the Colors panel. The **frame** -- the border,
  the margin around it, and the title and caption -- is set in the
  Document panel. Adjusting the margin to eyeball it never disturbs what
  is drawn. A drawing may break its own border and run out into the
  margin; _Mask the frame_ hides what is out there instead, without
  erasing it, so the frame reads as over the art. Hide the Background and
  the art and the frame stand on a checker, which is how you see what a
  layer has and has not painted -- and a PNG exported that way has a
  transparent background.
- **A picture is composed before it is drawn.** Splines are construction
  lines drawn over the artwork and never into it -- the arcs and thirds a
  scene is built on, which a grid of fifty columns cannot be sketched on
  in its own medium. They are saved with the document and never exported.
  A reference image is the same idea for a picture: a photograph or a
  sketch laid over the canvas to trace from, saved with the document and
  never exported.

## Running it

```sh
npm install
npm run dev          # browser, http://localhost:5173
```

Desktop build:

```sh
npm run electron:start      # build and launch
```

For desktop development, run `npm run dev` in one terminal and
`npm run electron:dev` in another.

## Documentation

- [User guide](docs/user-guide.md): the tools, panels, files and keys.
- [Development](docs/development.md): tests, packaging and the code's layout.
- [Roadmap](docs/roadmap.md): what is missing, what is deliberately out of
  scope, and the rough edges in what exists.
- [Changelog](CHANGELOG.md): what changed in each release.
- [Everything else](docs/README.md): style guides, design proposals and the
  record of what was built and why.

Found a bug? [Report an issue](https://github.com/michael-lazar/ascii-plates/issues/new),
or use Help ▸ Report an Issue in the app, which fills in the version.

## License

[Human Software License 1.0.0](LICENSE.md).
