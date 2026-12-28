#!/bin/sh
set -eu
VERSION=${1:-0.1.0}
CLI=${2:-target/bin/astracode}
TUI=${3:-target/bin/astracode-tui}
DESKTOP=${4:-target/bin/astracode-desktop}
OUT=${5:-target/astracode-${VERSION}-linux-x86_64.AppImage}
APPIMAGETOOL=${6:-}
ROOT=$(mktemp -d)
trap 'rm -rf "$ROOT"' EXIT
APPDIR="$ROOT/Astracode.AppDir"
mkdir -p "$APPDIR/usr/bin" "$APPDIR/usr/lib" "$APPDIR/usr/share/applications"
cp "$CLI" "$APPDIR/usr/bin/astracode"
cp "$TUI" "$APPDIR/usr/bin/astracode-tui"
cp "$DESKTOP" "$APPDIR/usr/bin/astracode-desktop-bin"
if [ -d assets/fonts ]; then
  mkdir -p "$APPDIR/usr/bin/fonts"
  cp assets/fonts/*.otf assets/fonts/INTER-LICENSE.txt "$APPDIR/usr/bin/fonts/"
fi
if [ -d assets/icons ]; then
  mkdir -p "$APPDIR/usr/bin/icons"
  cp assets/icons/*.rgba assets/icons/APPS-SDK-UI-LICENSE.txt assets/icons/LUCIDE-LICENSE.txt assets/icons/MATERIAL-ICONS-LICENSE.txt "$APPDIR/usr/bin/icons/"
fi

# Bundle the non-glibc runtime closure reported by the platform dynamic linker.
# glibc itself remains a system dependency, matching normal AppImage practice.
ldd "$DESKTOP" | awk '/=> \// { print $3 } /^\// { print $1 }' | sort -u | while read -r lib; do
  base=$(basename "$lib")
  case "$base" in
    ld-linux*|ld-musl*|libc.so*|libm.so*|libdl.so*|libpthread.so*|librt.so*|libutil.so*|libresolv.so*|linux-vdso*) ;;
    *) cp -L "$lib" "$APPDIR/usr/lib/$base" ;;
  esac
done

cat > "$APPDIR/AppRun" <<'LAUNCHER'
#!/bin/sh
HERE=$(dirname "$(readlink -f "$0")")
if [ -z "${XDG_RUNTIME_DIR:-}" ]; then
  XDG_RUNTIME_DIR="$HOME/.cache/astracode-runtime"
  mkdir -p "$XDG_RUNTIME_DIR"
  chmod 700 "$XDG_RUNTIME_DIR" 2>/dev/null || true
  export XDG_RUNTIME_DIR
fi
export LD_LIBRARY_PATH="$HERE/usr/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "$HERE/usr/bin/astracode-desktop-bin" "$@"
LAUNCHER
chmod 755 "$APPDIR/AppRun" "$APPDIR/usr/bin/astracode" "$APPDIR/usr/bin/astracode-tui" "$APPDIR/usr/bin/astracode-desktop-bin"

cat > "$APPDIR/com.github.kevenhu001_cyber.astracode.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=Astracode
Comment=Native AI coding agent
Exec=astracode-desktop-bin
Icon=astracode
Terminal=false
Categories=Development;IDE;
DESKTOP
cp packaging/linux/astracode.png "$APPDIR/astracode.png"
cp packaging/linux/astracode.png "$APPDIR/usr/share/applications/astracode.png"
cp "$APPDIR/com.github.kevenhu001_cyber.astracode.desktop" "$APPDIR/usr/share/applications/com.github.kevenhu001_cyber.astracode.desktop"
mkdir -p "$APPDIR/usr/share/metainfo"
cp packaging/linux/astracode.appdata.xml "$APPDIR/usr/share/metainfo/com.github.kevenhu001_cyber.astracode.appdata.xml"

APPIMAGETOOL_SHA256=${APPIMAGETOOL_SHA256:-e8c1169c4af66c3184d7ee110713d4be04befe671fa358e2c1591ee840553b03}
RUNTIME_SHA256=${APPIMAGE_RUNTIME_SHA256:-617aa77314d57c8b8e4fae9c3f0b35af7b30d5529cb69e98f64f92510ed98a46}
if [ -z "$APPIMAGETOOL" ]; then
  APPIMAGETOOL="$ROOT/appimagetool-x86_64.AppImage"
  curl -fsSL --retry 3 -o "$APPIMAGETOOL" https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage
  echo "$APPIMAGETOOL_SHA256  $APPIMAGETOOL" | sha256sum -c - >/dev/null
  chmod +x "$APPIMAGETOOL"
fi
RUNTIME="$ROOT/runtime-x86_64"
curl -fsSL --retry 3 -o "$RUNTIME" https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64
echo "$RUNTIME_SHA256  $RUNTIME" | sha256sum -c - >/dev/null
mkdir -p "$(dirname "$OUT")"
rm -f "$OUT"
APPIMAGE_EXTRACT_AND_RUN=1 "$APPIMAGETOOL" --runtime-file "$RUNTIME" "$APPDIR" "$OUT"
chmod 755 "$OUT"
echo "$OUT"
