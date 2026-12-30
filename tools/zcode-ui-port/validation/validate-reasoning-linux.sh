#!/bin/sh
# Real Linux X11 validation for generated ZCode reasoning detail geometry and collapse motion.
set -u
ROOT=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$ROOT/../../.." && pwd)
BIN=${BIN:-/tmp/astracode-reasoning}
OUT=${OUT:-/tmp/reasoning-validation}
FIXTURE_ROOT=${FIXTURE_ROOT:-/tmp/astracode-reasoning-fixture}
REPO="$FIXTURE_ROOT/repo"
HOME_DIR="$FIXTURE_ROOT/home"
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
node "$ROOT/probe_browser_reasoning.mjs" "$OUT/browser-reference.png" >"$OUT/browser-reference.json" 2>"$OUT/browser-reference.err"
probe_rc=$?
if [ "$probe_rc" -eq 0 ]; then
  python3 "$ROOT/compare_reasoning_reference.py" "$OUT/browser-reference.json" "$REPO_ROOT/tools/zcode-ui-port/reports/reasoning-report.json" >"$OUT/browser-reference-comparison.json"
  probe_rc=$?
fi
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
DISPLAY=:0 xdotool type --delay 5 'measure reasoning collapse'
sleep .12
DISPLAY=:0 xdotool key Return
sleep 2.2
move_mouse_away 20 20
sleep .2
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-collapsed-initial.png" >/dev/null 2>&1
# The deterministic fixture places the reasoning summary row center at local (330,172).
click_exact $((WX + 330)) $((WY + 172))
move_mouse_away 20 20
sleep .12
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-opening-120.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-opening-180.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-opening-240.png" >/dev/null 2>&1
sleep .46
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-open.png" >/dev/null 2>&1
python3 "$ROOT/measure_reasoning_motion.py" "$OUT/reasoning-open.png" "$OUT/reasoning-opening-120.png,$OUT/reasoning-opening-180.png,$OUT/reasoning-opening-240.png" "$OUT/reasoning-open.png" opening 63 >"$OUT/reasoning-opening-motion.json"
open_rc=$?
click_exact $((WX + 330)) $((WY + 172))
move_mouse_away 20 20
sleep .12
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-closing-120.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-closing-180.png" >/dev/null 2>&1
sleep .06
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-closing-240.png" >/dev/null 2>&1
sleep .46
"$ROOT/capture-linux-window.sh" "$OUT/reasoning-closed.png" >/dev/null 2>&1
python3 "$ROOT/measure_reasoning_motion.py" "$OUT/reasoning-open.png" "$OUT/reasoning-closing-120.png,$OUT/reasoning-closing-180.png,$OUT/reasoning-closing-240.png" "$OUT/reasoning-closed.png" closing 63 >"$OUT/reasoning-closing-motion.json"
close_rc=$?
{
  echo "browser_reference_rc=$probe_rc"
  cat "$OUT/browser-reference-comparison.json" 2>/dev/null || cat "$OUT/browser-reference.err" 2>/dev/null
  echo "reasoning_opening_motion_rc=$open_rc"
  cat "$OUT/reasoning-opening-motion.json"
  echo "reasoning_closing_motion_rc=$close_rc"
  cat "$OUT/reasoning-closing-motion.json"
} >"$OUT/measurement-summary.txt"
kill_app
if [ "$probe_rc" -eq 0 ] && [ "$open_rc" -eq 0 ] && [ "$close_rc" -eq 0 ]; then
  echo 'reasoning validation passed'
  exit 0
fi
echo 'reasoning validation failed' >&2
exit 1
