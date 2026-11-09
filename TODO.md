# To do

Current work. Add items here; what is parked waits under "Not yet but
likely next", and what is finished moves to [DONE.md](DONE.md).

Always commit changes as you go.

## Open

- With the crop tool, if I click outside of the selection it creates a new crop box. This is jarring, we don't need this behavior.
- I want to change the nib behavior for narrow characters versus wide characters.
  - Nib 2 w/ wide characters should be 2 tall / 4 wide
  - Nib 5 w/ narrow characters should be 4 tall / 6 wide
  - Nib 5 w/ wide characters should be 5 tall / 8 wide
    - Currently the outline shows 9 wide for some reason?
- The brush with emojis does not work as expected, especially with larger nibs. It ends up pushing characters around / erasing them as I drag across the screen. The behavior needs to be considered when writing wide characters from the brush like this.
- Revisit all of the help dialogs, wording.
- Resize and crop disagree about what a mask does with newly exposed ground.
  `cropMask` fills with ones so new ground arrives open, and argues the case
  in a comment: paint laid on a strip that was never part of the stencil's
  decision should not silently do nothing. `resizeLayer` zero-fills, so the
  new strip arrives masked out. Widening a 4x2 layer with an all-open mask
  to 6x2 gives `111100 111100`; cropping to the same size gives `111111
  111111`. Since nothing on the canvas draws a mask, the brush just stops
  working at the old right edge with no visible cause.
- A mask edge that cuts a double-width grapheme in half destroys it in the
  composite. With a wide glyph on top of `ab` below, a mask that opens only
  the anchor composites to `" b"`, and one that opens only the continuation
  cell composites to `"a "`. Neither renders half a glyph, which is the
  invariant the grid protects, but neither renders the glyph either.
  `paintCell` already refuses to write a wide glyph across a boundary;
  applying a mask afterwards is not checked anywhere.
- Merge down consults the mask but neither `locked` nor `visible`. Merging a
  hidden layer writes its art into the layer below, where it immediately
  becomes visible, and a locked layer can be merged away or deleted. Decide
  whether lock is meant to be a paint lock only -- which is what it is today
  -- or whether the structural operations should respect it too.
