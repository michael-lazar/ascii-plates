# To do later

Things worth doing, but not now. Current work lives in [ISSUES.md](ISSUES.md).

## Backfill the fonts that are missing glyphs

About 17% of the character catalogue renders as an empty box. Measured in the
app against the bundled catalogue: **2,002 of 11,608 characters**.

Changing the font family in the View panel does not help. Chromium already
falls back across every font installed on the machine, so a box means nothing
installed has the glyph. Nine installed monospace families were measured and
all landed within 3% of each other.

Where the gaps are:

| Unicode block                                     | Missing   |
| ------------------------------------------------- | --------- |
| Symbols for Legacy Computing Supplement (U+1CC00) | 695 / 695 |
| Symbols for Legacy Computing (U+1FB00)            | 250 / 250 |
| Musical Symbols (U+1D100)                         | 226 / 256 |
| Supplemental Arrows-C (U+1F800)                   | 171 / 171 |
| Miscellaneous Symbols and Arrows (U+2B00)         | 157 / 261 |
| Geometric Shapes Extended (U+1F780)               | 107 / 133 |
| Chess Symbols (U+1FA00)                           | 102 / 102 |
| Ornamental Dingbats (U+1F650)                     | 48 / 48   |

Box Drawing, Block Elements and Braille are complete, which is why ordinary
work feels fine. (The one Braille "miss" is U+2800 Braille Pattern Blank,
which is legitimately blank and fooled the detector.)

### Options

1. **Install a font and let fallback find it.** No code. GNU Unifont is the
   broadest catch-all and covers both Legacy Computing blocks; its 16px bitmap
   look arguably suits the app. Iosevka covers U+1FB00 and reads better as
   text. Noto Sans Symbols 2 covers the chess, dingbat and arrow gaps; Noto
   Music covers the musical ones.
2. **Bundle one and append it as a last-resort fallback**, so coverage is the
   same on every machine. The canvas renderer takes a single family string
   from preferences; it would need to append the bundled family rather than
   replace the chosen one. Licensing is fine to redistribute: Unifont is GPL
   with the font exception, Iosevka and Noto are OFL.
3. **Mark unrenderable characters in the picker** so none of them can be
   picked by accident. Detection is cheap and already proven: draw the
   character to an offscreen canvas and compare the result against U+10FFFF,
   which has no glyph in any font.

Option 2 plus 3 is the recommendation. The Legacy Computing Supplement block
is from Unicode 16 (2024) and almost nothing ships it yet, so Unifont is
realistically the only way to get those 695.

## Compare rendered pixels, not just draw calls

Noted in [ROADMAP.md](ROADMAP.md). The component suite records draw calls
against a stub 2D context and the end-to-end suite confirms a PNG export is
really a PNG, but nothing compares pixels. A golden-image test over a handful
of plates would catch glyph positioning and colour regressions that neither
layer can see.
