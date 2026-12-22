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

## Open Issues

- I'm seeing a bug where a character is hidden when I select it and then click away. And then it appears again when I reselect it. This is similar to a previous bug that I was. In this case I suspect it has to do with wide characters and the boundary of a 2-cell character.

- Show what a held modifier does in the pointer, across the tools. Holding Alt now changes only the outline on the canvas, and the pointer stays a crosshair, so the change is easy to miss. Stepped back from an Alt-only ring (https://claude.ai/artifact/QagmFRntNLJxSDErKQ1bpK, third version: our own copy of the Mac crosshair, measured from `NSCursor.crosshair`: 24pt, hot spot 11,11, #232323 line from 5 to 18 with #555 half-point ends, 1pt white halo with radius 1.5 corners, shadow 40% black 1pt down blur 2). The inventory in https://claude.ai/artifact/BvWrKKN17saNDbuk1CPBak shows held keys mean five things (pick up a cell, add to and subtract from a selection, the Stamp's cut, the Spline's add and remove point), and the right button can't be shown before it's pressed. Chosen: draw our own crosshair from the measurements above and use it as the plain pointer everywhere the canvas shows `crosshair` today, on every platform, so the badged pointers always match it; then add small monochrome badges in its ink and halo (pipette, +, −, scissors), set clear of the arms' tips, inside a 32pt pointer with the hot spot unchanged. Badges are 7pt, set past the arms' tips; the pipette and scissors are placed by hand at that size, 1× and 2× (the scissors need redrawing). Shift-straight and the right-drag get no badge. Open: whether the Dropper tool gets a whole pipette pointer of its own, drawn from the crosshair's parts with its hot spot at the tip, or the same badge as Alt. Noticed on the way: Fill's right button fills, where every other drawing tool erases.

## Parked Issues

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