#!/bin/sh
# Capture a real pending tool permission chain in the Linux desktop for ZCode permission measurement.
set -u
ROOT=/home/ubuntu/repos/astracode-blood
BIN=${1:-/tmp/astracode-permission}
OUT=${2:-/tmp/permission-probe}
FIX=${3:-/tmp/permission-fixture}
PROMPT=${4:-permission measurement fixture}
SUCCESS_TEXT=${5-hello from integration}
SUCCESS_FILE=${6:-hello.txt}
SUCCESS_RECURSIVE_DIR=${7-}
REPO=$FIX/repo
HOME_DIR=$FIX/home
rm -rf "$FIX"; mkdir -p "$OUT" "$REPO" "$HOME_DIR" "$REPO/.astra/skills/validation-skill"
printf 'hello permission\n' > "$REPO/hello.txt"
printf 'Validation skill instructions.\nUse deterministic skill output.\n' > "$REPO/.astra/skills/validation-skill/SKILL.md"
cat > "$HOME_DIR/config.json" <<EOC
{"providers":[{"id":"mock","kind":"openai","base_url":"http://127.0.0.1:18231/v1","api_key_env":"","api_key":"mock-key","enabled":true}],"models":[{"id":"mock-model","provider_id":"mock","model":"mock-model","display_name":"Mock Model","context_window":128000,"input_cost_per_million":1.25,"output_cost_per_million":2.5,"reasoning":true,"enabled":true}],"default_model":"mock-model","theme":"dark","permission_mode":"default","permission_allow":[],"permission_deny":[],"reasoning_effort":"xhigh","terminal_inherit_profile":true,"side_pane_width":520.0,"sidebar_width":264.0,"sidebar_view":"projects","file_nav_width":240.0,"mcp_servers":[{"id":"validation-mcp","kind":"streamable-http","url":"http://127.0.0.1:18234/mcp","command":"","args":[],"token_env":"","env_names":[],"env_values":[],"header_names":[],"header_values":[],"enabled":true}],"workspaces":["$REPO"]}
EOC
mkdir -p /tmp/icons /tmp/assets/fonts
cp "$ROOT"/assets/icons/*.rgba /tmp/icons/ 2>/dev/null || true
cp "$ROOT"/assets/fonts/* /tmp/assets/fonts/ 2>/dev/null || true
fuser -k 18235/tcp >/dev/null 2>&1 || true
tavpid=$(ps -eo pid,args | awk '$2=="python3" && $3 ~ /mock_tavily\.py/ {print $1}' | head -1); [ -n "$tavpid" ] && kill "$tavpid" 2>/dev/null || true
mcppid=$(ps -eo pid,args | awk '$2=="python3" && $3=="scripts/mock_mcp_http.py" {print $1}' | head -1); [ -n "$mcppid" ] && kill "$mcppid" 2>/dev/null || true
pid=$(ps -eo pid,args | awk '$2=="python3" && $3=="scripts/mock_openai.py" {print $1}' | head -1); [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
(cd "$REPO" && nohup python3 -m http.server 18235 --bind 127.0.0.1 >"$OUT/web.log" 2>&1 &)
(cd "$ROOT" && nohup python3 scripts/mock_tavily.py >"$OUT/tavily.log" 2>&1 &)
(cd "$ROOT" && nohup python3 scripts/mock_mcp_http.py >"$OUT/mock-mcp.log" 2>&1 &)
(cd "$ROOT" && nohup python3 scripts/mock_openai.py >"$OUT/mock.log" 2>&1 &)
sleep .5
curl -fsS --max-time 2 http://127.0.0.1:18235/hello.txt 2>/dev/null | grep -q 'hello permission' || { echo 'web permission fixture server did not start' | tee "$OUT/real-write.txt"; exit 1; }
pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}'); [ -n "$pids" ] && kill $pids 2>/dev/null || true; sleep .3
cd "$REPO" && ASTRACODE_HOME="$HOME_DIR" TAVILY_API_KEY=mock-key TAVILY_BASE_URL=http://127.0.0.1:18236/search ASTRACODE_UI_SCALE=1.0 DISPLAY=:0 XDG_SESSION_TYPE=x11 nohup "$BIN" >"$OUT/app.log" 2>&1 &
sleep 3
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1); echo wid:$WID | tee "$OUT/interaction.log"
DISPLAY=:0 xdotool windowactivate --sync "$WID"
geom=$(DISPLAY=:0 xdotool getwindowgeometry "$WID"); echo "$geom" | tee -a "$OUT/interaction.log"
WX=$(echo "$geom"|sed -n 's/.*Position: \([0-9-]*\),.*/\1/p'); WY=$(echo "$geom"|sed -n 's/.*Position: [0-9-]*,\([0-9-]*\).*/\1/p')
echo "$WX,$WY" > "$OUT/xy"
DISPLAY=:0 xdotool mousemove $((WX+625)) $((WY+375)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .1
DISPLAY=:0 xdotool type --delay 5 "$PROMPT"; sleep .1; DISPLAY=:0 xdotool key Return; sleep 3.0
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/permission.png" >/dev/null 2>&1
# Hovering an unselected row uses the exact browser-composited five-percent hover fill.
DISPLAY=:0 xdotool mousemove $((WX+600)) $((WY+541)); sleep .45
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/hover2.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousemove 20 20; sleep .25
# Clicking an unselected row selects it without submitting.
echo "click row2 at $((WX+600)),$((WY+541))" >> "$OUT/interaction.log"
DISPLAY=:0 xdotool mousemove $((WX+600)) $((WY+541)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .4
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/selected2.png" >/dev/null 2>&1
echo "click row3 at $((WX+600)),$((WY+582))" >> "$OUT/interaction.log"
DISPLAY=:0 xdotool mousemove $((WX+600)) $((WY+582)); sleep .1; DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1; sleep .4
DISPLAY=:0 xdotool mousemove 20 20; sleep .2
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/selected3.png" >/dev/null 2>&1
# Keyboard arrow navigation wraps from option 3 back to option 1.
DISPLAY=:0 xdotool key Down; sleep .65
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/keywrap.png" >/dev/null 2>&1
# Enter submits the selected Allow option and the real tool must run.
DISPLAY=:0 xdotool key Return; sleep 3.0
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/after-enter.png" >/dev/null 2>&1
TARGET="$REPO/$SUCCESS_FILE"
case "$SUCCESS_FILE" in /*) TARGET="$SUCCESS_FILE" ;; esac
if [ -n "$SUCCESS_RECURSIVE_DIR" ] && grep -R -q "$SUCCESS_TEXT" "$SUCCESS_RECURSIVE_DIR" 2>/dev/null; then
  echo "real permission approval produced $SUCCESS_TEXT" | tee "$OUT/real-write.txt"
elif [ -n "$SUCCESS_RECURSIVE_DIR" ]; then
  echo "real permission approval did not produce $SUCCESS_TEXT" | tee "$OUT/real-write.txt"
  exit 1
elif [ -z "$SUCCESS_TEXT" ]; then
  echo "real permission approval submitted; post-approval screenshot is the execution evidence" | tee "$OUT/real-write.txt"
elif grep -q "$SUCCESS_TEXT" "$TARGET" 2>/dev/null; then
  echo "real permission approval produced $SUCCESS_TEXT" | tee "$OUT/real-write.txt"
else
  echo "real permission approval did not produce $SUCCESS_TEXT" | tee "$OUT/real-write.txt"
  exit 1
fi
