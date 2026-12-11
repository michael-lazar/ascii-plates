#!/bin/sh
# Installs the latest Ascii Plates for macOS in /Applications:
#
#   curl -fsSL https://raw.githubusercontent.com/michael-lazar/ascii-plates/main/install.sh | sh
#
# The app is not notarized, so a copy downloaded in a browser is quarantined
# and Gatekeeper refuses to open it. curl does not quarantine what it
# downloads, so the app installed here opens like any other.
set -eu

repo="michael-lazar/ascii-plates"
dir="${ASCII_PLATES_INSTALL_DIR:-/Applications}"
app="$dir/Ascii Plates.app"
# Beside the app, so the last step is a rename on one volume.
new="$dir/.Ascii Plates.app.new"
old="$dir/.Ascii Plates.app.old"

fail() {
  echo "Could not install Ascii Plates: $*" >&2
  exit 1
}

# All of it in a function, called on the last line: piped into sh, a script
# cut off mid-download defines part of a function and runs nothing.
main() {
  [ "$(uname -s)" = Darwin ] || fail "this installer is for macOS."
  [ -w "$dir" ] || fail "$dir is not writable."

  tag=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" |
    sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1)
  [ -n "$tag" ] || fail "no release found at github.com/$repo."
  version=${tag#v}

  # The chip, not the shell: uname -m says x86_64 under Rosetta.
  if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then arch=arm64; else arch=x64; fi

  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp" "$new"' EXIT

  # The zip rather than the .dmg: ditto unpacks it in one step, keeping the
  # app's signature, with no disk image to mount.
  echo "Downloading Ascii Plates ${version}…"
  curl -fL --progress-bar -o "$tmp/app.zip" \
    "https://github.com/$repo/releases/download/$tag/ascii-plates-$version-mac-$arch.zip" ||
    fail "the download failed."
  ditto -x -k "$tmp/app.zip" "$tmp" || fail "the download could not be unpacked."
  [ -d "$tmp/Ascii Plates.app" ] || fail "the download has no Ascii Plates.app."
  # The signature seals every file in the bundle, so this catches one that is
  # missing or changed.
  codesign --verify --deep --strict "$tmp/Ascii Plates.app" 2>/dev/null ||
    fail "the downloaded app is damaged."

  rm -rf "$new" "$old"
  mv "$tmp/Ascii Plates.app" "$new" || fail "the app could not be copied to $dir."

  # Quit the copy being replaced. It asks about unsaved changes as usual, so
  # wait while they are dealt with.
  if pgrep -xq "Ascii Plates"; then
    echo "Quitting Ascii Plates…"
    osascript -e 'tell application "Ascii Plates" to quit' >/dev/null 2>&1 || true
    i=0
    while pgrep -xq "Ascii Plates"; do
      i=$((i + 1))
      [ "$i" -le 60 ] || fail "Ascii Plates is still open. Quit it and try again."
      sleep 1
    done
  fi

  # The old copy is moved aside rather than deleted, and put back if the new
  # one cannot take its place.
  if [ -e "$app" ]; then
    mv "$app" "$old" || fail "the installed app could not be replaced."
  fi
  if ! mv "$new" "$app"; then
    [ ! -e "$old" ] || mv "$old" "$app"
    fail "the app could not be put in place. The installed copy is unchanged."
  fi
  rm -rf "$old"

  echo "Installed Ascii Plates $version in $dir."
}

main
