#!/bin/sh
# Real Linux X11 validation for the generated ZCode user-input collapse adapter.
# Requires an Astracode desktop binary, xdotool, ffmpeg, git, and a writable X session.
# The script creates its own temporary git workspace and mock-provider Astracode home.
set -u
BIN=${BIN:-/tmp/astracode-collapse}
OUT=${OUT:-/tmp/usercollapse}
mkdir -p "$OUT"
FIXTURE_ROOT=${FIXTURE_ROOT:-/tmp/astracode-collapse-fixture}
REPO="$FIXTURE_ROOT/repo"
HOME_DIR="$FIXTURE_ROOT/home"
mkdir -p "$REPO" "$HOME_DIR"
if [ ! -d "$REPO/.git" ]; then
  printf 'fixture\n' > "$REPO/README.md"
  git -C "$REPO" init -q
  git -C "$REPO" add README.md
  git -C "$REPO" -c user.name=fixture -c user.email=fixture@example.invalid commit -qm init
fi
cat > "$HOME_DIR/config.json" <<EOF2
{
  "providers": [
    { "id": "mock", "kind": "openai", "base_url": "http://127.0.0.1:18231/v1", "api_key_env": "", "api_key": "mock-key", "enabled": true }
  ],
  "models": [
    { "id": "mock-model", "provider_id": "mock", "model": "mock-model", "display_name": "Mock Model", "context_window": 128000, "input_cost_per_million": 1.25, "output_cost_per_million": 2.5, "reasoning": true, "enabled": true }
  ],
  "default_model": "mock-model",
  "theme": "dark",
  "permission_mode": "default",
  "permission_allow": [],
  "permission_deny": [],
  "reasoning_effort": "xhigh",
  "terminal_inherit_profile": true,
  "side_pane_width": 520.0,
  "sidebar_width": 264.0,
  "sidebar_view": "projects",
  "file_nav_width": 240.0,
  "mcp_servers": [],
  "workspaces": ["$REPO"]
}
EOF2
kill_app() {
  pids=$(ps -eo pid,args | awk -v b="$BIN" '$2==b {print $1}')
  [ -n "$pids" ] && kill $pids 2>/dev/null || true
  sleep .4
}
launch() {
  kill_app
  cd "$REPO" && ASTRACODE_HOME="$HOME_DIR" ASTRACODE_UI_SCALE=1.0 DISPLAY=:0 XDG_SESSION_TYPE=x11 nohup "$BIN" >/tmp/astracode-collapse-validation.log 2>&1 &
  sleep 3
}
geom_xy() {
  w=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
  geom=$(DISPLAY=:0 xdotool getwindowgeometry $w)
  x=$(echo "$geom"|sed -n 's/.*Position: \([0-9-]*\),.*/\1/p')
  y=$(echo "$geom"|sed -n 's/.*Position: [0-9-]*,\([0-9-]*\).*/\1/p')
  ww=$(echo "$geom"|sed -n 's/.*Geometry: \([0-9]*\)x.*/\1/p')
  hh=$(echo "$geom"|sed -n 's/.*Geometry: [0-9]*x\([0-9]*\).*/\1/p')
}
start_recording() {
  geom_xy
  ffmpeg -hide_banner -loglevel error -y -f x11grab -framerate 30 -video_size "${ww}x${hh}" -i ":0.0+${x},${y}" -t 2.2 "$1" >/dev/null 2>&1 &
  echo $! > "$2"
}
click_rel() {
  geom_xy
  DISPLAY=:0 xdotool mousemove $((x+$1)) $((y+$2))
  sleep .08
  DISPLAY=:0 xdotool mousedown 1
  sleep .1
  DISPLAY=:0 xdotool mouseup 1
}
measure() {
  python3 /home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/measure_blood_user_message.py "$1" > "$2"
}
point_from_collapsed() {
  python3 - "$1" <<'PY'
import json,sys
m=json.load(open(sys.argv[1]))
left=m['fill_run']['left']; width=m['fill_run']['width']; top=m['top_border']['y']; scale=m['scale']
print(round((left+width/2)/scale), round((top+13+120-12)/scale))
PY
}
point_from_expanded() {
  python3 - "$1" <<'PY'
import json,sys
m=json.load(open(sys.argv[1]))
left=m['fill_run']['left']; width=m['fill_run']['width']; bottom=m['bottom_border']['y']; scale=m['scale']
print(round((left+width/2)/scale), round((bottom-25)/scale))
PY
}
launch
click_rel 773 378
sleep .3
DISPLAY=:0 xdotool type --delay 4 'this opening line is intentionally long enough to force the user bubble to its maximum width while we validate the native collapsing behavior with exact geometry'
for line in two three four five six seven; do
  DISPLAY=:0 xdotool key shift+Return
  sleep .06
  DISPLAY=:0 xdotool type --delay 4 "line $line"
done
sleep .2
DISPLAY=:0 xdotool key Return
sleep 4
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/user-input-collapsed-dark.png" >/dev/null 2>&1
measure "$OUT/user-input-collapsed-dark.png" "$OUT/collapsed-measurement.json"
set -- $(point_from_collapsed "$OUT/collapsed-measurement.json")
start_recording "$OUT/user-input-expansion.mp4" "$OUT/recording.pid"
sleep .2
click_rel "$1" "$2"
wait $(cat "$OUT/recording.pid") 2>/dev/null || true
sleep .2
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/user-input-expanded-dark.png" >/dev/null 2>&1
measure "$OUT/user-input-expanded-dark.png" "$OUT/expanded-measurement.json"
set -- $(point_from_expanded "$OUT/expanded-measurement.json")
click_rel "$1" "$2"
sleep 1
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/user-input-recollapsed-dark.png" >/dev/null 2>&1
measure "$OUT/user-input-recollapsed-dark.png" "$OUT/recollapsed-measurement.json"
python3 /home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/compare_user_input_collapse_measurement.py "$OUT/collapsed-measurement.json" "$OUT/expanded-measurement.json" "$OUT/recollapsed-measurement.json" > "$OUT/comparison.raw" 2>"$OUT/compare.err"
echo collapse-validation-done
