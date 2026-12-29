# Development

Building, testing and packaging, and where the code lives. The rules
for how the app looks and reads are in [style/](style/).

## Where the code lives

```
src/core/     the document model and every operation on it, framework-free
src/render/   canvas renderer, cell metrics, PNG export
src/state/    editor store and pointer gestures
src/ui/       React components
src/workers/  background work: Character Lookup's index
electron/     desktop main and preload processes
scripts/      the generators for the Unicode catalogue and width tables
src/agent/    the agent bridge: what a document answers, DOM-free
cli/          the `plates` command
.claude/skills/ascii-plates/   what Claude is told, and recipes to run
.claude/skills/summary/        /summary: what was worked on in a period, from git
```

`src/core` has no dependency on React or on the DOM, and neither does the
renderer — it draws through a narrow `Canvas2D` interface, which is what lets
the same code serve the screen and the PNG export, and lets the tests record
draw calls without a browser.

## Running it

```sh
npm run electron:dev     # the desktop app, reloading as you edit
npm run electron:start   # the desktop app, built once, as it ships
npm run dev              # the web build, in the browser
```

`electron:dev` serves the renderer from Vite, so an edit under `src/`
reaches the open window as soon as it is saved: hot-swapped where React
can keep the component's state, reloaded where it cannot. An edit under
`electron/` rebuilds the main and preload processes and restarts the app,
since those cannot be swapped under it. Quitting the app stops the server.
Only one copy of the app runs at a time, so quit any other first.

## The agent bridge

The bridge lets Claude Code read and change the open documents. Why it
is built the way it is is in
[design/agent-bridge.md](design/agent-bridge.md).

```sh
npm run build:cli        # build the plates command into dist-cli/
npm link                 # optional: put `plates` on the PATH
ln -s "$PWD/.claude/skills/ascii-plates" ~/.claude/skills/ascii-plates
                         # optional: the skill, from a terminal opened anywhere
```

Then turn on Settings ▸ General ▸ Allow control from other programs in the
app, and `plates windows` should list what is open. `electron:dev` does
not rebuild the command, so run `build:cli` again after changing
`cli/` or `src/agent/`.

A request travels in three hops:

- **`cli/plates.ts`** turns a command line into one JSON request and
  sends it to the socket in the app's data folder (`agent.sock`, or the
  path in `ASCII_PLATES_SOCKET`). With `--file` and no window holding
  that file, it answers the request itself against the file.
- **`electron/main.ts`**, under "agent bridge", picks the window and
  answers what is about windows: `windows`, `open`, `close`, `command`,
  `key`, `screenshot`. The rest it hands to the window's page.
- **`src/agent/agent.ts`** answers against that window's store. What
  only a page can do, the PNGs and the font questions, is in
  `src/ui/agentHost.ts`.

A script runs with the names made in `src/agent/script.ts`. Add a name
there and it must be declared in
`.claude/skills/ascii-plates/recipes/globals.d.ts` too, which is what
lets `npm run typecheck` check the recipes: a store method renamed under
one fails there. A new store method that replaces the document, or loses
anything else Undo cannot bring back, goes in `DESTRUCTIVE` in
`script.ts`.

The socket is the whole of the exposure: whatever can open it can change
every open document. It is readable by its owner only, exists only while
the setting is on, and `ASCII_PLATES_AGENT=1` turns it on for a test run
without touching the setting.

## Cached data

What the app works out from the machine by itself and keeps between
launches -- which characters the fonts draw, Character Lookup's index -- is
cached data, and is kept apart from anything the user made or chose:

- It is stored under an `ascii-plates.cache.` name, in local storage or
  IndexedDB, so it can be told from documents and preferences at a glance.
- It is listed in `src/ui/caches.ts`, with how to clear it, so Help ▸ Clear
  Cached Data clears it in every open window. A new cache goes on that list.
- Clearing it loses nothing but the time to work it out again, which the
  app does when it next needs it, without a restart.

## The .plate format

A `.plate` written by any release, or by any build of main, must keep
opening, and look as it did. `src/core/format.ts` reads every version up
to `FORMAT_VERSION`: a field missing from an older file takes the value
that gives the picture it had (not necessarily today's default for a new
plate), and a renamed field is read under its old name as well. A change
to what is written bumps the version and adds a frozen file for it in
`src/core/fixtures/`; `format.test.ts` opens each one, and fails if the
newest is not written back byte for byte or the version has no file.
Version 10 is the first a release wrote (0.1.0).

Settings, recovery copies and other state the app keeps for itself are
not covered: they can change shape without a migration.

## Checks

```sh
npm run check        # typecheck, lint, unit + component tests
npm run check:all    # the above, then the end-to-end suite
npm test             # unit + component tests
npm run test:unit    # the DOM-free suite only, in node
npm run test:components   # the jsdom suite only
npm run test:coverage
npm run test:e2e     # builds, then drives the real Electron app
npm run lint         # biome, covers formatting too
```

Tests come in three layers:

- **Unit** (`src/**/*.test.ts`) — the core model, the gesture layer and the
  renderer, all DOM-free and run in plain node.
- **Component** (`src/**/*.dom.test.tsx`) — React mounted against jsdom, for
  the panels, the bars, the canvas and the keyboard. `src/test/setup.ts`
  fills in the browser APIs jsdom lacks, including a recording 2D context so
  a test can assert on what was drawn.
- **End-to-end** (`e2e/*.spec.ts`) — Playwright driving the packaged desktop
  app: draw, save to disk, reopen, export, close. `e2e/agent.spec.ts`
  runs the real `plates` command against it. `e2e/app.ts` handles the
  things that make Electron awkward to automate — the blocking native alert,
  the single-instance lock, and the user profile. The app runs with its
  window hidden so a run does not take over the screen; set
  `ASCII_PLATES_HEADLESS=0` to watch one happen.

Reach for the layer that covers the change. `npm test` is a few seconds and
covers everything short of the Electron host; the end-to-end suite is worth
the wait when the host, the file paths or the window lifecycle are involved.

There is no CI. The layers are run locally during development, `npm run
check:all` for the lot.

### The Unicode test plate

Some things no test can judge: whether a glyph fits its cell in a given
font, whether box lines meet, whether a ZWJ sequence falls apart.
`test-plates/unicode.plate` is for checking those by eye. Open it after a
change to fonts, widths, drawing or export and look it over. It has every
assigned character in a hundred-odd blocks, the emoji with every skin tone,
flags, keycaps and joined sequences, width traps, blanks, private use,
colour ramps and every attribute. Each sample sits on its own alternating
background, so ink that leaves its cell shows. Controls, lone surrogates
and bidi overrides are on a layer of their own, Hazards, which can be
hidden to tell a drawing problem from one they cause.

The plate is written by `npm run generate:test-plate`, which lays it out
with the app's own grid and width code. Change the script, not the plate,
and run it again.

### Screenshots

`node scripts/screenshots.ts`, after `npm run build:all`, drives the
desktop app on a blank canvas and writes PNGs to `screenshots/`, which git
ignores: whole windows at several sizes, in a few themes and with each of
the app's own windows open (`windows/`), and those windows and the sidebar
panels cut out alone (`dialogs/`, `panels/`). macOS takes the whole-window
shots itself, so they carry its rounded corners and shadow; the cut-outs
are given the same. The windows appear on screen while it runs, and the
terminal needs the Screen Recording permission. macOS only.

## Packaging

```sh
npm run package:mac         # .dmg and .zip for arm64 and x64
npm run package:win         # NSIS installer and portable .exe
npm run package:linux       # AppImage and .deb
npm run package:all         # all three
```

Artifacts land in `release/`, which each of these empties first
(`npm run clean:release`), so it only ever holds the latest build. Run
`package:all` to keep every platform's together. The macOS builds are one
per architecture, `mac-arm64` and `mac-x64`, rather than universal: a
universal app carries Electron twice, which made the 0.1.0 download 228 MB
against 121 MB for one architecture. Chromium's locales are cut to English
(`electronLanguages`), as the app is.

Signing is configured but inert without a certificate. With none present,
an `afterPack` hook ad-hoc signs the bundle, which is enough for a locally
built app to launch. To produce something distributable, set `CSC_LINK` and
`CSC_KEY_PASSWORD` for the Developer ID certificate, and `APPLE_ID`,
`APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` for notarization. Without
notarization, a DMG that has been downloaded will be blocked by Gatekeeper
even though a locally built one opens fine.

`install.sh`, at the root, is the way around that until there is a
certificate: `curl -fsSL https://raw.githubusercontent.com/michael-lazar/ascii-plates/main/install.sh | sh`
finds the latest release, downloads the `mac-arm64.zip` or `mac-x64.zip` for the Mac's chip with curl,
which leaves no quarantine flag, quits a running copy and puts the app in
`/Applications`. `ASCII_PLATES_INSTALL_DIR` installs it elsewhere, for
trying the script without touching the real one.

Every build is stamped with the time it was made and its commit, from
`vite.config.ts`. In the browser, About shows them under the name in
place of a version (_Deployed 2026-11-30 14:05 EST_, _Commit ad1189e_), in
the reader's time zone; _Report an Issue_
puts the commit in the issue; and the web build carries them in
`version.json`.

Every build also carries `licenses/`: the notices for what Ascii Plates
ships that it did not write. The hand-written ones are in
`public/licenses` (the Fluent tool icons, MIT; the Permanent Marker face
of the ascii.mozz.us link, Apache 2.0) and are copied as they are.
`npm-packages.txt` is generated by `scripts/vite-licenses.ts` from the
npm packages whose code ended up in the bundle (today React, React DOM
and scheduler), so it follows the dependencies; a bundled package with
no license file stops the build. The Electron main process and the
`plates` command bundle no npm packages. Something new that is not an
npm package, such as a font or an icon set, needs its own file in
`public/licenses`.

The app icon, the `.plate` document icon and the web build's favicons are
generated by `npm run generate:icon`, which draws each size rather than
scaling one master so the border stays crisp at 16px. It needs a local
Chrome and the network (for the fish's font, JetBrains Mono); the
output is committed, so packaging does not. What each icon is, and why, is
in [style/brand.md](style/brand.md).

## The web build

The browser version is served at https://ascii-editor.mozz.us from the
homelab's apps container, as static files under
`/srv/apps/ascii-plates/public`. To deploy:

```sh
npm run deploy:web                          # from here, or
tools/app-deploy ascii-plates               # from ../homelab
tools/app-deploy ascii-plates -e ref=v0.2.0 # a tag or commit; to roll back, an older one
```

The playbook (`ansible/playbooks/deploy-ascii-plates.yml` in the homelab
repo) builds on this machine, never on the server: it clones `main` (or
`ref`) from GitHub into a temporary folder, so only what has been pushed
is built, runs `npm ci` and `npm run build` there, and copies `dist/`
across. The hashed files in `assets/` are added beside the old ones and
`index.html` goes last, so a tab left open through a deploy can still load
the old build's chunks. Files in `assets/` older than 30 days are removed.
It runs no tests.

Check a deploy with `curl https://ascii-editor.mozz.us/version.json`.
`public/robots.txt` keeps search engines out.

## Cutting a release

1. `npm run check:all`: typecheck, lint, and all three layers of tests.
2. Set the version in `package.json`, and write the version's section
   of `CHANGELOG.md` by hand from the commits since the last tag.
3. Commit, tag `vX.Y.Z`, and push the commit and the tag.
4. `npm run package:mac`. Releases ship the macOS build only; the Windows
   and Linux targets are configured but not published.
5. `gh release create vX.Y.Z --title X.Y.Z --notes "…"` with the `.dmg`
   and `.zip` from `release/`, the notes taken from the version's
   changelog section. The zip is what `install.sh` downloads, under
   exactly that name. The `.blockmap` and `latest-mac.yml` files are for
   auto-update, which the app does not have, and are left off.
6. `npm run deploy:web -- -e ref=vX.Y.Z`.
