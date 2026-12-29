Always commit changes as you go.

Work directly on main unless directed otherwise.

Older .plate files must keep working. A change to the file format bumps `FORMAT_VERSION`, reads every earlier version, and adds a frozen fixture for the new one (see [src/core/fixtures/README.md](src/core/fixtures/README.md)). Settings and other app state can still change without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the deprecated roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

CHANGELOG.md is also written by hand, from the commits, before each release. Do not add to it or suggest entries.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

When planning features, use artifacts to explore the tradeoffs, options, and UI. Build the proposed UI elements directly in the artifact (avoid using screenshots) using the real app's chrome. The artifact document itself should be styled normally (don't make the whole thing retro). Always give options and toggles to make the artifact interactive.

When a feature involves or changing copy, always propose 3 options for each, so I can choose my preferred wording or suggest changes. Use existing conventions and the copy guide to justify decisions.

The docs/, including the user guide, are for LLMs and not humans, They should be updated and fixed for correctness when a feature is changed or a drift is noticed. Make these changes automatically without asking or mentioning them, unless they expose a contradiction in the plan.

When planning, always consider existing conventions and standards in other art applications. We want to understand conventions, and when they should be followed versus broken in the context of a text art document model (ch, fg/bg, and attributes versus pixels). When stating examples i.e. "Photoshop does it like X" always declare whether this is from memory or verified.

Do not consider a tooltip as sufficient to explain what an input or button does. Inputs should be self-descriptive and intuitive wherever possible.

## Open Issues

- You should be able to select and delete a ruler mark/span with the delete key. Options, wording and a working mock: https://claude.ai/artifact/HYXwpFUGwPxjK9ZGKMANzS.
- A dark appearance for the chrome, following the system with an override in Settings (see [docs/design/dark-appearance.md](docs/design/dark-appearance.md), https://claude.ai/artifact/9rEkUHyWf4pWi9Q57gaTk3 and, for the icons, https://claude.ai/artifact/QF3Z7cyp8Cpv1L1gyZCf1w).
  - Appearance (Match system, Light, Dark) is in Settings ▸ General. Temporary preview in the app: Ctrl+Alt+Shift+D steps the character wells through with the chrome, black on white, and with the chrome with the hotkey keys in the brush's colours (src/ui/appearancePreview.ts); dark is direction B of https://claude.ai/artifact/J65YvtS83VV9QMmRjJnhqf, with the soft blue latch on the flat tools and panel names and pressed-in wells on the options bar. The dark tokens are in styles.css, keyed on `data-appearance`; the Fluent icons are inverted in dark. What is left to fix or revisit is tracked in [DARK_MODE.md](DARK_MODE.md), kept the same way as these issues. Remove the key when the wells are picked.

## Parked Issues

- Tool icons: a final decision, then remove the preview code. The app opens on the Fluent picks through a temporary preview (src/ui/iconPreview.tsx, its data file, its uses in ToolBar.tsx and the stand-in in ToolBar.dom.test.tsx): Ctrl+Alt+] / [ steps through the old icons, the Fluent picks, and the Fluent picks with the old style switches; Ctrl+Alt+\ goes to the old icons; Ctrl+Alt+click switches one icon between Regular and Filled, Ctrl+Alt+/ lists the changes, Ctrl+Alt+Backspace undoes them. Decide between the Fluent picks and the old pixel icons for the style switches, then move the chosen icons into icons.tsx (Blink and Reverse are drawn for the app), ship Fluent's MIT licence text, and remove the preview.
  - The picks, 24 December: Fluent at 20px; Filled for Text, Fill, Stamp (Classification), Line, Dropper, Crop and B, I, U, S; Regular for the rest; drawn Blink (lit and unlit cell) and Reverse (knocked-out R); table, frame, image and picture_in_picture_enter for the view switches. Picker, kept for revisiting Regular vs Filled: https://claude.ai/artifact/2ToEFnJFoyodbEdXeUZJ3z.
  - Earlier: Fugue (CC BY 3.0) was the choice before Fluent (https://claude.ai/artifact/AhA7vuegjEPK2wTH3fhee7, the Dropper's alternatives https://claude.ai/artifact/TKigswvLsBcyP3KvvfrCXT, lassos https://claude.ai/artifact/H3gVq9eDvPdWPD6GctfTFG); pixel redraws of Fugue's shapes were rejected. The sweep of sixteen other sets: https://claude.ai/artifact/8HFUykCgV5NVDzMTKAMKLf (its in-app preview is in a05ce83).
- Merge Select and Lasso into one Select tool with a Rectangle/Lasso mode on the options bar, its icon following the mode. Wording, conventions and an options bar mock: https://claude.ai/artifact/XnasnBZSPt1unCo9V4AsE3 (its pixel icon redraws are the rejected ones).
- Warn before saving over a .plate that changed on disk since it was opened.
- User character palettes: named, ordered character grids shown in the picker (see https://claude.ai/artifact/7aXThC8C5y6Tw2egsCPbYA, option D).
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md)).
- A splash screen or welcome dialog.
- A hand-placed gradient tool: a character or colour ramp laid across a selection.
- Document Info (title, author, group, date, comments) stored in the .plate, written as SAUCE on ANSI and text chunks on PNG (see https://claude.ai/artifact/CcFUCBpURWZiBGFvTfkdPn).
- More composition guides beside the grids: golden ratio, diagonals, triangles, as Photoshop's and Lightroom's crop overlays have.
- Select Similar: select cells by character or colour, touching or layer-wide, then fill, delete, recolour or replace.
- Layer thumbnails: a picture of each layer beside its name in the Layers panel, with a size menu (see https://claude.ai/artifact/EeSBUQoPa86V3jMBFup6Dz).
- Pixel modes for the painting tools: half blocks, quadrants, sextants, octants and braille as more entries in Mode, the brush painting part of a cell and the app choosing the character and two colors (see https://claude.ai/artifact/VbNeAKPDfkFQMwS5AMPLaJ). Open: placement, what a third color in a cell does (merge, recolor or skip), and the wording.
- A dark appearance for the chrome, following the system with an override in Settings (see [docs/design/dark-appearance.md](docs/design/dark-appearance.md), https://claude.ai/artifact/9rEkUHyWf4pWi9Q57gaTk3 and, for the icons, https://claude.ai/artifact/QF3Z7cyp8Cpv1L1gyZCf1w).