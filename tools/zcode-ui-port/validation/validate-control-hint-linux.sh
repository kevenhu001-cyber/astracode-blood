#!/bin/sh
# Real Linux X11 validation for the generated ZCode ControlHintTooltip adapter.
set -u
ROOT=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
BIN=${BIN:-/tmp/astracode-controlhint}
OUT=${OUT:-/tmp/zcodecontrolhint}
FIXTURE_ROOT=${FIXTURE_ROOT:-/tmp/astracode-controlhint-fixture}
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
kill_app() {
  for w in $(DISPLAY=:0 xdotool search --name '^Astracode$' 2>/dev/null); do DISPLAY=:0 xdotool windowclose "$w" 2>/dev/null || true; done
  pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}')
  [ -n "$pids" ] && kill $pids 2>/dev/null || true
  sleep .5
}
launch() {
  kill_app
  cd "$REPO" && ASTRACODE_HOME="$HOME_DIR" ASTRACODE_UI_SCALE=1.0 DISPLAY=:0 XDG_SESSION_TYPE=x11 nohup "$BIN" >"$OUT/app.log" 2>&1 &
  sleep 3
}
capture() { "$ROOT/capture-linux-window.sh" "$1" >/dev/null 2>&1; }
click_exact() {
  DISPLAY=:0 xdotool mousemove "$1" "$2"; sleep .08; DISPLAY=:0 xdotool mousedown 1; sleep .09; DISPLAY=:0 xdotool mouseup 1
}
/opt/hostedtoolcache/node/24.24.0/x64/bin/node "$ROOT/probe_browser_control_hint.mjs" "$OUT/browser-control-hint-probe.png" > "$OUT/browser-control-hint-probe.json" 2>"$OUT/browser-probe.err" || true
launch
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
[ -n "$WID" ] && DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
sleep .4
geom=$(DISPLAY=:0 xdotool getwindowgeometry "$WID" 2>/dev/null || true)
WX=$(echo "$geom" | sed -n 's/.*Position: \([0-9-]*\),.*/\1/p')
WY=$(echo "$geom" | sed -n 's/.*Position: [0-9-]*,\([0-9-]*\).*/\1/p')
# Close the sidebar through the real migrated Ctrl+B binding, then hover the collapsed topbar New chat button.
DISPLAY=:0 xdotool mousemove $((WX + 625)) $((WY + 375))
sleep .1
DISPLAY=:0 xdotool key ctrl+b
sleep .7
capture "$OUT/collapsed.png"
DISPLAY=:0 xdotool mousemove $((WX + 60)) $((WY + 26))
sleep .09
capture "$OUT/control-hint-entering.png"
sleep .65
capture "$OUT/control-hint.png"
DISPLAY=:0 xdotool mousemove $((WX + 625)) $((WY + 375))
sleep .05
DISPLAY=:0 xdotool key ctrl+b
sleep .6
capture "$OUT/reopened.png"
python3 "$ROOT/measure_blood_control_hint.py" "$OUT/control-hint.png" "$OUT/browser-control-hint-probe.json" 1.0 > "$OUT/measurement.json" || true
cat "$OUT/measurement.json"
python3 - "$OUT/measurement.json" <<'PYGATE'
import json, sys
m=json.load(open(sys.argv[1]))
checks=[]
def check(name, actual, expected, tolerance=0.0):
    checks.append({"name":name,"actual":actual,"expected":expected,"tolerance":tolerance,"pass":actual is not None and expected is not None and abs(actual-expected)<=tolerance})
if 'error' not in m:
    check('height',m['outer_height_logical'],m['browser_tooltip']['height'],0.75)
    check('width',m['outer_width_logical'],m['native_expected_width'],0.75)
    check('left',m['left_logical'],0.0,1.0)
    check('top',m['top_logical'],42.0,0.75)
    if m.get('badge'):
        check('badge width',m['badge']['width'],m['native_badge_expected_width'],1.25)
        check('badge height',m['badge']['height'],16.0,0.75)
    checks.append({"name":"fill rgb(43,43,43)","actual":m['fill_sample_rgb'],"expected":[43,43,43],"pass":list(m['fill_sample_rgb'])==[43,43,43]})
    checks.append({"name":"visible light title text","actual":m['light_text_pixels'],"expected":">0","pass":m['light_text_pixels']>0})
    checks.append({"name":"badge pixels present","actual":(m.get('badge') or {}).get('pixels',0),"expected":">100","pass":(m.get('badge') or {}).get('pixels',0)>100})
try:
    from PIL import Image
    reopen = Image.open(sys.argv[1].replace('measurement.json','reopened.png')).convert('RGB')
    reopen_px = reopen.getpixel((100,100))
except Exception:
    reopen_px = None
checks.append({"name":"Ctrl+B reopened sidebar","actual":reopen_px,"expected":[43,43,43],"pass":reopen_px==(43,43,43)})
passed=sum(1 for c in checks if c['pass'])
out={"checks":checks,"passed":passed,"total":len(checks)}
open(sys.argv[1].replace('measurement.json','measurement-comparison.json'),'w').write(json.dumps(out,indent=2))
print(json.dumps(out,indent=2))
if 'error' in m or passed != len(checks): sys.exit(1)
PYGATE
