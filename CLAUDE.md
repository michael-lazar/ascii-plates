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

I want to consider a new brush tool or mode. I have found that it's difficult to select and either copy or move a single character to elsewhere on the canvas. My use-case is that I will place a bunch of emoji or glyphs in one side of my canvas, like an ad-hoc palette, and I want to select them quickly and paste them. Using the selection tool is clunky because I have to use copy/paste shortcuts and it's clunky to select a single glyph by clicking and dragging over it.

I can somewhat get what I want with the brush tool by option-clicking to pick up a character with the dropper, and then clicking to place that character. The issue is that

1. When I hold down options it's difficult to see that the mode has changed. I'm wondering if there should be a different cursor to indicate that I'm in "dropper" mode.
2. I can only "copy" the current glyph. I can't "cut" a glyph, which would be useful for re-arranging and moving around glyphs on the canvas. Currently I would need to copy, place, and then delete the original glyph.

I was trying out Petmate a PETSCII editor and they have an interesting brush.

1. When you switch to this brush, it shows an empty 1x1 selection box that follows the cursor.
2. You can click on a cell, or click and drag a selection greater than 1x1. When you release, the brush is now set to that cell or stamp.
3. You can paint with it like normal.
4. When you press Esc, it removes the character from the brush and you are back in selection mode.

One thing that petmate does not have is the "cut" mode, which is a current open issue on their tracker.

I am curious if this is a standard interaction for art editors. It feels like a stamp tool to me but I'm not sure if there are differences. I'm wondering if I should either

1. Make this part of the brush tool's paint mode by adding or changing behavior
2. Make this part of the brush tool in a separate mode
3. Add a new tool for this like stamp
4. Create a new tool and split current brush behavior between them. I.e. the brush currently has paint mode and replace mode, maybe if you consider the new functionality that I'm proposing and the current functionality, there is a more clean abstraction where they can be split into two separate groups.

Decided: a Stamp tool (option 3), with its original teal icon, beside the Dropper. See [docs/design/stamp.md](docs/design/stamp.md) and https://claude.ai/artifact/UPtLtpFdKdnU1ZnoDQssrj. Still open: where the pair sits in the column and so the Ctrl numbers, whether the stamp empties after cut cells are set down, and whether a drag tiles the block or lays it in every cell.

- Show that Alt picks up with the painting tools. Holding Alt now changes only the outline on the canvas, and the pointer stays a crosshair, so the change is easy to miss. Options weighed in https://claude.ai/artifact/UPtLtpFdKdnU1ZnoDQssrj (first version): a slanted pipette pointer with its tip as the hot spot (leaning), or the crosshair with a small pipette badge.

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
- A dark appearance for the chrome, following the system with an override in Settings (see [docs/design/dark-appearance.md](docs/design/dark-appearance.md), https://claude.ai/artifact/9rEkUHyWf4pWi9Q57gaTk3 and, for the icons, https://claude.ai/artifact/QF3Z7cyp8Cpv1L1gyZCf1w).