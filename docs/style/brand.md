# Brand

The program's name, its one line, its icons, and which goes where. The
strings live in `src/ui/brand.ts`, with copies in `electron/main.ts` and
`electron-builder.yml` that have to be kept the same by hand. The words
around them follow [copy.md](copy.md).

## The name

| Form       | Text                     | For                                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fish       | `[><((('>]`              | Alone, as the first title of the browser's menu bar (a menu holding About and Settings, where the Mac's menu bar has the application menu), where a screen reader reads it as the plain name; and over the plain name in About, hidden from a screen reader                                                                                                               |
| Name       | `[><((('>] Ascii Plates` | Outside the app, where a name is shown without the icon: the README heading, the GitHub description, package listings, terminal output, release titles, a signature inside an export                                                                                                                                                                                      |
| Plain name | `Ascii Plates`           | Inside the app, where the system shows it, and in running text: window and tab titles, the name under the web build's home-screen icon, the macOS menu bar and Dock, the `.app` and the Start menu entry (`productName`), menu items (_About Ascii Plates_), messages (_not an Ascii Plates document_), under the fish in About, and beside the icon in the README header |

**Ascii**, in mixed case. It reads as the program's name rather than a
claim about the character set, which the tagline would then contradict.

**The fish is typed, never an emoji.** `[><((('>]` is nine ASCII
characters, so it prints the same in a proportional font, a terminal, a
commit message and a plain-text email, with nothing to fall back. The icons
follow the same rule: no emoji anywhere.

**The fish or the icon, never both.** The icon carries a fish, so where
the icon is shown the name goes without its own. About shows no icon: the
typed fish, in the dialog's own font, sits over the plain name, and its
title bar says _About Ascii Plates_.

**`productName` is the plain name.** It names the `.app` folder, the Start
menu entry and the uninstaller, and macOS takes the menu bar's name from
it; each of those has to sort and type like any other program. The data
folder is pinned to `ascii-plates` separately, so the name can change
without leaving settings behind.

## The tagline

> A modern unicode art editor.

Under the name in About, the README and the GitHub description, and as the
package description. The craft is unicode art throughout the copy,
since the program draws emoji and CJK as well as ASCII.

## The icons

| Icon              | Drawing                                                                                                             | Files                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| App               | The typed fish `><>` alone, white on ANSI blue water in Apple's rounded square                                      | `build/icon.icns`, `icon.ico`, `icon.png`                                                                                                             |
| `.plate` document | A page with a folded corner carrying the app icon's tile, and _PLATE_ under it from 48 pixels up                    | `build/plate.icns`, `plate.ico`                                                                                                                       |
| Web favicon       | The AA mark from [ascii.mozz.us](https://ascii.mozz.us), white on navy (`#000080`) where the site's is white on red | `public/favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`; the last two are also the home-screen icons in `public/manifest.webmanifest` |

The tile is the canvas: one mark, straight on it, with nothing framed
inside. A plate with a ruled border was tried there, and read as a
placeholder at full size and as clutter at 16 pixels. The water is ANSI
blue (`#0000aa`) as a gradient, `#3030ee` to `#00007c`, with a soft light
from the top left where the tile is large enough to show it; the gradient
and the light give the depth the border was there for. The fish fills
seven tenths of the tile's width. The fish is
JetBrains Mono Bold, under the SIL Open Font License, whose ligature joins
`<>` into a diamond body. The web build lives on ascii.mozz.us, so it carries that site's
mark rather than one of its own, recoloured so its tab tells apart from the
site's.

All of them come from `npm run generate:icon`, which draws each size on a
canvas in Chrome rather than scaling one master; the drawing is
`scripts/icon.html`, and the AA mark's sources are in `scripts/aa-mark`.

## Links

Help carries _Report an Issue_, which opens a new GitHub issue with the
version and the platform already filled in, and _Release Notes_, which
opens the releases page on GitHub. What changed is also kept in
[CHANGELOG.md](../../CHANGELOG.md). About links the repository and
the license (Human Software License 1.0.0), and last credits the tool
icons: _Tool icons from Fluent UI System Icons_, linking Fluent's
repository, over _MIT License, © Microsoft Corporation_. The MIT text
ships with the build in `public/licenses/fluent-ui-system-icons.txt`,
beside the other notices (see [development.md](../development.md)).

In the browser, the fish menu ends with _ascii.mozz.us_, a link home to
the site the web build lives on. It is the one item drawn in another's
style: that site's title, Permanent Marker in red (`#ff0000`) with a
yellow (`#ffff55`) shadow, lit in its DOS blue (`#0000aa`), in every
theme. The face is cut down to the address's letters, in `src/ui/fonts`
under Apache 2.0.

About is the app's own dialog on every platform. On a Mac it is the first
item in the application menu, as the system's About would be, but it opens
the same dialog as Help ▸ About elsewhere: the system's panel set the few
strings it was given in three sizes and two typefaces, and could not make
the repository a link.
