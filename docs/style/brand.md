# Brand

The program's name, its one line, its icons, and which goes where. The
strings live in `src/ui/brand.ts`, with copies in `electron/main.ts` and
`electron-builder.yml` that have to be kept the same by hand. The words
around them follow [copy.md](copy.md).

## The name

| Form | Text | For |
| --- | --- | --- |
| Fish | `[><((('>]` | Alone, as the first title of the browser's menu bar (a menu holding About and Settings, where the Mac's menu bar has the application menu); a screen reader reads it as the plain name |
| Name | `[><((('>] Ascii Plates` | Outside the app, where a name is shown without the icon: the README heading, the GitHub description, package listings, terminal output, release titles, a signature inside an export |
| Plain name | `Ascii Plates` | Inside the app, where the system shows it, and in running text: window and tab titles, the name under the web build's home-screen icon, the macOS menu bar and Dock, the `.app` and the Start menu entry (`productName`), menu items (_About Ascii Plates_), messages (_not an Ascii Plates document_), and beside the icon: About, and the README header |

**Ascii**, in mixed case. It reads as the program's name rather than a
claim about the character set, which the tagline would then contradict.

**The fish is typed, never an emoji.** `[><((('>]` is seven ASCII
characters, so it prints the same in a proportional font, a terminal, a
commit message and a plain-text email, with nothing to fall back. The emoji
fish belongs to the icon, and the two never sit on one line.

**The fish or the icon, never both.** The icon is the fish, so where the
icon is shown the name goes without its own: About has the icon over the
plain name, and its title bar says _About Ascii Plates_.

**`productName` is the plain name.** It names the `.app` folder, the Start
menu entry and the uninstaller, and macOS takes the menu bar's name from
it; each of those has to sort and type like any other program. The data
folder is pinned to `ascii-plates` separately, so the name can change
without leaving settings behind.

## The tagline

> A Unicode art editor for plain text and ANSI.

Under the name and version in About, the README and the GitHub description, and as the
package description. Unicode art is the craft's name throughout the copy,
since the program draws emoji and CJK as well as ASCII.

## The icons

| Icon | Drawing | Files |
| --- | --- | --- |
| App | The fish emoji between two heavy black corner marks on a white tile, in Apple's rounded square | `build/icon.icns`, `icon.ico`, `icon.png`; `src/ui/assets/app-icon-large*.png` for About |
| `.plate` document | A page with a folded corner carrying the same mark, and _PLATE_ under it from 48 pixels up | `build/plate.icns`, `plate.ico` |
| Web favicon | The AA mark from [ascii.mozz.us](https://ascii.mozz.us), white on navy (`#000080`) where the site's is white on red | `public/favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`; the last two are also the home-screen icons in `public/manifest.webmanifest` |

The corners stay at every size, down to 16 pixels: they are what make it a
picture rather than an emoji. The fish is Noto Color Emoji, which may be
shipped under the SIL Open Font License; Apple's emoji may not be used in
an icon. The web build lives on ascii.mozz.us, so it carries that site's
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
the license (Human Software License 1.0.0).

About is the app's own dialog on every platform. On a Mac it is the first
item in the application menu, as the system's About would be, but it opens
the same dialog as Help ▸ About elsewhere: the system's panel set the few
strings it was given in three sizes and two typefaces, and could not make
the repository a link.
