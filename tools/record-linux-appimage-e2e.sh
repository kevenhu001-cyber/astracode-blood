#!/bin/sh
set -eu

OUT=${1:-evidence/e2e/linux-appimage-e2e.mp4}
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
case "$OUT" in
  /*) ;;
  *) OUT="$ROOT/$OUT" ;;
esac
APPIMAGE=${ASTRACODE_APPIMAGE:-$ROOT/target/astracode-0.1.0-linux-x86_64.AppImage}
REPO=/tmp/astracode-appimage-video-repo
HOME_FIXTURE=/tmp/astracode-appimage-video-home
INSTALL_DIR=/tmp/astracode-video-install
mkdir -p "$(dirname "$OUT")"

if [ ! -x "$APPIMAGE" ]; then
  echo "AppImage missing or not executable: $APPIMAGE" >&2
  exit 1
fi

rm -rf "$REPO" "$HOME_FIXTURE" "$INSTALL_DIR"
mkdir -p "$REPO" "$HOME_FIXTURE" "$INSTALL_DIR"
cp /tmp/layout-light-home/config.json "$HOME_FIXTURE/config.json"
python3 - <<'PY'
import json
p = "/tmp/astracode-appimage-video-home/config.json"
d = json.load(open(p))
d["workspaces"] = ["/tmp/astracode-appimage-video-repo"]
d["theme"] = "light"
json.dump(d, open(p, "w"), indent=2)
PY
cd "$REPO"
git init -q
printf 'appimage fixture\n' > README.md
git add README.md
git -c user.name=bench -c user.email=bench@example.invalid commit -qm init
cp "$APPIMAGE" "$INSTALL_DIR/astracode-0.1.0-linux-x86_64.AppImage"
chmod +x "$INSTALL_DIR/astracode-0.1.0-linux-x86_64.AppImage"

for wid in $(wmctrl -l 2>/dev/null | awk '/Google Chrome|Konsole/ { print $1 }'); do wmctrl -ic "$wid" 2>/dev/null || true; done
pkill -x astracode-deskt 2>/dev/null || true
pkill -x astracode-0.1.0 2>/dev/null || true
sleep 0.6
ffmpeg -hide_banner -loglevel error -y \
  -f x11grab -video_size 2560x1920 -framerate 20 -i "${DISPLAY:-:0.0}" \
  -vf scale=1280:960 -c:v libx264 -preset veryfast -pix_fmt yuv420p "$OUT" &
REC=$!
cleanup() {
  kill -INT "$REC" 2>/dev/null || true
  wait "$REC" 2>/dev/null || true
  pkill -x astracode-deskt 2>/dev/null || true
  pkill -x astracode-0.1.0 2>/dev/null || true
  for wid in $(wmctrl -l 2>/dev/null | awk '/Konsole/ { print $1 }'); do wmctrl -ic "$wid" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM
sleep 1.0

konsole --workdir "$REPO" -e bash >/tmp/astracode-appimage-video-konsole.log 2>&1 &
sleep 1.7
WID=$(xdotool search --class konsole 2>/dev/null | tail -1)
xdotool windowactivate "$WID"
xdotool windowsize "$WID" 100% 100%
sleep 0.5

# Show the real portable package, its checksum, then launch it from a clean fixture.
xdotool type --delay 18 'export ASTRACODE_HOME=/tmp/astracode-appimage-video-home'
xdotool key Return
xdotool type --delay 18 'export ASTRACODE_UI_SCALE=1.6'
xdotool key Return
xdotool type --delay 18 'sha256sum /tmp/astracode-video-install/astracode-0.1.0-linux-x86_64.AppImage'
xdotool key Return
sleep 1.1
xdotool type --delay 18 '/tmp/astracode-video-install/astracode-0.1.0-linux-x86_64.AppImage'
xdotool key Return
sleep 3.2
AWID=$(wmctrl -l | awk '$4 == "Astracode" { print $1 }' | tail -1)
if [ -n "$AWID" ]; then
  wmctrl -ia "$AWID"
  xdotool windowsize "$AWID" 100% 100%
fi
sleep 0.8

# Prove the packaged app is functional: real prompt, permission approval, file write, and diff.
xdotool mousemove 1200 820 click 1
xdotool type --delay 24 'write packaged'
xdotool key Return
sleep 2.2
xdotool mousemove 1937 1525 click 1
sleep 3.2

kill -INT "$REC" 2>/dev/null || true
wait "$REC" 2>/dev/null || true
trap - EXIT INT TERM
pkill -x astracode-deskt 2>/dev/null || true
pkill -x astracode-0.1.0 2>/dev/null || true
for wid in $(wmctrl -l 2>/dev/null | awk '/Konsole/ { print $1 }'); do wmctrl -ic "$wid" 2>/dev/null || true; done
if [ ! -s "$OUT" ]; then
  echo "recording missing or empty: $OUT" >&2
  exit 1
fi
printf 'recorded %s\n' "$OUT"
