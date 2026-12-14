#!/usr/bin/env bash
# Installs the latest fork release as an AppImage for this user, with a desktop entry. The AppImage updates itself on
# any distribution; the .deb updates only through dpkg, so a .deb unpacked by hand (on Arch, say) never updates.
# The file name carries no version: electron-updater then replaces it in place and the desktop entry stays valid.
set -euo pipefail

REPO=XavierClavel/superset-private
RELEASE="https://github.com/$REPO/releases/latest/download"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
INSTALL_DIR="${SUPERSET_INSTALL_DIR:-$DATA_HOME/superset}"
APP="$INSTALL_DIR/Superset.AppImage"

manifest=$(curl -fsSL "$RELEASE/latest-linux.yml")
appimage=$(sed -n "s/^ *- url: \(.*\.AppImage\)$/\1/p" <<<"$manifest")
sha512=$(grep -A1 -F -- "- url: $appimage" <<<"$manifest" | sed -n "s/^ *sha512: //p")

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
echo "Downloading $appimage"
curl -fL --progress-bar -o "$tmp/Superset.AppImage" "$RELEASE/$appimage"
echo "$(base64 -d <<<"$sha512" | od -An -vtx1 | tr -d ' \n')  $tmp/Superset.AppImage" | sha512sum -c --quiet
chmod +x "$tmp/Superset.AppImage"

(cd "$tmp" && ./Superset.AppImage --appimage-extract '*.desktop' >/dev/null && ./Superset.AppImage --appimage-extract 'usr/share/icons/*' >/dev/null)

mkdir -p "$INSTALL_DIR" "$DATA_HOME/applications" "$DATA_HOME/icons"
mv -f "$tmp/Superset.AppImage" "$APP"
cp -r "$tmp/squashfs-root/usr/share/icons/." "$DATA_HOME/icons/"
sed -E "s|^Exec=[^ ]+( --no-sandbox)?|Exec=$APP --no-sandbox|" "$tmp"/squashfs-root/*.desktop >"$DATA_HOME/applications/superset.desktop"
update-desktop-database "$DATA_HOME/applications" 2>/dev/null || true

echo "Installed $APP. If Superset is running, quit it and open it again."
