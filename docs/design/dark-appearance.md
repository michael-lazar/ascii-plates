# Dark appearance

Status: proposed, not built. Explored in an artifact (_Dark Chrome_,
https://claude.ai/artifact/9rEkUHyWf4pWi9Q57gaTk3), which re-colours a
capture of the web build live.

## What is wanted

A light and a dark appearance for the window's chrome. It follows the
system (`prefers-color-scheme`; on the desktop, the OS appearance) unless
a setting in Settings ▸ General fixes it to light or dark. More themes may
come later; for now two. The document's _theme_ (its sixteen colors) is a
different thing and keeps the word: the setting needs another name.

## How it would work

- The app resolves the setting to `data-appearance="light"` or `"dark"`
  on the root element, watching `prefers-color-scheme` under the system
  choice. The dark tokens key off the attribute, not the media query, so
  the web build's override needs nothing more.
- The desktop app also sets `nativeTheme.themeSource`, so native menus,
  the title bar and context menus match, and picks the window's first
  `backgroundColor` from `nativeTheme.shouldUseDarkColors` rather than the
  fixed #d4d4d4.
- `color-scheme` on the root follows the appearance.
- The bevels keep their shapes and widths; only the greys, the field, the
  text and the highlight change, keeping their order from lightest to
  darkest (outer light, inner light, face, shadow, darkest).
- Backdrop stays its own setting, following the canvas.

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
  drag mark (`--drag-mark-*`, dock and preview targets). The character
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
- The dropdown arrow, its greyed copy and the scrollbar arrows are SVG
  data URIs with black written in. Make them masks filled with `--text`,
  as the checkbox tick already is.
- The pixel icons' palette (`src/ui/icons.tsx`). Black is both the
  outline and the ink (the select frame, the lasso, the Text tool's
  letter), and the shadow tones are about as dark as a dark face, so the
  light palette is unreadable on dark chrome and a light keyline alone
  reads as a negative. A second palette for dark (`K` near-white, the
  greys a step lighter, the shadow tones lifted), written as a CSS
  variable per key, carries most of the set unchanged. Eight icons need
  overrides: the white panes of Guides, Rulers, Sidebar, Reference
  Image, Preview and Attr merge with a light frame, and Reverse and
  Blink use black to mean dark, which needs a key the swap leaves alone.
  Tuned in an artifact (_Dark Icon Palette_,
  https://claude.ai/artifact/QF3Z7cyp8Cpv1L1gyZCf1w).
- The menu's homepage link, red on yellow: check it on a dark menu.
- The disabled emboss (a light shadow under greyed text and icons) reads
  as a smudge in dark; drop it there.

Already right: the transparent checker, the Color dialog's rings, text
on colour in Character Lookup, the magnifier, every `currentColor` icon,
the modal dimmer, the drop shadow. The agent bridge's pictures are black
on white on purpose.
