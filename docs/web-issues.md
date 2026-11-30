# Web build issues

Where the browser build differs from the desktop app. The working list,
in the order it is being taken, is at
https://claude.ai/artifact/T2nqjxAVRyVXRDgvyX2WPZ; the first sweep, with
screenshots (Chrome 157, Firefox 143 and Safari 26.6 on macOS, build
a74eeb4), is at https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN. IDs are
that sweep's: H high, M medium, L low, N new on main since, U asked for
since.

Whether to ship a web version at all is still open: it depends on how close
these get to parity. The work is on main; the old `web-parity` branch fell
behind and its fixes that still fit were carried over.

## Done

H1a undrawable glyphs hidden in Chrome, H4 pinch and swipe kept on the
canvas, M1 Safari's ruler, M4 Safari's rounded dropdowns, M5 Lookup's
horizontal scrollbar, M2 Firefox's scrollbar colours, M6 Firefox's spin
buttons, L1a no Revert to Saved on the web menu, L4 the 940 by 620
minimum, L3 the generic face named Monospace wherever a family is shown,
M3 no font prompt but from the Font Browser or Refresh, U2 the page
scrolls below 780 by 620 with the browser's own scrollbars (a
too-small screen was mocked up at
https://claude.ai/artifact/9mNTH2rzvWrXN275nHYEpC and passed over:
scrolling is more honest and already worked). L6, the shipped source maps, is kept on purpose. U3, the radio dot off
centre, happens only under browser zoom (seen at 110%) and is left.

## Open

- **U1** The web menu bar has no submenus, so it flattens the desktop's
  Paste Mode, Text Cursor and Theme submenus and runs long. Give it
  submenus, built from the desktop's menu tree in `electron/menu.ts`.
- **H3** Browsers take some of the app's shortcuts (Cmd+N everywhere,
  Cmd+Shift+N in Chrome, Cmd+Shift+P in Firefox, Cmd+1-9, Cmd+, and Cmd+O
  in Safari), and the menu keys and Cmd+Shift+I are new since.
- **L2** Paste reads the clipboard API, which can prompt; the `paste`
  event would not.
- **H2** Safari draws plates in Courier, and Firefox and Safari cannot
  change the font. Measuring which installed face `monospace` is would
  also let Chrome read the system font's characters, where the Font
  Browser now says it could not.
- **L1b** Save downloads a new file each time; Chrome could save in place.
- **H1b** Firefox and Safari cannot tell a missing glyph.
- **L5** Safari slows Character Lookup's indexing in the background.
  Likely left.

## The browser pass on main

Driven with Playwright over the production build in Chrome 157, Firefox
and WebKit (Playwright's, which is not Safari and lacks Safari's fonts),
on 29 Nov 2026. Everything new on main since the sweep works in all
three: the Font Browser, the Theme Editor (import, JSON copy, export),
built-in block drawing, the collapsible sidebar, drops (.md opens, a zip
is refused, an image sets the reference), Open Reference Image, animated
PNG export, a 1000 by 1000 canvas, grayscale and the preview, the zoom
readout's fit, and the agent bridge staying out (no outside requests, no
Automation setting). No console errors in any. M1 and M5 still hold.
Drops were synthetic events, so a real drag is still to try by hand, and
so are the keyboard's keys (H3), which Playwright cannot press past the
browser.

One gap it found:

- **N13** The browser build keeps no recovery copy. On the desktop,
  unsaved changes are written to a recovery copy and reopened after a
  crash; in the browser a closed or crashed tab loses them, with only the
  leave-page warning before.
