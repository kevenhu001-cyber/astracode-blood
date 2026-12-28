#!/bin/sh
set -eu

OUT=${1:-evidence/e2e/linux-cli-tui-e2e.mp4}
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
case "$OUT" in
  /*) ;;
  *) OUT="$ROOT/$OUT" ;;
esac
CLI=${ASTRACODE_CLI_BIN:-$ROOT/target/bench/astracode}
TUI=${ASTRACODE_TUI_BIN:-$ROOT/target/bench/astracode-tui}
REPO=/tmp/astracode-cli-video-repo
HOME_FIXTURE=/tmp/astracode-cli-video-home
mkdir -p "$(dirname "$OUT")"

if [ ! -x "$CLI" ] || [ ! -x "$TUI" ]; then
  echo "CLI/TUI binaries missing: $CLI $TUI" >&2
  exit 1
fi

rm -rf "$REPO" "$HOME_FIXTURE" /tmp/astracode-video-bin
mkdir -p "$REPO" "$HOME_FIXTURE" /tmp/astracode-video-bin
cp /tmp/layout-light-home/config.json "$HOME_FIXTURE/config.json"
ln -s "$CLI" /tmp/astracode-video-bin/astracode
ln -s "$TUI" /tmp/astracode-video-bin/astracode-tui
cd "$REPO"
git init -q
printf 'cli tui fixture\n' > README.md
git add README.md
git -c user.name=bench -c user.email=bench@example.invalid commit -qm init

for wid in $(wmctrl -l 2>/dev/null | awk '/Google Chrome|Konsole/ { print $1 }'); do wmctrl -ic "$wid" 2>/dev/null || true; done
sleep 0.5
ffmpeg -hide_banner -loglevel error -y \
  -f x11grab -video_size 2560x1920 -framerate 20 -i "${DISPLAY:-:0.0}" \
  -vf scale=1280:960 -c:v libx264 -preset veryfast -pix_fmt yuv420p "$OUT" &
REC=$!
cleanup() {
  kill -INT "$REC" 2>/dev/null || true
  wait "$REC" 2>/dev/null || true
  for wid in $(wmctrl -l 2>/dev/null | awk '/Konsole/ { print $1 }'); do wmctrl -ic "$wid" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM
sleep 1.0

konsole --workdir "$REPO" -e bash >/tmp/astracode-cli-video-konsole.log 2>&1 &
sleep 1.7
WID=$(xdotool search --class konsole 2>/dev/null | tail -1)
xdotool windowactivate "$WID"
xdotool windowsize "$WID" 100% 100%
sleep 0.5

# Real CLI version, model inventory, autonomous coding run, output, and persisted session inventory.
xdotool type --delay 18 'export ASTRACODE_HOME=/tmp/astracode-cli-video-home'
xdotool key Return
xdotool type --delay 18 '/tmp/astracode-video-bin/astracode version'
xdotool key Return
sleep 0.6
xdotool type --delay 18 '/tmp/astracode-video-bin/astracode models'
xdotool key Return
sleep 0.8
xdotool type --delay 18 '/tmp/astracode-video-bin/astracode -p "write cli" --cwd /tmp/astracode-cli-video-repo --always-approve'
xdotool key Return
sleep 3.0
xdotool type --delay 18 'cat hello.txt'
xdotool key Return
sleep 0.8
xdotool type --delay 18 '/tmp/astracode-video-bin/astracode sessions list --cwd /tmp/astracode-cli-video-repo'
xdotool key Return
sleep 1.2

# Real interactive TUI: prompt, permission approval, token usage, then quit.
xdotool type --delay 18 '/tmp/astracode-video-bin/astracode-tui'
xdotool key Return
sleep 1.8
xdotool type --delay 20 'write tui'
xdotool key Return
sleep 1.8
xdotool key y
sleep 3.0
xdotool type --delay 20 '/usage'
xdotool key Return
sleep 1.0
xdotool key ctrl+q
sleep 1.0

kill -INT "$REC" 2>/dev/null || true
wait "$REC" 2>/dev/null || true
trap - EXIT INT TERM
for wid in $(wmctrl -l 2>/dev/null | awk '/Konsole/ { print $1 }'); do wmctrl -ic "$wid" 2>/dev/null || true; done
if [ ! -s "$OUT" ]; then
  echo "recording missing or empty: $OUT" >&2
  exit 1
fi
printf 'recorded %s\n' "$OUT"
