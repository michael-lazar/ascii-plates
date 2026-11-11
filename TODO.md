# To do

Current work. Add items here; what is parked waits under "Not yet but
likely next", and what is finished moves to [DONE.md](DONE.md).

Always commit changes as you go.

## Notes on layers

## Open

- I want to disable the guides by default
- I want to do a pass over the character picker in general
  - When searching characters, it should somehow indicate that the search is active and the category is not (you cannot search inside of a specific category).
  - If I select a system font like "jgs_Font", I know it only implements like 100 characters, but the character picker still shows 9713. Do I need an option to allow / not allow falling back to other fonts for missing characters?

## Parked

- Open the macOS Colors window from System Picker… in the colour window.
  It opens Chromium's own picker, since Electron has no way to the native
  one. Doable through AppleScript's `choose color` from the main process
  (modal, macOS only) or a native add-on (live, but a native build step).
  Parked: the Chromium picker is fine for now.
- Revisit all of the help dialogs and their wording.
