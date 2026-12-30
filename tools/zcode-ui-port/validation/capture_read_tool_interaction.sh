#!/bin/sh
# Capture hover and rapid-click states for the deterministic read-file chip fixture.
set -u
ROOT=/home/ubuntu/repos/astracode-blood
OUT=${1:-/tmp/readtool-probe}
WXWY=$(cat "$OUT/xy")
WX=${WXWY%,*}
WY=${WXWY#*,}
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
DISPLAY=:0 xdotool mousemove $((WX+400)) $((WY+172))
sleep .12
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/hover.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousedown 1
sleep .07
DISPLAY=:0 xdotool mouseup 1
sleep .7
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/rapid-click.png" >/dev/null 2>&1
