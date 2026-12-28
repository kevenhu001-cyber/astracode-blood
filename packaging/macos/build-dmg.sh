#!/bin/sh
set -eu
VERSION=${1:-0.1.0}
BINDIR=${2:-dist/macos-arm64}
OUT=${3:-dist/astracode_${VERSION}_macos_arm64.dmg}
APP="$BINDIR/Astracode.app"
DMGROOT="$BINDIR/dmgroot"
rm -rf "$APP" "$DMGROOT"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/fonts" "$APP/Contents/Resources/icons" "$DMGROOT"
cp "$BINDIR/astracode-desktop" "$APP/Contents/MacOS/astracode-desktop"
cp "$BINDIR/astracode" "$APP/Contents/MacOS/astracode"
cp "$BINDIR/astracode-tui" "$APP/Contents/MacOS/astracode-tui"
if [ -d assets/fonts ]; then
  cp assets/fonts/*.otf assets/fonts/INTER-LICENSE.txt "$APP/Contents/Resources/fonts/"
fi
if [ -d assets/icons ]; then
  cp assets/icons/*.rgba assets/icons/APPS-SDK-UI-LICENSE.txt assets/icons/LUCIDE-LICENSE.txt assets/icons/MATERIAL-ICONS-LICENSE.txt "$APP/Contents/Resources/icons/"
fi
chmod 755 "$APP/Contents/MacOS/astracode-desktop" "$APP/Contents/MacOS/astracode" "$APP/Contents/MacOS/astracode-tui"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Astracode</string>
  <key>CFBundleDisplayName</key><string>Astracode</string>
  <key>CFBundleIdentifier</key><string>dev.astracode.desktop</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>astracode-desktop</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST
cp -R "$APP" "$DMGROOT/Astracode.app"
ln -s /Applications "$DMGROOT/Applications"
dmg_built=0
for attempt in 1 2 3 4 5; do
  rm -f "$OUT"
  if hdiutil create -volname Astracode -srcfolder "$DMGROOT" -ov -format UDZO "$OUT" >/dev/null; then
    dmg_built=1
    break
  fi
  echo "hdiutil create failed (attempt $attempt); retrying" >&2
  sleep $((attempt * 2))
done
if [ "$dmg_built" != 1 ]; then
  echo "hdiutil create failed after 5 attempts" >&2
  exit 1
fi
(cd "$(dirname "$OUT")" && shasum -a 256 "$(basename "$OUT")" > "$(basename "$OUT").sha256")
echo "$OUT"
