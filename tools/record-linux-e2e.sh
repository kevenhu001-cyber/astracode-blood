#!/bin/sh
set -eu

OUT=${1:-evidence/e2e/linux-desktop-e2e.mp4}
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
case "$OUT" in
  /*) ;;
  *) OUT="$ROOT/$OUT" ;;
esac
BIN=${ASTRACODE_DESKTOP_BIN:-$ROOT/target/bench/astracode-desktop}
REPO=/tmp/astracode-video-repo
HOME_FIXTURE=/tmp/astracode-video-home
mkdir -p "$(dirname "$OUT")"

if [ ! -x "$BIN" ]; then
  echo "desktop binary missing: $BIN" >&2
  exit 1
fi

rm -rf "$REPO" "$HOME_FIXTURE"
mkdir -p "$REPO" "$HOME_FIXTURE"
cp /tmp/layout-light-home/config.json "$HOME_FIXTURE/config.json"
python3 - <<'PY'
import json
p = "/tmp/astracode-video-home/config.json"
d = json.load(open(p))
d["workspaces"] = ["/tmp/astracode-video-repo"]
d["theme"] = "light"
if len(d.get("models", [])) == 1:
    second = dict(d["models"][0])
    second["id"] = "mock-model-large"
    second["display_name"] = "Mock GPT Large"
    d["models"].append(second)
json.dump(d, open(p, "w"), indent=2)
PY
cd "$REPO"
git init -q
printf 'video fixture\n' > README.md
git add README.md
git -c user.name=bench -c user.email=bench@example.invalid commit -qm init

pkill -x astracode-deskt 2>/dev/null || true
for wid in $(wmctrl -l 2>/dev/null | awk '/Google Chrome|Konsole/ { print $1 }'); do wmctrl -ic "$wid" 2>/dev/null || true; done
sleep 0.4
ffmpeg -hide_banner -loglevel error -y \
  -f x11grab -video_size 2560x1920 -framerate 20 -i "${DISPLAY:-:0.0}" \
  -vf scale=1280:960 -c:v libx264 -preset veryfast -pix_fmt yuv420p "$OUT" &
REC=$!
cleanup() {
  kill -INT "$REC" 2>/dev/null || true
  wait "$REC" 2>/dev/null || true
  pkill -x astracode-deskt 2>/dev/null || true
}
trap cleanup EXIT INT TERM
sleep 1.0

cd "$REPO"
ASTRACODE_HOME="$HOME_FIXTURE" ASTRACODE_UI_SCALE=1.6 nohup "$BIN" >/tmp/astracode-video-app.log 2>&1 &
APP_PID=$!
sleep 2.3
WID=$(xdotool search --pid "$APP_PID" 2>/dev/null | tail -1)
xdotool windowactivate "$WID"
xdotool windowsize "$WID" 100% 100%
sleep 0.6

# First prompt, real permission approval, file edit, and diff review.
xdotool mousemove 1200 820 click 1
xdotool type --delay 24 'write hello'
xdotool key Return
sleep 2.0
xdotool mousemove 1937 1525 click 1
sleep 3.0

# Real persistent PTY: inspect the file written by the agent.
xdotool mousemove 572 1810 click 1
sleep 1.0
xdotool mousemove 1000 1700 click 1
xdotool type --delay 24 'cat hello.txt'
xdotool key Return
sleep 1.4

# Model picker and switching.
xdotool mousemove 977 1395 click 1
sleep 0.7
xdotool mousemove 900 1172 click 1
sleep 1.0

# Settings surface, including real Appearance theme switching.
xdotool mousemove 100 1810 click 1
sleep 1.4
xdotool mousemove 98 407 click 1
sleep 1.6
xdotool mousemove 2115 262 click 1
sleep 1.8
xdotool mousemove 1958 262 click 1
sleep 1.1
xdotool mousemove 105 105 click 1
sleep 1.0

# Restart the app while recording and restore the persisted chat.
pkill -x astracode-deskt 2>/dev/null || true
sleep 0.8
cd "$REPO"
ASTRACODE_HOME="$HOME_FIXTURE" ASTRACODE_UI_SCALE=1.6 nohup "$BIN" >/tmp/astracode-video-app-restart.log 2>&1 &
APP_PID=$!
sleep 2.2
WID=$(xdotool search --pid "$APP_PID" 2>/dev/null | tail -1)
xdotool windowactivate "$WID"
xdotool windowsize "$WID" 100% 100%
sleep 0.5
xdotool mousemove 100 610 click 1
sleep 1.8

# Leave the restored session visible long enough to verify recovery.
sleep 1.2

kill -INT "$REC" 2>/dev/null || true
wait "$REC" 2>/dev/null || true
trap - EXIT INT TERM
pkill -x astracode-deskt 2>/dev/null || true
if [ ! -s "$OUT" ]; then
  echo "recording missing or empty: $OUT" >&2
  exit 1
fi
printf 'recorded %s\n' "$OUT"
