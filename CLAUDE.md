Always commit changes as you go.

Work directly on main unless directed otherwise.

Older .plate files must keep opening, looking as they did. A change to the file format bumps `FORMAT_VERSION`, reads every earlier version, and adds a frozen fixture for the new one (see [src/core/fixtures/README.md](src/core/fixtures/README.md)). Settings and other app state can still change without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the deprecated roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

When planning features, use artifacts to explore the tradeoffs, options, and UI. Build the proposed UI elements directly in the artifact (avoid using screenshots) using the real app's chrome. The artifact document itself should be styled normally (don't make the whole thing retro). Always give options and toggles to make the artifact interactive.

When a feature involves or changing copy, always propose 3 options for each, so I can choose my preferred wording or suggest changes. Use existing conventions and the copy guide to justify decisions. This includes copy for the CHANGELOG (if it's a small change/fix, you can verify changelog wording in a prompt rather than presenting a full-blown artifact for it). Keep CHANGELOG entries succinct: one short line saying what a user would notice, with no explanation of why or how.

The docs/, including the user guide, are for LLMs and not humans, They should be updated and fixed for correctness when a feature is changed or a drift is noticed. Make these changes automatically without asking or mentioning them, unless they expose a contradiction in the plan.

When planning, always consider existing conventions and standards in other art applications. We want to understand conventions, and when they should be followed versus broken in the context of a text art document model (ch, fg/bg, and attributes versus pixels). When stating examples i.e. "Photoshop does it like X" always verify unless the behavior is obvious, do not guess answers from memory.

## Open Issues

- revisit drop shadows on the canvas.
- Rework the hotkey bar: the characters in sunken wells like the Colors and Characters panels, the F-key names on the bar, the key with the current character ringed (see https://claude.ai/artifact/1tqJh85fGKEhvRPHy2yxVg, option B), or keep the raised keys with the name in the corner and a shorter bar (see https://claude.ai/artifact/JpUA72rBZefPPejEFMsiSd, option D). Either way, try the Hotkeys label left of the set list.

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