#!/bin/sh
# Real Linux X11 validation for the generated ZCode execute-tool detail adapter.
# Uses the mock OpenAI server, real shell execution, browser CSS measurements,
# and scale-1 window raster measurements; no static screenshots or mocked tool output.
set -u
ROOT=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$ROOT/../../.." && pwd)
BIN=${BIN:-/tmp/astracode-execute}
OUT=${OUT:-/tmp/tool-execute-validation}
FIXTURE_ROOT=${FIXTURE_ROOT:-/tmp/astracode-tool-execute-fixture}
REPO="$FIXTURE_ROOT/repo"
HOME_DIR="$FIXTURE_ROOT/home"
NODE=${NODE:-/opt/hostedtoolcache/node/24.24.0/x64/bin/node}
mkdir -p "$OUT" "$REPO"
rm -rf "$HOME_DIR"
mkdir -p "$HOME_DIR"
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
  "permission_mode": "always-approve",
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
cp "$REPO_ROOT/assets/icons/"*.rgba /tmp/icons/ 2>/dev/null || true
# Restart the additive mock branch so repeated validation does not depend on a stale process.
pid=$(ps -eo pid,args | awk '$2=="python3" && $3=="scripts/mock_openai.py" {print $1}' | head -1)
[ -n "$pid" ] && kill "$pid" 2>/dev/null || true
(cd "$REPO_ROOT" && nohup python3 scripts/mock_openai.py >"$OUT/mock.log" 2>&1 & echo $! >"$OUT/mock.pid")
sleep .5
kill_app() {
  pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}')
  [ -n "$pids" ] && kill $pids 2>/dev/null || true
  sleep .3
  for w in $(DISPLAY=:0 xdotool search --name '^Astracode$' 2>/dev/null); do
    DISPLAY=:0 xdotool windowclose "$w" 2>/dev/null || true
  done
  sleep .2
}
move_mouse_away() {
  DISPLAY=:0 xdotool mousemove "$1" "$2"
}
click_exact() {
  DISPLAY=:0 xdotool mousemove "$1" "$2"
  sleep .08
  DISPLAY=:0 xdotool mousedown 1
  sleep .09
  DISPLAY=:0 xdotool mouseup 1
}
kill_app
cd "$REPO" && ASTRACODE_HOME="$HOME_DIR" ASTRACODE_UI_SCALE=1.0 DISPLAY=:0 XDG_SESSION_TYPE=x11 nohup "$BIN" >"$OUT/app.log" 2>&1 &
sleep 3
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
[ -z "$WID" ] && { echo 'Astracode window did not open' >&2; exit 1; }
DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
geom=$(DISPLAY=:0 xdotool getwindowgeometry "$WID" 2>/dev/null || true)
WX=$(echo "$geom" | sed -n 's/.*Position: \([0-9-]*\),.*/\1/p')
WY=$(echo "$geom" | sed -n 's/.*Position: [0-9-]*,\([0-9-]*\).*/\1/p')
echo "window_geometry=$WX,$WY" >"$OUT/interaction.log"
click_exact $((WX + 625)) $((WY + 375))
sleep .15
click_exact $((WX + 625)) $((WY + 375))
sleep .2
DISPLAY=:0 xdotool type --delay 5 'exercise long shell'
sleep .12
DISPLAY=:0 xdotool key Return
sleep 2.5
# The shell summary row is deterministic in this 1280x800 scale-1 fixture.
# Capture the chevron at rest and after hover settles before using the same row to expand details.
move_mouse_away 20 20
sleep .2
"$ROOT/capture-linux-window.sh" "$OUT/summary-chevron-rest.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousemove $((WX + 330)) $((WY + 208))
sleep .35
"$ROOT/capture-linux-window.sh" "$OUT/summary-chevron-hover.png" >/dev/null 2>&1
python3 "$ROOT/measure_tool_summary_chevron.py" "$OUT/summary-chevron-rest.png" "$OUT/summary-chevron-hover.png" >"$OUT/summary-chevron.json"
chev_rc=$?
click_exact $((WX + 330)) $((WY + 208))
move_mouse_away 20 20
sleep .12
"$ROOT/capture-linux-window.sh" "$OUT/detail-opening-120.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/detail-opening-180.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/detail-opening-240.png" >/dev/null 2>&1
sleep .46
"$ROOT/capture-linux-window.sh" "$OUT/collapsed.png" >/dev/null 2>&1
python3 "$ROOT/measure_tool_detail_motion.py" "$OUT/collapsed.png" "$OUT/detail-opening-120.png,$OUT/detail-opening-180.png,$OUT/detail-opening-240.png" "$OUT/collapsed.png" opening >"$OUT/detail-opening-motion.json"
open_motion_rc=$?
"$NODE" "$ROOT/probe_browser_tool_execute.mjs" "$OUT/browser-probe.png" >"$OUT/browser-probe.json" 2>"$OUT/browser-probe.err" || {
  echo 'browser probe failed' >&2; cat "$OUT/browser-probe.err" >&2; kill_app; exit 1;
}
python3 "$ROOT/measure_browser_tool_execute.py" "$OUT/browser-probe.png" "$OUT/browser-probe.json" >"$OUT/browser-measurement.json"
python3 "$ROOT/measure_blood_tool_execute.py" "$OUT/collapsed.png" >"$OUT/blood-collapsed-measurement.json"
python3 "$ROOT/compare_tool_execute_measurement.py" "$OUT/browser-measurement.json" "$OUT/blood-collapsed-measurement.json" >"$OUT/comparison.json"
cmp_rc=$?
python3 "$ROOT/measure_tool_summary_spacing.py" "$OUT/browser-probe.json" "$OUT/collapsed.png" "$OUT/blood-collapsed-measurement.json" >"$OUT/summary-spacing.json"
sum_rc=$?
# Click the measured ZCode grid-aligned toggle, not a guessed fixed coordinate.
TOGGLE=$(python3 - "$OUT/blood-collapsed-measurement.json" <<'PY'
import json,sys
m=json.load(open(sys.argv[1]))
print(int(round(m['panel']['left']+60)), int(round(m['panel']['top']+91)))
PY
)
set -- $TOGGLE
echo "collapsed_toggle_capture_xy=$1,$2 screen_xy=$((WX + $1)),$((WY + $2))" >>"$OUT/interaction.log"
# The browser measurement probe can leave Chrome focused; reactivate the real window before driving it.
DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
sleep .15
click_exact $((WX + $1)) $((WY + $2))
move_mouse_away 20 20
sleep .7
"$ROOT/capture-linux-window.sh" "$OUT/expanded-command.png" >/dev/null 2>&1
if python3 "$ROOT/measure_blood_tool_execute.py" "$OUT/expanded-command.png" >"$OUT/blood-expanded-measurement.json" 2>"$OUT/expanded-measure.err"; then
python3 - "$OUT/blood-expanded-measurement.json" >"$OUT/expanded-check.json" <<'PY'
import json,sys
m=json.load(open(sys.argv[1])); centers=m['relative_text_centers']
checks=[]
def add(name,actual,expected,tol):
    checks.append({'name':name,'actual':actual,'expected':expected,'diff':actual-expected,'pass':abs(actual-expected)<=tol})
add('expanded_panel_outer_height',m['panel']['height'],290,0)
add('expanded_text_group_count',m['group_count'],12,0)
# Six exact 20px command rows, then the 28px toggle, then five visible output rows.
for i in range(6): add(f'expanded_command_center_{i+1}',centers[i],23.15+20*i,2.0)
add('expanded_toggle_center',centers[6],151.5,2.0)
for i in range(5): add(f'expanded_output_center_{i+1}',centers[7+i],187.3+20*i,2.0)
passed=sum(1 for c in checks if c['pass'])
json.dump({'passed':passed,'total':len(checks),'checks':checks},sys.stdout,indent=2);sys.stdout.write('\n')
sys.exit(0 if passed==len(checks) else 1)
PY
exp_rc=$?
# Collapse again through the same real control; its row moved down by the expanded command height.
TOGGLE_EXPANDED=$(python3 - "$OUT/blood-expanded-measurement.json" <<'PYEXP'
import json,sys
m=json.load(open(sys.argv[1]))
print(int(round(m['panel']['left']+60)), int(round(m['panel']['top']+152)))
PYEXP
)
set -- $TOGGLE_EXPANDED
echo "expanded_toggle_capture_xy=$1,$2 screen_xy=$((WX + $1)),$((WY + $2))" >>"$OUT/interaction.log"
click_exact $((WX + $1)) $((WY + $2))
move_mouse_away 20 20
sleep .7
"$ROOT/capture-linux-window.sh" "$OUT/recollapsed.png" >/dev/null 2>&1
if python3 "$ROOT/measure_blood_tool_execute.py" "$OUT/recollapsed.png" >"$OUT/blood-recollapsed-measurement.json" 2>"$OUT/recollapse-measure.err"; then
python3 - "$OUT/blood-recollapsed-measurement.json" >"$OUT/recollapse-check.json" <<'PYCHECK'
import json,sys
m=json.load(open(sys.argv[1]))
checks=[
 {'name':'recollapsed_panel_outer_height','actual':m['panel']['height'],'expected':230,'diff':m['panel']['height']-230,'pass':m['panel']['height']==230},
 {'name':'recollapsed_text_group_count','actual':m['group_count'],'expected':9,'diff':m['group_count']-9,'pass':m['group_count']==9},
]
passed=sum(1 for c in checks if c['pass'])
json.dump({'passed':passed,'total':len(checks),'checks':checks},sys.stdout,indent=2);sys.stdout.write('\n')
sys.exit(0 if passed==len(checks) else 1)
PYCHECK
rec_rc=$?
else
  echo '{"passed":0,"total":2,"checks":[],"error":"recollapsed panel measurement failed"}' >"$OUT/recollapse-check.json"
  rec_rc=1
fi
else
  echo '{"passed":0,"total":14,"checks":[],"error":"expanded panel measurement failed"}' >"$OUT/expanded-check.json"
  echo '{"passed":0,"total":2,"checks":[],"error":"recollapse skipped after expanded measurement failure"}' >"$OUT/recollapse-check.json"
  exp_rc=1
  rec_rc=1
fi

# Close the whole execute detail through its summary row. The intermediate capture must
# show a real partial height, then the delayed unmount must remove the surface.
click_exact $((WX + 330)) $((WY + 208))
move_mouse_away 20 20
sleep .12
"$ROOT/capture-linux-window.sh" "$OUT/detail-closing-120.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/detail-closing-180.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/detail-closing-240.png" >/dev/null 2>&1
sleep .46
"$ROOT/capture-linux-window.sh" "$OUT/detail-closed.png" >/dev/null 2>&1
python3 "$ROOT/measure_tool_detail_motion.py" "$OUT/recollapsed.png" "$OUT/detail-closing-120.png,$OUT/detail-closing-180.png,$OUT/detail-closing-240.png" "$OUT/detail-closed.png" closing >"$OUT/detail-closing-motion.json"
close_motion_rc=$?

{
  echo "collapsed_comparison_rc=$cmp_rc"
  cat "$OUT/comparison.json"
  echo "summary_spacing_rc=$sum_rc"
  cat "$OUT/summary-spacing.json"
  echo "summary_chevron_rc=$chev_rc"
  cat "$OUT/summary-chevron.json"
  echo "detail_opening_motion_rc=$open_motion_rc"
  cat "$OUT/detail-opening-motion.json"
  echo "expanded_check_rc=$exp_rc"
  cat "$OUT/expanded-check.json"
  echo "recollapse_check_rc=$rec_rc"
  cat "$OUT/recollapse-check.json"
  echo "detail_closing_motion_rc=$close_motion_rc"
  cat "$OUT/detail-closing-motion.json"
} >"$OUT/measurement-summary.txt"
kill_app
if [ "$cmp_rc" -eq 0 ] && [ "$sum_rc" -eq 0 ] && [ "$chev_rc" -eq 0 ] && [ "$open_motion_rc" -eq 0 ] && [ "$exp_rc" -eq 0 ] && [ "$rec_rc" -eq 0 ] && [ "$close_motion_rc" -eq 0 ]; then
  echo 'tool execute validation passed'
  exit 0
fi
cat "$OUT/measurement-summary.txt" >&2
exit 1
