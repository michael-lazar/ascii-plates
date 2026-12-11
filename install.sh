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

fail() {
  echo "Could not install Ascii Plates: $*" >&2
  exit 1
}

[ "$(uname -s)" = Darwin ] || fail "this installer is for macOS."
[ -w "$dir" ] || fail "$dir is not writable."

tag=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" |
  sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1)
[ -n "$tag" ] || fail "no release found at github.com/$repo."
version=${tag#v}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# The zip rather than the .dmg: ditto unpacks it in one step, keeping the
# app's signature, with no disk image to mount.
echo "Downloading Ascii Plates ${version}…"
curl -fL --progress-bar -o "$tmp/app.zip" \
  "https://github.com/$repo/releases/download/$tag/ascii-plates-$version-mac-universal.zip" ||
  fail "the download failed."
ditto -x -k "$tmp/app.zip" "$tmp" || fail "the download could not be unpacked."
[ -d "$tmp/Ascii Plates.app" ] || fail "the download has no Ascii Plates.app."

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

rm -rf "$app"
mv "$tmp/Ascii Plates.app" "$app"
echo "Installed Ascii Plates $version in $dir."
