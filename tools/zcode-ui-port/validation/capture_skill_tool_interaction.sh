#!/bin/sh
# Capture collapsed and expanded skill-tool interaction states with explicit pointer press/release.
set -eu
OUT=${1:-/tmp/skilltool-probe}
BIN=${2:-/tmp/astracode-skilltool}
PROMPT=${3:-exercise skill tool}
mkdir -p "$OUT"
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_skill_tool.sh "$BIN" "$OUT" "$PROMPT" >"$OUT/probe.log" 2>&1
WX=$(cut -d, -f1 "$OUT/xy"); WY=$(cut -d, -f2 "$OUT/xy")
cp "$OUT/rest.png" "$OUT/collapsed.png" 2>/dev/null || true
DISPLAY=:0 xdotool mousemove $((WX+420)) $((WY+209)); sleep .15
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
sleep .8
DISPLAY=:0 xdotool mousemove 20 20; sleep .15
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/expanded.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousemove $((WX+420)) $((WY+209)); sleep .12
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
sleep .8
DISPLAY=:0 xdotool mousemove 20 20; sleep .15
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/recollapsed.png" >/dev/null 2>&1
pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}'); [ -n "$pids" ] && kill $pids 2>/dev/null || true
