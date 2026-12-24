# Documentation

What each document is for, and when to read it. The project's front page
is the [README](../README.md); the open work, and how to work on the code,
is in [CLAUDE.md](../CLAUDE.md).

## Using the app

- [user-guide.md](user-guide.md) -- the tools, panels, keys and gestures,
  the files Ascii Plates reads and writes, how it behaves on a Mac, and
  what the browser version does differently.

## Working on it

- [development.md](development.md) -- where the code lives, the three
  layers of tests and when to run each, packaging and signing, deploying
  the web build, and cutting a release.
- [roadmap-deprecated.md](roadmap-deprecated.md) -- deprecated, a record
  only. An early list of what was missing; do not work from it. What is
  wanted is in the issues in CLAUDE.md.
- [web-issues.md](web-issues.md) -- where the browser build differs from
  the desktop app, and what is left to make them match.
- [DARK_MODE.md](../DARK_MODE.md) -- the dark appearance's running list
  of what still needs fixing or revisiting, in open and parked issues as
  CLAUDE.md keeps them. The plan is in
  [design/dark-appearance.md](design/dark-appearance.md).
- [done.md](done.md) -- what has been finished, newest first, and why it
  was done that way. Search it before changing a behavior that looks odd:
  the reason is usually here.

## Style guides

Rules to follow when changing what the app looks like or says.

- [style/chrome.md](style/chrome.md) -- the window's colors, bevels, type,
  controls and spacing, as tokens in `src/ui/styles.css`.
- [style/icons.md](style/icons.md) -- how the pixel icons are drawn, their
  palette and budgets, and how to add one.
- [style/copy.md](style/copy.md) -- how labels, tooltips and messages are
  written: names, casing, voice, keys, and a checklist for a new string.
- [style/brand.md](style/brand.md) -- the program's name and tagline, its
  icons and favicon, and which form of the name goes where.

## Design proposals

Written before something was built, and kept as the record of why it
works the way it does.

- [design/initial-plan.md](design/initial-plan.md) -- the original brief
  for the app.
- [design/splines.md](design/splines.md) -- the Spline tool. Built.
- [design/brushes.md](design/brushes.md) -- brush presets and engines. Not
  built yet.
- [design/agent-bridge.md](design/agent-bridge.md) -- controlling the
  running app from a Claude Code terminal, through a local socket, a
  `plates` command and a skill. Built.
- [design/dark-appearance.md](design/dark-appearance.md) -- a light and
  dark appearance for the chrome, following the system. Not built yet.
- [design/stamp.md](design/stamp.md) -- the Stamp tool, which picks up
  cells off the canvas and lays them down, copying or cutting. Built.
- [design/character-lookup.md](design/character-lookup.md) -- how
  Character Lookup finds a character, its benchmark, and what was measured.
  Built.

## Where a new document goes

A rule others must follow goes in `style/`. A proposal for something not
yet built goes in `design/`, with its status at the top; when it is built,
say so there and record what was done in `done.md`. Anything that describes
how to use the app belongs in the user guide.
