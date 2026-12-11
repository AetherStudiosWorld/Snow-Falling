#!/bin/sh
APP="/opt/Winter Night"

# `winter-night` on the PATH, and the setuid sandbox helper Electron expects
ln -sf "$APP/winter-night" /usr/bin/winter-night
chmod 4755 "$APP/chrome-sandbox" 2>/dev/null || true

# Installs the GNOME Shell extension system-wide (each user enables it themselves)
EXT=/usr/share/gnome-shell/extensions/qishki-kecha-windows@qishkikecha.uz
mkdir -p "$EXT"
cp -f "$APP/resources/gnome-extension/"* "$EXT/"
