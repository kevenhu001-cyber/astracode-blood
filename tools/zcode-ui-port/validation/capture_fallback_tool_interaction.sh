#!/bin/sh
# Capture collapsed and expanded fallback-tool interaction states with explicit pointer press/release.
set -eu
OUT=${1:-/tmp/fallbacktool-probe}
BIN=${2:-/tmp/astracode-fallbacktool}
PROMPT=${3:-exercise fallback tool}
mkdir -p "$OUT"
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_fallback_tool.sh "$BIN" "$OUT" "$PROMPT" >"$OUT/probe.log" 2>&1
WX=$(cut -d, -f1 "$OUT/xy"); WY=$(cut -d, -f2 "$OUT/xy")
cp "$OUT/rest.png" "$OUT/collapsed.png" 2>/dev/null || true
DISPLAY=:0 xdotool mousemove $((WX+350)) $((WY+209)); sleep .15
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
DISPLAY=:0 xdotool mousemove 20 20
sleep .12
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/detail-opening-120.png" >/dev/null 2>&1
sleep .06
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/detail-opening-180.png" >/dev/null 2>&1
sleep .06
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/detail-opening-240.png" >/dev/null 2>&1
sleep .46
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/expanded.png" >/dev/null 2>&1
CLIPREAD="$OUT/xcb_clipread"
if [ ! -x "$CLIPREAD" ]; then
  cc -O2 -o "$CLIPREAD" /home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/xcb_clipread.c $(pkg-config --cflags --libs xcb) || true
fi
DISPLAY=:0 xdotool mousemove $((WX+1224)) $((WY+263)); sleep .12
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
sleep .25
DISPLAY=:0 xdotool mousemove 20 20; sleep .12
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/after-copy.png" >/dev/null 2>&1
if [ -x "$CLIPREAD" ]; then "$CLIPREAD" > "$OUT/clipboard.txt" 2>"$OUT/clipboard.err" || true; fi
DISPLAY=:0 xdotool mousemove $((WX+350)) $((WY+209)); sleep .12
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
DISPLAY=:0 xdotool mousemove 20 20
sleep .12
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/detail-closing-120.png" >/dev/null 2>&1
sleep .03
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/detail-closing-180.png" >/dev/null 2>&1
sleep .03
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/detail-closing-240.png" >/dev/null 2>&1
sleep .46
/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/recollapsed.png" >/dev/null 2>&1
pids=$(ps -eo pid,args | awk '$2 ~ /^\/tmp\/astracode/ {print $1}'); [ -n "$pids" ] && kill $pids 2>/dev/null || true
