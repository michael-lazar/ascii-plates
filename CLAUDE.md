Always commit changes as you go.

Work directly on main unless directed otherwise.

This application is alpha level! You can break compatability without migrations.

The docs are indexed in [docs/README.md](docs/README.md): the user guide, development, the deprecated roadmap, the style guides and the record of what was done.

Do not edit README.md without asking first. It is written by hand.

Issues will be added by hand as I think of them, you can edit this section as you go and commit everything in here.

## Open Issues

- add a replace brush tool (scoped at https://claude.ai/artifact/8Un5nBFEhhC1GmjTokTdii: a mode on the brush, line, box and ellipse; carrier still open; the options bar to scroll rather than clip when too long)
- change the default mode for shape tools from outline to fill

## Parked Issues

- Warn before saving over a .plate that changed on disk since it was opened.
- User character palettes: named, ordered character grids shown in the picker (see https://claude.ai/artifact/7aXThC8C5y6Tw2egsCPbYA, option D).
- Brushes (see [docs/design/brushes.md](docs/design/brushes.md)).
- A splash screen or welcome dialog.
- A hand-placed gradient tool: a character or colour ramp laid across a selection.
- Document Info (title, author, group, date, comments) stored in the .plate, written as SAUCE on ANSI and text chunks on PNG (see https://claude.ai/artifact/CcFUCBpURWZiBGFvTfkdPn).
- Select Similar: select cells by character or colour, touching or layer-wide, then fill, delete, recolour or replace.
- An `install.sh` one-liner for macOS that downloads the release zip into `/Applications`, avoiding the Gatekeeper dialog.
