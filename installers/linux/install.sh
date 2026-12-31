#!/usr/bin/env bash
set -eu
SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/.local/share/pomolife"
APPS="$HOME/.local/share/applications"

case "$(uname -m)" in
  x86_64) BIN=pomolife-x64 ;;
  aarch64|arm64) BIN=pomolife-arm64 ;;
  *) echo "Sorry, this processor type is not supported: $(uname -m)"; exit 1 ;;
esac

mkdir -p "$DEST" "$APPS"
install -m 755 "$SRC/$BIN" "$DEST/pomolife"
install -m 644 "$SRC/resources.neu" "$SRC/icon.png" "$DEST/"

cat > "$APPS/pomolife.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=PomoLife
Comment=Pomodoro timer and task list
Exec="$DEST/pomolife"
Path=$DEST
Icon=$DEST/icon.png
Terminal=false
Categories=Utility;
DESKTOP

echo "PomoLife is installed. Look for it in your applications menu."
if ! { /sbin/ldconfig -p 2>/dev/null | grep -qE 'libwebkit2gtk-4\.(0\.so\.37|1\.so\.0)'; }; then
  echo
  echo "One system library is still needed (WebKitGTK). Install it once, while online:"
  echo "  Ubuntu, Debian, Mint:  sudo apt install libwebkit2gtk-4.1-0"
  echo "  Fedora:                sudo dnf install webkit2gtk4.1"
  echo "  Arch, Manjaro:         sudo pacman -S webkit2gtk-4.1"
fi
