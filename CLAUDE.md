Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the deprecated roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

When planning features, use artifacts to explore the tradeoffs, options, and UI. Build the proposed UI elements directly in the artifact (avoid using screenshots) using the real app's chrome. The artifact document itself should be styled normally (don't make the whole thing retro). Always give options and toggles to make the artifact interactive.

When a feature involves or changing copy, always propose 3 options for each, so I can choose my preferred wording or suggest changes. Use existing conventions and the copy guide to justify decisions. This includes copy for the CHANGELOG (if it's a small change/fix, you can verify changelog wording in a prompt rather than presenting a full-blown artifact for it).

The docs/, including the user guide, are for LLMs and not humans, They should be updated and fixed for correctness when a feature is changed or a drift is noticed. Make these changes automatically without asking or mentioning them, unless they expose a contradiction in the plan.

When planning, always consider existing conventions and standards in other art applications. We want to understand conventions, and when they should be followed versus broken in the context of a text art document model (ch, fg/bg, and attributes versus pixels).

## Open Issues

- consider adding color palette to the left sidebar (see https://claude.ai/artifact/U7YZKtvwQ5nzMogKrkc8Gf)
- Convert Default Colors to Palette, Remove Colors and Remove Attributes: undoable whole-document commands grouped with Clear Canvas in the Document menu, in place of a No color mode (see https://claude.ai/artifact/AyjBajcLEaKCKZmUpwKwxF; copy picks and notes are in its `copy` collection). Supersedes the No color, then convert proposal (https://claude.ai/artifact/AfciD2yyz238nRR5qedV7A, option C). Fill and Replace still tell Default apart from the slot it looks like; the interim rule proposed was to match by look and write by value (see https://claude.ai/artifact/PB457Rvn466pTFDqNjBYwD).

## Parked Issues

- Warn before saving over a .plate that changed on disk since it was opened.
- User character palettes: named, ordered character grids shown in the picker (see https://claude.ai/artifact/7aXThC8C5y6Tw2egsCPbYA, option D).
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md)).
- A splash screen or welcome dialog.
- A hand-placed gradient tool: a character or colour ramp laid across a selection.
- Document Info (title, author, group, date, comments) stored in the .plate, written as SAUCE on ANSI and text chunks on PNG (see https://claude.ai/artifact/CcFUCBpURWZiBGFvTfkdPn).
- Select Similar: select cells by character or colour, touching or layer-wide, then fill, delete, recolour or replace.
- An `install.sh` one-liner for macOS that downloads the release zip into `/Applications`, avoiding the Gatekeeper dialog.
