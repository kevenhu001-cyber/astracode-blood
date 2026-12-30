#!/bin/sh
# Capture a long inline diff and exercise its real nested vertical scroll viewport.
set -u
ROOT=/home/ubuntu/repos/astracode-blood
BIN=${1:-/tmp/astracode-inlinediff}
OUT=${2:-/tmp/inlinediff-long}
FIX=${3:-/tmp/inlinediff-long-fixture}
REPO=$FIX/repo
# Reuse the deterministic mock-desktop launcher, then replace the initial file before launch is not possible,
# so this script mirrors the fixture setup with a long initial file.
HOME_DIR=$FIX/home
rm -rf "$FIX"; mkdir -p "$OUT" "$REPO/src" "$HOME_DIR"
python3 - "$REPO/hello.txt" <<'PY'
import sys
with open(sys.argv[1],'w') as f:
    for i in range(1,31): f.write(f'line {i} original\n')
PY
printf 'nested\n' > "$REPO/src/nested.txt"
git -C "$REPO" init -q; git -C "$REPO" add hello.txt src/nested.txt; git -C "$REPO" -c user.name=f -c user.email=f@x commit -qm init
cat > "$HOME_DIR/config.json" <<EOC
{"providers":[{"id":"mock","kind":"openai","base_url":"http://127.0.0.1:18231/v1","api_key_env":"","api_key":"mock-key","enabled":true}],"models":[{"id":"mock-model","provider_id":"mock","model":"mock-model","display_name":"Mock Model","context_window":128000,"input_cost_per_million":1.25,"output_cost_per_million":2.5,"reasoning":true,"enabled":true}],"default_model":"mock-model","theme":"dark","permission_mode":"always-approve","permission_allow":[],"permission_deny":[],"reasoning_effort":"xhigh","terminal_inherit_profile":true,"side_pane_width":520.0,"sidebar_width":264.0,"sidebar_view":"projects","file_nav_width":240.0,"mcp_servers":[],"workspaces":["$REPO"]}
EOC
pid=$(ps -eo pid,args | awk '$2=="python3" && $3=="scripts/mock_openai.py" {print $1}' | head -1); [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
(cd "$ROOT" && nohup python3 scripts/mock_openai.py >"$OUT/mock.log" 2>&1 &)
sleep .5
pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}'); [ -n "$pids" ] && kill $pids 2>/dev/null || true; sleep .3
cd "$REPO" && ASTRACODE_HOME="$HOME_DIR" ASTRACODE_UI_SCALE=1.0 DISPLAY=:0 XDG_SESSION_TYPE=x11 nohup "$BIN" >"$OUT/app.log" 2>&1 &
sleep 3
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
[ -z "$WID" ] && { echo 'Astracode window did not open' >&2; exit 1; }
DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
geom=$(DISPLAY=:0 xdotool getwindowgeometry "$WID")
WX=$(echo "$geom"|sed -n 's/.*Position: \([0-9-]*\),.*/\1/p'); WY=$(echo "$geom"|sed -n 's/.*Position: [0-9-]*,\([0-9-]*\).*/\1/p')
echo "$WX,$WY" > "$OUT/xy"
DISPLAY=:0 xdotool mousemove $((WX+625)) $((WY+375)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .1
DISPLAY=:0 xdotool type --delay 5 'make file'; sleep .1; DISPLAY=:0 xdotool key Return; sleep 2.4
DISPLAY=:0 xdotool mousemove $((WX+340)) $((WY+210)); sleep .12; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
sleep .9
DISPLAY=:0 xdotool mousemove $((WX+430)) $((WY+300)); sleep .15
"$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh" "$OUT/long-top.png" >/dev/null 2>&1
# Real vertical wheel input inside the nested diff viewport.
DISPLAY=:0 xdotool click --repeat 5 --delay 40 5
sleep .5
"$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh" "$OUT/long-scrolled.png" >/dev/null 2>&1
