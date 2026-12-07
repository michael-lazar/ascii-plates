# Web build issues

Where the browser build differs from the desktop app. The working list,
in the order it is being taken, is at
https://claude.ai/artifact/T2nqjxAVRyVXRDgvyX2WPZ; the first sweep, with
screenshots (Chrome 157, Firefox 143 and Safari 26.6 on macOS, build
a74eeb4), is at https://claude.ai/artifact/CnUJwgqRzrxS5ChSMZ9qqN. IDs are
that sweep's: H high, M medium, L low, N new on main since, U asked for
since.

What the browser version does differently on purpose, or cannot help,
is listed for users in the user guide, under
[In a browser](user-guide.md#in-a-browser). An item settled as a known
difference goes there.

The work is done (Nov 2026): every item below is fixed, settled as by
design, or a known difference, and what remains is to try the by-hand
checks at the foot. The web version ships, at https://ascii-editor.mozz.us
(see [development.md](development.md#the-web-build)).
The old `web-parity` branch fell behind; its fixes that still fit were
carried to main.

## Done

H1a undrawable glyphs hidden in Chrome, H4 pinch and swipe kept on the
canvas, M1 Safari's ruler, M4 Safari's rounded dropdowns, M5 Lookup's
horizontal scrollbar, M2 Firefox's scrollbar colours, M6 Firefox's spin
buttons, L1a no Revert to Saved on the web menu, L4 the 940 by 620
minimum, L3 the generic face named Monospace wherever a family is shown,
M3 no font prompt but from the Font Browser or Refresh, H3 the shortcuts
browsers keep moved to Alt on the web (zoom left to the browser), U1 the
web menu bar drawn from the native menu's template, with submenus, H2
Safari's default drawn in ui-monospace (SF Mono) rather than Courier,
with the rest of H2 accepted: plates may differ between browsers, and a
browser that will not list fonts is not worked around, L2 Cmd+V pasting
from the browser's paste event with no prompt (image paste dropped), L1b
saving in place in Chromium and Download elsewhere, H1b Firefox and
Safari listing characters no font draws, and L5 Safari slowing Character
Lookup's indexing in a background tab, both left as known differences, U2 the page
scrolls below 780 by 620 with the browser's own scrollbars (a
too-small screen was mocked up at
https://claude.ai/artifact/9mNTH2rzvWrXN275nHYEpC and passed over:
scrolling is more honest and already worked). L6, the shipped source maps, is kept on purpose. U3, the radio dot off
centre, happens only under browser zoom (seen at 110%) and is left.

## Open

Nothing from the sweep. What is left is the by-hand checks below, and
anything they turn up.

## The browser pass on main

Driven with Playwright over the production build in Chrome 157, Firefox
and WebKit (Playwright's, which is not Safari and lacks Safari's fonts),
on 29 Nov 2026. Everything new on main since the sweep works in all
three: the Font Browser, the Theme Browser (import, JSON copy, export),
built-in block drawing, the collapsible sidebar, drops (.md opens, a zip
is refused, an image sets the reference), Open Reference Image, animated
PNG export, a 1000 by 1000 canvas, grayscale and the preview, the zoom
readout's fit, and the agent bridge staying out (no outside requests, no
Automation setting). No console errors in any. M1 and M5 still hold.
Drops were synthetic events, so a real drag is still to try by hand, and
so are the keyboard's keys (H3), which Playwright cannot press past the
browser.

One gap it found, N13: the browser build kept no recovery copy, where
the desktop reopens unsaved changes after a crash. Since fixed: the
browser keeps the open document in IndexedDB and reopens it on load
(see done.md).

## By hand

What automation cannot reach, to try in Chrome, Firefox and Safari:

- **Saving in Chrome.** Save asks where the first time, then writes the
  same file; Save As asks again; Revert to Saved reads it back; a file
  chosen in Open asks once for leave to change it. After a reload, Save
  still writes the same file, asking once for leave.
- **The kept copy.** Draw, then reload at once (Cmd+R or the toolbar's
  button), and the change is there. Playwright's own reload loses it in
  Firefox, where a reload started by the page keeps it. Close the tab and
  open the site again; open a second tab, which starts empty. None of
  these asks before leaving; in a window with site data blocked, the
  browser's warning comes up.
- **Safari's face.** A new plate is drawn in SF Mono, not Courier, and
  characters no font has show Safari's missing-character symbols.
- **Dropping a real file.** A .plate opens, a .txt or .ans imports, an
  image becomes the reference image; with unsaved changes, the question
  comes first.
- **Pasting from another app** with Cmd+V, with no prompt or Paste
  button, and from Edit ▸ Paste, which may show one.
- **Typing beyond plain keys.** Dead keys (Option+E, then E), Option
  characters (Option+8), an input method, and the system's emoji
  palette.
- **The trackpad in Safari.** A pinch zooms only the canvas, and a
  sideways swipe never goes Back.
- **Other platforms.** Windows and Linux, where the accelerator is Ctrl
  and Ctrl+Alt can be AltGr; and a tablet, for touch.

## On a tablet

What the touch work (Dec 2026) could only reason about, to try on an
iPad in Safari and on an Android tablet in Chrome:

- A tap on the canvas with any tool but Text brings up no keyboard, and
  the page does not zoom in.
- A double tap on the Pan tool's button fits the canvas, and does not
  zoom the page.
- Pinch and two-finger pan on the canvas; a two-finger tap undoes and a
  three-finger tap redoes; a still press and hold with the Brush picks.
- With an Apple Pencil, the pencil draws and a finger pans; a palm
  resting on the screen draws nothing.
- With Scribble on, the pencil draws on the canvas and is not taken as
  handwriting, with every tool but Text.
- With the Text tool, the keyboard comes up over the foot of the window
  and nothing in the window moves or resizes.
- Closing the keyboard opens no list: not Theme, not Hotkey Set.
- A press and hold on the chrome brings up no Copy bubble, and holding the
  status bar's character shows it magnified.
- Dragging a panel by its title, the Preview window's edges, and holding a
  stepper all keep going to the end.
- Add to Home Screen opens it without Safari's bars.
- Held upright, an iPad mini opens with the sidebar collapsed and the
  canvas fitted to the width; turning it round opens the sidebar and fits
  again.
- Shift, Alt and Cmd at the foot of the tool column: held with a thumb
  while drawing, and tapped for one stroke (Shift then a box, a square).

