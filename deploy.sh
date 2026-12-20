#!/bin/bash
set -euo pipefail
DEST=/home/asebemna/public_html/app.asebem-nationale.ma
[ -d "$DEST" ] || { echo "Dossier du sous-domaine absent"; exit 1; }
cd "$(dirname "$0")"
rm -rf "$DEST/_expo" "$DEST/assets"
tar --exclude=./.git --exclude=./.cpanel.yml --exclude=./deploy.sh -cf - . | tar --no-overwrite-dir -xf - -C "$DEST"
# Lisible par le serveur web : le dépôt cloné est en 0700, le site doit rester en 0755 / 0644
chmod 755 "$DEST"
find "$DEST/_expo" "$DEST/assets" -type d -exec chmod 755 {} +
find "$DEST/_expo" "$DEST/assets" -type f -exec chmod 644 {} +
chmod 644 "$DEST/index.html" "$DEST/android.html" "$DEST/.htaccess"
echo "Espace membre déployé dans $DEST"
