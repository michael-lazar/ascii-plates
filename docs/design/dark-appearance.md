# Dark appearance

Status: built. The dark tokens (surfaces in tiers, one-pixel
bevels, a blue tint of 0.015 chroma) are in `styles.css`, keyed on
`data-appearance`, and _Appearance_ on the General tab of Settings
(_Match system_, _Light_, _Dark_) sets it (`src/ui/appearance.ts`). A
temporary key, Ctrl+Alt+Shift+D, still steps the character wells
(`src/ui/appearancePreview.ts`, below) until one is picked, an open
issue in CLAUDE.md. Explored in an artifact (_Dark Chrome_,
https://claude.ai/artifact/9rEkUHyWf4pWi9Q57gaTk3), which re-colours a
capture of the web build live.

## What is wanted

A light and a dark appearance for the window's chrome. It follows the
system (`prefers-color-scheme`; on the desktop, the OS appearance) unless
a setting in Settings ▸ General fixes it to light or dark. More themes may
come later; for now two. The document's _theme_ (its sixteen colors) is a
different thing and keeps the word: the setting needs another name.

## How it would work

- Done: the setting is `appearance` in the shared preferences
  (`system`, `light`, `dark`; _Match system_ by default), so a change
  reaches every window. `src/ui/appearance.ts` resolves it to
  `data-appearance="light"` or `"dark"` on the root, reading storage when
  it loads so the first paint is right, and watching
  `prefers-color-scheme` under the system choice. The dark tokens key off
  the attribute, not the media query, so the web build's override needs
  nothing more. Named _Appearance_, macOS's word for the same setting
  (verified), with _Match system_ to pair with the Backdrop's
  _Match canvas_ (since renamed _Adapt to color theme_). View ▸ Appearance has the three as radios and _Next
  Appearance_ (`Cmd+Alt+Shift+D`), which fixes the other of light and
  dark from the one showing; View ▸ Backdrop sits beside it.
- Done: the desktop app sets `nativeTheme.themeSource` from it (the page
  sends it on the `settings:setAppearance` channel), so native menus, the
  title bar (since drawn by the page on macOS) and context menus match, and that is also what the pages'
  `prefers-color-scheme` reports. The main process keeps a copy in
  `session.json`, read before the first window, whose `backgroundColor`
  is the frame of the appearance it will open in (#d4d4d4 or #171c23,
  `--surface-frame`) rather than the fixed #d4d4d4.
- `color-scheme` on the root follows the appearance.
- The bevels keep their roles and shapes, but not their widths: dark
  draws one line a side (a soft lit edge and a dark edge), since the
  inner lines made it read as wire. Depth comes from the surfaces
  instead, in tiers by lightness. Light is unchanged: every dark rule
  is keyed on the attribute.
- Done: the backdrop follows the appearance (_Match appearance_, the
  default: #2e2e2e in dark, #b8b8b8 in light), with _Dark_ and _Light_ as
  overrides. A line under the dropdown saying what the chosen one did
  was tried and taken out. It sits under Appearance at the top of the General tab. _Match
  canvas_ (`paper`), the old rule, stays as a choice; a saved `canvas`,
  the old default, reads as _Match appearance_. Matching the canvas, as it did, put the light grey
  inside dark chrome behind any light canvas. Weighed in _Backdrop and
  appearance_ (https://claude.ai/artifact/JRyKkobJ3Eso5ts3bLqPeq):
  dark whenever either the appearance or the canvas is dark, a dimmer
  light grey for dark, and a middle light grey (#777777, about even
  against black and white paper, which would need the inverse marks
  drawn in a fixed ink off the canvas) were the others; the light grey
  was kept as it is.
- Done: _Match appearance_ was dropped and _Match canvas_ is the
  default again, a saved `appearance` read as `paper`. The backdrop no
  longer depends on the appearance at all, so `backdropColor` takes no
  appearance and the canvas, previews and Theme Editor no longer redraw
  on a change of it.

## Tokens to add

Some rules use a chrome token for its value rather than its role, and
would be wrong in dark:

- `--paper` / `--ink`, white and black in every appearance, for wells
  that show characters as the canvas draws them: the character grid and
  its empty state, the selected character, the magnifier, the status
  bar's character (reversed: ink on paper swapped), the hotkey keycaps,
  the Font Browser's grid, Character Lookup's results and drawing pad,
  and the Text Styles samples. Fields typed or chosen in (dropdowns,
  steppers, checkboxes, the hex field, the Layers list, the Theme
  Editor's list and JSON, the Text Styles names) follow the appearance.
- `--mark-light` / `--mark-dark`, white and black in every appearance,
  for marks drawn on the art or on user colors: the swatch corner marks,
  swatch and Theme Editor focus and selection rings, the Theme Editor's
  changed corner, the spectrum ring, Character Lookup's marker, and the
  drag mark (the dock target). The character
  grid's hover ring blends by `difference` and needs a literal `#fff`.
- `--swatch-seam`: the seam between tiles in the Colors panel's wells.
  `--chrome-dark` in light; in dark, the chrome's own face color
  (`--chrome`), not a near shade of dark grey, which would merge with
  dark tiles. The keylines round color chips (Colors panel, status bar,
  options bar) stay black: `--mark-dark`.
- `--focus`: focus rings and the default button's outline, now drawn in
  `--chrome-dark`, which vanishes on dark chrome. Equal to `--text`, as
  Windows 2000 drew the focus rectangle.
- `--backdrop`: the grey behind a picture (the canvas area, the Theme
  Editor's and Font Browser's pictures, the crash screen), now
  `--chrome-shadow`.

## Hard-coded today

- The rulers (`src/render/rulers.ts`): ground, ink and marker written
  out, and read once and cached in `CanvasView.tsx`. Draw them from the
  tokens and redraw on a change.
- Character Lookup's drawing pad reads the tokens only when it draws;
  redraw on a change.
- Done: the dropdown arrow, its greyed copy and the scrollbar arrows
  are SVG data URIs, so they cannot take `--text`. Each is a token
  (`--arrow-drop`, `--arrow-drop-disabled`, `--arrow-scroll-*`) that each
  appearance writes with its own fill. Masks filled with `--text`, as the
  checkbox tick is, would follow every set of greys but cannot go in a
  `background` shorthand beside the field's colour.
- The pixel icons' palette (`src/ui/icons.tsx`). Black does two jobs:
  the keyline round a lit object, and ink, a mark drawn straight on the
  button (Text's letter, Line's rule and handles, Select's and Lasso's
  ants, Crop's trim marks, Erase's ground line, the attribute switches'
  letters and cells, Char's `#`). Swapping every black for light (round
  one, _Lit_) was too much: a light keyline round a coloured object
  reads as a negative. Round two keeps the icons as drawn and adds three
  keys, so light renders as today: `I` ink (black in light, `L`'s
  #d8d8d8 in dark), `S` the attribute switches' cast shadow
  (`--chrome-shadow`, which `G` already equals in light) and `X` paper
  (`--field`). Ink pixels are re-keyed from `K`, Lasso's rope tail
  included; keylines, including Line's handles, the sheets' frames and
  the marks drawn on paper inside them, stay `K`. Crop and Pan, the two
  white icons, are inverted together (black to `I`, white and light grey
  to `X`): Pan's arrowheads are mostly black barbs and vanish on dark.
  Erase's ground line takes Text's grey baseline (`G`). Blink and
  Reverse go light with the ink, Reverse's letter `X`. `D` (spent only
  on the view toggles) goes to #6e6e6e and `C`/`c` (only the paste
  modes) to #1fa3b8/#8de3ef.
  Tuned in an artifact (_Dark Icon Palette_,
  https://claude.ai/artifact/QF3Z7cyp8Cpv1L1gyZCf1w); the open choices
  are on its bar.
- The menu's homepage link, red on yellow: check it on a dark menu.
- Done: the disabled emboss (a light shadow under greyed text and icons)
  blurred them in dark. It is `--emboss`, the bevel's light line in light
  and transparent in dark.
- Done: the highlight (a selected layer, a menu item under the pointer,
  the ruler's marker) is #2b55c4 in dark: navy
  was lost on the dark grey. Tried against #1f4aa8 and #3a6fd8; the
  brighter one made white text on it harder to read.
- Done: `--focus` (focus rings and the default button's outline) and
  `--field-rule` (a grey line or mark on a field: Character Lookup's
  guidelines, the magnifier's cell outline), as planned below. Both are
  their old greys in light. In dark `--focus` is the text colour and
  `--field-rule` the disabled grey: with lit edges the shadow grey is
  darker than the field, so anything drawn on a field in it vanished.
- Done: the default button's outline is `--default-outline`, `--focus` in
  light and `--text-secondary` in dark, where the text colour round the
  button was the loudest thing in a dialog; the focus ring stays
  `--text`. Picked in https://claude.ai/artifact/MPuZbUaHctS4JQanX8ehPe.
- Done: the rulers and Character Lookup's pads redraw on a change of
  appearance (`src/ui/appearanceChange.ts`); the rulers already read the
  tokens, but only once.
- Done: the bevel greys, as one set ("Lit edges", tuned in
  https://claude.ai/artifact/EwtBCWKGeM8UVhL3zxJqWk). Light mode's edges
  come from its dark lines, 27 and 58 steps of lightness (L*) under the
  face, and there is no room for that above black: the first dark greys
  had both shadows near-black and the field between them, so inputs,
  wells and buttons lost their edges. In dark the light lines carry the
  bevel instead: the light line 27 over the face, the inner light 12,
  the shadows 12 and 22 under it, the field 5 under it. The drop shadow is darker in dark (60%, from 35%).
  Lifted face (a lighter face, room for real shadows) and Light wells
  (fields lighter than the face, as white is in light) were the others.
- Done: the empty-well stipple (`--chrome-stipple`: an unbound hotkey,
  an empty swatch) is lighter than the face in dark, where light makes it
  darker. The filled wells beside an empty one are the field, near-black
  in dark, so a darker stipple read as one of them; lighter keeps it
  apart from both, and well under the latched checker.
- Done: the dark greys are Near-black (#282828 chrome, #1e1e1e field).
  Charcoal (#3a3a3a) and Graphite (#535353), lighter sets tried beside
  it, were dropped to focus on one.
- Done: the latched checker (a pressed tool or switch) is `--latch`, the
  bevel's light line in light. A brighter checker in dark made a latched
  button lighter than its neighbours, which read as unnatural; it is dim
  (#4a4a4a), below.
- Done: the dialog's title bar is `--title-bar` (until 27 December the
  dark rule for panel title bars outranked it, so dialogs wore
  `--surface-head`; `:not(.modal) > .panel-title` now keeps it off them),
  slate (#3b4862) rather than the highlight's blue; a button's face is
  `--button-face`, which a button takes as its `--chrome`, lifted to
  #333333 over the #282828 panel so the black lower edge reads; the
  latched checker is dim (#4a4a4a), as a light one made a pressed button
  lighter than its neighbours; and disabled text is #7a7a7a, as #5e5e5e
  matched light's ratio but read far fainter (APCA Lc 16 against 37).
  Tuned in https://claude.ai/artifact/KWhr3ASbH2g7rhLewUQ38x.
- Done, in part: `--mark-light` / `--mark-dark` (white and black in
  every appearance) draw the swatches' corner marks and the Theme
  Editor's changed corner, which were the chrome's light and dark greys
  and so turned grey in dark. The other marks listed under Tokens to add
  still use the chrome's.
- Done: `--keyline`, the edge round a chip of the user's colour (the
  Colors panel's chips, the status bar's, the options bar's, Replace's,
  the Theme Editor's),
  is the darkest line in light and grey (#8a8a8a) in dark. Black, as the
  design above had it (`--mark-dark`), did nothing for the dark colours
  that vanish into the dark chrome; white was tried beside grey and was
  too loud, and white already means a mark on the art.
- Done: a redesign of dark rather than a recolour, direction B of
  _Dark appearance refresh_
  (https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf). It replaces the
  Lit edges greys, the lifted button face, the dim checker and the
  Near-black values recorded above. Surfaces are role tokens in tiers by
  OKLCH lightness: `--surface-field` 0.19, `--surface-frame` 0.225 (the
  window, bars and tool column), `--surface-panel` 0.262 (`.panel`),
  `--surface-head` 0.29 (panel title bars), `--surface-popover` 0.305
  (`.menu`, `.modal`), `--surface-raised` 0.315 (button faces); lines
  `--line-lit` 0.41, `--line-lit-sunken` 0.33, `--line-dark` 0.135,
  `--line-separator` 0.165. Bevels are one line a side. The seams between
  regions and the separators are one line, not an etched pair (lit
  since 30 December, below); the
  panel title bars lose the grip's lines. The tool column's buttons are flat at rest, as Office 97's and Windows
  2000's toolbars were (from memory), with a thin raised bevel under the
  pointer, and a latched one is filled with `--latch-fill`, the
  highlight mixed 55% into the frame. The options bar's switches
  (Affects) keep their faces: flat, a row of them all on read as labels.
  The collapsed sidebar's panel names follow the tool column: flat at
  rest with secondary text, the thin raised bevel and full text under the
  pointer, `--latch-fill` when the panel is floated. With the raised face
  they were the loudest thing in the window (weighed in
  https://claude.ai/artifact/FgBL6xupsqstN6KjGGMo4F, option D).
  Where light marks a latched control with the checker, dark marks the
  flat tool buttons and panel slots, on the frame, with `--latch-fill`,
  and draws the controls with a face (switches, segments such as the
  paste modes and the nib, a latched status cell) on, keeping the raised
  face: a one-pixel `--latch-edge` (oklch 0.64 0.13 262) in place of the
  bevel, a `--latch-tint` face (the highlight 24% into the button's face),
  white text, and no nudge of the label. An off switch under the pointer
  shows its lit edge at oklch 0.5. The full highlight came first and made
  the options bar, where most switches are on, a strip of blue; a lighter
  face (oklch 0.45) read as raised, not down; the soft blue was barely
  lighter than the face's 0.315. Pressed into the dark (`--latch-well`,
  oklch 0.165, with the sunken bevel) followed, and read as a row of
  holes, an off switch the easier one to see. A lit chip in a sunken
  track was the runner-up, and put Affects in the joined shape that says
  "pick one". The blue edge was picked from those, stepped live with a
  temporary key, after https://claude.ai/artifact/URV2Xk3RSdr6QhdMmxREmv
  (B; VS Code's find toggles draw on this way, from memory). A tinted
  face hardly shows on the flat tool column, which is why it keeps the
  blue fill. The earlier round is
  https://claude.ai/artifact/AurcUEGcei4DkRVnkk6orE. The highlight is quieter,
  oklch(0.45 0.11 262), and the dialog title bar oklch(0.37 0.045 258).
  The structural rules sit at the end of `styles.css`.
- Done: the tint's strength. Every dark grey is
  `oklch(L var(--tint-c) var(--tint-h))`, hue 258, chroma 0.015; text
  takes 0.3 and 0.6 of it. Picked from 0, 0.010, 0.015, 0.020, 0.025 and
  0.030, stepped live with a temporary key. The canvas backdrop,
  the colour wells (`--swatch-seam`, `--swatch-ground`) and `--keyline`
  stay neutral, as a tinted grey beside a colour shifts how it looks
  (chrome.md). A token a canvas reads (the rulers, Character Lookup's
  pad) must not hold a calc(): a canvas cannot parse one inside a colour
  and silently keeps the last one, which drew the ruler's ticks in its
  ground. The text's shares of the tint are written out
  (`--tint-c-text`, `--tint-c-quiet`) for that.
- Done: the rulers' ground is `--ruler-ground`, the field in light and
  oklch(0.34) in dark, a strip lighter than the frame as light mode's
  white one is; the field was barely darker than the frame. A darker
  strip, oklch(0.15), was the other choice.
- In trial: `--paper`, `--ink`, `--ink-secondary` and `--paper-rule`
  draw the character grid and its empty state, the selected character,
  the magnifier, the status bar's character and the hotkey keys. In dark
  they follow the chrome (the field and the text) unless the root has
  `data-character-wells="paper"`, which makes them black on white as the
  canvas is; the preview key switches the two until one is chosen. The
  Font Browser, Character Lookup and Text Styles are not on them yet.
- Done: the rulers' pointer hairline and hot tag (`--ruler-marker`) and
  their marks and spans (`--ruler-mark`, `--ruler-mark-faded`,
  `--ruler-band`) are tokens. Light keeps the highlight and the guides'
  cyan; dark uses #6d9cf2 and #35b4ec, since #2b55c4 was about 2.6:1 on
  the dark ruler. The canvas still draws guides in the fixed cyan, on the
  plate.
- Done: the options bar's Affects icons are the pixel cells re-inked:
  `--icon-keyline` (light grey in dark), `currentColor` ink, `--field`
  paper and `--icon-blue` / `--icon-blue-ink`, so they follow the
  appearance. Line icons stood in for a while and read worse in light
  (https://claude.ai/artifact/DRKejzR6Tgqkce5pxLALqo). The paste modes
  dropped their icons and show their words alone.
- Done: the secondary colours were revisited on the tiered greys
  (https://claude.ai/artifact/MPuZbUaHctS4JQanX8ehPe): the default
  button's outline became `--default-outline`, dialogs' title bars now
  show `--title-bar`, and the focus ring, the rulers' colours, the
  pointer and the icon blues were kept as they are.
- Done: lit hairlines. The seams, the rules (`.panel-rule`, the menu's
  and tool column's separators, the options bar's grooves), the title
  bars' grooves and underline, the character list's heading, the
  sidebar switch's foot and group boxes are one line of `--line-rule`
  (white at 8.5%), and a panel's edge is a hairline all round
  (`--line-rule-strong`, 13%, along the top) in place of the bevel's
  black lower and right edges. They had been `--line-separator` and
  `--line-dark`, 0.06 to 0.12 of OKLCH lightness under the grey around
  them, against light's 0.24: the dark half of light's etched groove
  with the light half made transparent, darker than the surface on both
  sides, which read as a crack rather than an edge. Translucent, the
  line is as strong on every tier. Buttons keep their dark lower edge,
  which on the raised face reads as a shadow. Weighed against surfaces
  alone, 3px dark gutters (Photoshop's way, from memory) and the etched
  pair restored, in _Dark mode lines_
  (https://claude.ai/artifact/BjDArPns1n7Z7JQA4yZCGF, A). macOS's
  `separatorColor`, Windows 11's control strokes and Material's
  dividers are light on dark too (all from memory).
- Done: fewer hairlines, in dark only. Of the seams only the menu
  bar's, the options bar's (below) and the status bar's are drawn; the
  ones round the canvas (the tool column's right, the sidebar's left,
  the hotkey bar's top), the rule after the tool's name and the line under
  the sidebar's switch are left out, their borders transparent so
  nothing moves. Tried in both appearances behind a temporary key; light
  keeps every etched line.
- Done: the options bar's seam is drawn again in dark, a lit hairline
  across the window, with the sidebar's switch flat: with its line gone
  the switch ran into the options bar above, and one line parts the top
  bars from the tool column, the ruler and the sidebar at once. Tried
  first: a band in `--surface-head` under the switch, set in to the box
  that scrolls and level with the ruler (17px, its right edge a pixel
  inside the scrollbar's box, whose dark bevel edge hardly shows), with
  and without a lit top edge; a hairline under the switch alone, a
  raised button and flat.
- Done: no grooves in the title bars, between the grip and the buttons
  or between two buttons, in either appearance. Taken out of dark first,
  where the grip draws no ridges, then out of light after a trial
  behind a temporary key, though there the ridges now run on to the
  buttons, which chrome.md had given as the reason for the first.
- Done: the rule for a line in dark, which the passes above settled
  on. Structure takes a lit hairline or nothing: the seams between
  regions, the rules in a panel, a docked panel's edge, a title bar's
  underline. A near-black line there lies between two flat surfaces and
  reads as a crack. What stands up keeps its dark lower edge, which
  reads as its shadow: buttons, the scrollbar's thumb and arrows, the
  thin raised edge under the pointer (menu bar titles, status cells), a
  pressed control's dark top and left, and what floats with a drop
  shadow (menus, floating panels, the preview window), whose dark edge
  runs into the shadow beside it. A lit version of each of those was
  drawn beside today's in _Dark mode leftover lines_
  (https://claude.ai/artifact/AkhnDzEoReNpr3sfKBCPZ4) and was hardly
  told apart, so they stay. A chip of the user's colour is neither and
  takes `--keyline`: the Theme Editor's chips, on `--chrome-shadow`,
  were the one exception, and dark chips vanished into it.
- Done: a dialog's close button has a brighter lit edge in dark,
  oklch(0.5), the edge an options bar switch takes under the pointer.
  The bevel's own (0.41) was hardly lighter than the slate bar (0.37),
  so its top and left went into the bar and it looked a pixel smaller
  than light's, white on navy. A face lighter than the bar was the
  other choice, and would have made it the one button in dark whose
  face is lighter than what it sits on.

Already right: the transparent checker, the Color dialog's rings, text
on colour in Character Lookup, the magnifier, every `currentColor` icon,
the modal dimmer, the drop shadow. The agent bridge's pictures are black
on white on purpose.
