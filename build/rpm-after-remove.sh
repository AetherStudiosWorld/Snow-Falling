#!/bin/sh
# $1 is 0 on uninstall, 1 on upgrade — keep files during an upgrade
if [ "$1" = "0" ]; then
  rm -f /usr/bin/winter-night
  rm -rf /usr/share/gnome-shell/extensions/qishki-kecha-windows@qishkikecha.uz
fi
