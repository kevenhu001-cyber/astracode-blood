#!/bin/sh
# Capture the long skill output before and after real nested mouse-wheel scrolling.
set -eu
OUT=${1:-/tmp/skilltool-scroll-probe}
BIN=${2:-/tmp/astracode-skilltool}
mkdir -p "$OUT"
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_skill_tool.sh "$BIN" "$OUT" 'exercise long skill tool' >"$OUT/probe-scroll.log" 2>&1
WX=$(cut -d, -f1 "$OUT/xy"); WY=$(cut -d, -f2 "$OUT/xy")
DISPLAY=:0 xdotool mousemove $((WX+420)) $((WY+209)); sleep .12
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
sleep .8
DISPLAY=:0 xdotool mousemove 20 20; sleep .1
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/expanded.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousemove $((WX+620)) $((WY+340)); sleep .1
DISPLAY=:0 xdotool click 5; sleep .08; DISPLAY=:0 xdotool click 5
sleep .5
DISPLAY=:0 xdotool mousemove 20 20; sleep .1
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/scrolled.png" >/dev/null 2>&1
pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}'); [ -n "$pids" ] && kill $pids 2>/dev/null || true
