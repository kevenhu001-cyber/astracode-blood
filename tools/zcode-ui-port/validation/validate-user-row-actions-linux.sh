#!/bin/sh
# Real Linux X11 validation for the generated ZCode user-row copy action adapter.
# Creates its own git workspace and mock-provider Astracode home, then verifies
# geometry, hover state, copied-feedback icon, and the real X11 clipboard.
set -u
ROOT=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
BIN=${BIN:-/tmp/astracode-useractions}
OUT=${OUT:-/tmp/userrowactions}
FIXTURE_ROOT=${FIXTURE_ROOT:-/tmp/astracode-useractions-fixture}
REPO="$FIXTURE_ROOT/repo"
HOME_DIR="$FIXTURE_ROOT/home"
mkdir -p "$OUT" "$REPO" "$HOME_DIR"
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
  "permission_mode": "auto",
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
mkdir -p /tmp/icons
cp "$ROOT/../../../assets/icons/"*.rgba /tmp/icons/ 2>/dev/null || true
CLIPREAD="$OUT/xcb_clipread"
if [ ! -x "$CLIPREAD" ]; then
  cc -O2 -o "$CLIPREAD" "$ROOT/xcb_clipread.c" $(pkg-config --cflags --libs xcb) || exit 1
fi
kill_app() {
  for w in $(DISPLAY=:0 xdotool search --name '^Astracode$' 2>/dev/null); do
    DISPLAY=:0 xdotool windowclose "$w" 2>/dev/null || true
  done
  pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}')
  [ -n "$pids" ] && kill $pids 2>/dev/null || true
  sleep .5
}
launch() {
  kill_app
  cd "$REPO" && ASTRACODE_HOME="$HOME_DIR" ASTRACODE_UI_SCALE=1.0 DISPLAY=:0 XDG_SESSION_TYPE=x11 nohup "$BIN" >"$OUT/app.log" 2>&1 &
  sleep 3
}
capture() {
  "$ROOT/capture-linux-window.sh" "$1" >/dev/null 2>&1
}
click_exact() {
  DISPLAY=:0 xdotool mousemove "$1" "$2"
  sleep .08
  DISPLAY=:0 xdotool mousedown 1
  sleep .09
  DISPLAY=:0 xdotool mouseup 1
}
launch
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
[ -n "$WID" ] && DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
sleep .5
PROMPT='copy geometry validation prompt'
geom=$(DISPLAY=:0 xdotool getwindowgeometry "$WID" 2>/dev/null || true)
WX=$(echo "$geom" | sed -n 's/.*Position: \([0-9-]*\),.*/\1/p')
WY=$(echo "$geom" | sed -n 's/.*Position: [0-9-]*,\([0-9-]*\).*/\1/p')
[ -n "$WX" ] && [ -n "$WY" ] && click_exact $((WX + 625)) $((WY + 375)) || true
sleep .15
[ -n "$WID" ] && DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
[ -n "$WX" ] && [ -n "$WY" ] && click_exact $((WX + 625)) $((WY + 375)) || true
sleep .25
DISPLAY=:0 xdotool type --delay 5 "$PROMPT"
sleep .15
DISPLAY=:0 xdotool key Return
sleep 2.0
capture "$OUT/user-row-actions-rest.png"
python3 "$ROOT/measure_blood_user_message.py" "$OUT/user-row-actions-rest.png" > "$OUT/bubble-measurement.json" 2>"$OUT/bubble-measure.err" || {
  echo 'bubble measurement failed' >&2
  cat "$OUT/bubble-measure.err" >&2
  kill_app
  exit 1
}
CENTER=$(python3 - "$OUT/bubble-measurement.json" <<'PY'
import json,sys
m=json.load(open(sys.argv[1]))
scale=float(m.get('scale',1.0))
right=(m['fill_run']['right']+2.0*scale)/scale
bottom=m['top_border']['y']/scale+float(m['outer_height_logical'])
x=int(round((right-12.0)*scale))
y=int(round((bottom+4.0+12.0)*scale))
print(x,y)
PY
)
set -- $CENTER
CX=$1
CY=$2
SX=$((WX + CX))
SY=$((WY + CY))
DISPLAY=:0 xdotool mousemove "$SX" "$SY"
sleep .55
capture "$OUT/user-row-actions-hover.png"
python3 "$ROOT/measure_blood_user_row_actions.py" "$OUT/user-row-actions-hover.png" "$OUT/bubble-measurement.json" > "$OUT/actions-measurement.json" 2>"$OUT/actions-measure.err" || {
  echo 'actions measurement failed' >&2
  cat "$OUT/actions-measure.err" >&2
  kill_app
  exit 1
}
click_exact "$SX" "$SY"
sleep .35
capture "$OUT/user-row-actions-copied.png"
"$CLIPREAD" > "$OUT/clipboard.txt" 2>"$OUT/clipboard.err" || true
python3 - "$OUT/user-row-actions-rest.png" "$OUT/user-row-actions-hover.png" "$CX" "$CY" "$OUT/icon-visibility.json" <<'PYVIS'
import json,sys
from PIL import Image
out={}
for label,path in [('rest',sys.argv[1]),('hover',sys.argv[2])]:
    im=Image.open(path).convert('RGB')
    cx=int(sys.argv[3]); cy=int(sys.argv[4])
    count=0
    nonbg=0
    max_channel=0
    for y in range(max(0,cy-12),min(im.height,cy+13)):
        for x in range(max(0,cx-12),min(im.width,cx+13)):
            r,g,b=im.getpixel((x,y))
            if r>180 and g>180 and b>180:
                count+=1
            if (r,g,b)!=(22,22,22):
                nonbg+=1
            max_channel=max(max_channel,r,g,b)
    out[label+'_light_icon_pixels']=count
    out[label+'_non_background_pixels']=nonbg
    out[label+'_max_channel']=max_channel
open(sys.argv[5],'w').write(json.dumps(out,indent=2)+'\n')
PYVIS
python3 - "$OUT/user-row-actions-copied.png" "$CX" "$CY" "$OUT/copy-feedback.json" <<'PY'
import json,sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB')
cx=int(sys.argv[2]); cy=int(sys.argv[3])
count=0
samples=[]
for y in range(max(0,cy-12),min(im.height,cy+13)):
    for x in range(max(0,cx-12),min(im.width,cx+13)):
        if im.getpixel((x,y))==(70,191,114):
            count+=1
            if len(samples)<8: samples.append([x,y])
out={'capture':sys.argv[1],'success_green_pixels':count,'samples':samples}
open(sys.argv[4],'w').write(json.dumps(out,indent=2)+'\n')
PY
sleep 1.35
capture "$OUT/user-row-actions-reset.png"
python3 - "$OUT/user-row-actions-reset.png" "$CX" "$CY" "$OUT/reset-feedback.json" <<'PY'
import json,sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB')
cx=int(sys.argv[2]); cy=int(sys.argv[3])
green=0
light=0
for y in range(max(0,cy-12),min(im.height,cy+13)):
    for x in range(max(0,cx-12),min(im.width,cx+13)):
        r,g,b=im.getpixel((x,y))
        if (r,g,b)==(70,191,114): green+=1
        if r>180 and g>180 and b>180: light+=1
out={'capture':sys.argv[1],'success_green_pixels':green,'copy_light_pixels':light}
open(sys.argv[4],'w').write(json.dumps(out,indent=2)+'\n')
PY
python3 "$ROOT/compare_user_row_actions_measurement.py" "$OUT/actions-measurement.json" > "$OUT/comparison.raw" 2>"$OUT/compare.err"
cmp_rc=$?
CLIP_OK=1
if [ "$(cat "$OUT/clipboard.txt" 2>/dev/null)" != "$PROMPT" ]; then CLIP_OK=0; fi
GREEN=$(python3 -c 'import json; print(json.load(open("'"$OUT/copy-feedback.json"'"))["success_green_pixels"])' 2>/dev/null || echo 0)
RESET_GREEN=$(python3 -c 'import json; print(json.load(open("'"$OUT/reset-feedback.json"'"))["success_green_pixels"])' 2>/dev/null || echo 999)
RESET_LIGHT=$(python3 -c 'import json; print(json.load(open("'"$OUT/reset-feedback.json"'"))["copy_light_pixels"])' 2>/dev/null || echo 0)
REST_LIGHT=$(python3 -c 'import json; print(json.load(open("'"$OUT/icon-visibility.json"'"))["rest_light_icon_pixels"])' 2>/dev/null || echo 999)
HOVER_LIGHT=$(python3 -c 'import json; print(json.load(open("'"$OUT/icon-visibility.json"'"))["hover_light_icon_pixels"])' 2>/dev/null || echo 0)
REST_NONBG=$(python3 -c 'import json; print(json.load(open("'"$OUT/icon-visibility.json"'"))["rest_non_background_pixels"])' 2>/dev/null || echo 999)
{
  echo "comparison_rc=$cmp_rc"
  echo "clipboard_ok=$CLIP_OK"
  echo "success_green_pixels=$GREEN"
  echo "rest_light_icon_pixels=$REST_LIGHT"
  echo "rest_non_background_pixels=$REST_NONBG"
  echo "hover_light_icon_pixels=$HOVER_LIGHT"
  echo "reset_success_green_pixels=$RESET_GREEN"
  echo "reset_copy_light_pixels=$RESET_LIGHT"
} > "$OUT/functional.txt"
kill_app
if [ "$cmp_rc" -eq 0 ] && [ "$CLIP_OK" -eq 1 ] && [ "$GREEN" -gt 0 ] && [ "$REST_LIGHT" -eq 0 ] && [ "$REST_NONBG" -eq 0 ] && [ "$HOVER_LIGHT" -gt 0 ] && [ "$RESET_GREEN" -eq 0 ] && [ "$RESET_LIGHT" -gt 0 ]; then
  echo 'user-row-actions-validation-done'
  exit 0
fi
cat "$OUT/functional.txt" >&2
exit 1
