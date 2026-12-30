#!/bin/sh
# Capture a real write_file edit chain in the Linux desktop for ZCode edit-tool measurement.
set -u
ROOT=/home/ubuntu/repos/astracode-blood
BIN=${1:-/tmp/astracode-edittool}
OUT=${2:-/tmp/edittool-probe}
FIX=${3:-/tmp/edittool-fixture}
REPO=$FIX/repo
HOME_DIR=$FIX/home
PROMPT=${PROMPT:-edit measure fixture}
rm -rf "$FIX"; mkdir -p "$OUT" "$REPO" "$HOME_DIR"
printf 'hello read chip\n' > "$REPO/hello.txt"
git -C "$REPO" init -q; git -C "$REPO" add hello.txt; git -C "$REPO" -c user.name=f -c user.email=f@x commit -qm init
cat > "$HOME_DIR/config.json" <<EOC
{"providers":[{"id":"mock","kind":"openai","base_url":"http://127.0.0.1:18231/v1","api_key_env":"","api_key":"mock-key","enabled":true}],"models":[{"id":"mock-model","provider_id":"mock","model":"mock-model","display_name":"Mock Model","context_window":128000,"input_cost_per_million":1.25,"output_cost_per_million":2.5,"reasoning":true,"enabled":true}],"default_model":"mock-model","theme":"dark","permission_mode":"always-approve","permission_allow":[],"permission_deny":[],"reasoning_effort":"xhigh","terminal_inherit_profile":true,"side_pane_width":520.0,"sidebar_width":264.0,"sidebar_view":"projects","file_nav_width":240.0,"mcp_servers":[],"workspaces":["$REPO"]}
EOC
mkdir -p /tmp/icons /tmp/assets/fonts
cp "$ROOT"/assets/icons/*.rgba /tmp/icons/ 2>/dev/null || true
cp "$ROOT"/assets/fonts/* /tmp/assets/fonts/ 2>/dev/null || true
pid=$(ps -eo pid,args | awk '$2=="python3" && $3=="scripts/mock_openai.py" {print $1}' | head -1); [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
(cd "$ROOT" && nohup python3 scripts/mock_openai.py >"$OUT/mock.log" 2>&1 &)
sleep .5
pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}'); [ -n "$pids" ] && kill $pids 2>/dev/null || true; sleep .3
cd "$REPO" && ASTRACODE_HOME="$HOME_DIR" ASTRACODE_UI_SCALE=1.0 DISPLAY=:0 XDG_SESSION_TYPE=x11 nohup "$BIN" >"$OUT/app.log" 2>&1 &
sleep 3
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1); echo wid:$WID
DISPLAY=:0 xdotool windowactivate --sync "$WID"
geom=$(DISPLAY=:0 xdotool getwindowgeometry "$WID"); echo "$geom"
WX=$(echo "$geom"|sed -n 's/.*Position: \([0-9-]*\),.*/\1/p'); WY=$(echo "$geom"|sed -n 's/.*Position: [0-9-]*,\([0-9-]*\).*/\1/p')
echo "$WX,$WY" > "$OUT/xy"
DISPLAY=:0 xdotool mousemove $((WX+625)) $((WY+375)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .1
DISPLAY=:0 xdotool type --delay 5 "$PROMPT"; sleep .1; DISPLAY=:0 xdotool key Return; sleep 3.2
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/rest.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousemove $((WX+390)) $((WY+208)); sleep .7
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/hover.png" >/dev/null 2>&1
# Expand the row using its chevron/summary hit area.
DISPLAY=:0 xdotool mousemove $((WX+340)) $((WY+208)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .55
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/open.png" >/dev/null 2>&1
# Click the file chip. This must open the real Review pane rather than expanding/collapsing the row.
DISPLAY=:0 xdotool mousemove $((WX+390)) $((WY+208)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .8
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/review.png" >/dev/null 2>&1
# Close the Review side pane, then click the file chip again and verify it reopens the real review surface.
DISPLAY=:0 xdotool mousemove $((WX+1254)) $((WY+24)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .55
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/closed.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousemove $((WX+390)) $((WY+208)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .8
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/reopened.png" >/dev/null 2>&1
