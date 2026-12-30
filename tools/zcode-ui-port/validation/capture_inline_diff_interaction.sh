#!/bin/sh
# Capture deterministic inline-diff expand/collapse frames from the real Linux window.
set -u
ROOT=/home/ubuntu/repos/astracode-blood
OUT=${1:-/tmp/inlinediff-probe}
[ -f "$OUT/xy" ] || { echo 'missing probe xy' >&2; exit 2; }
WXWY=$(cat "$OUT/xy"); WX=${WXWY%,*}; WY=${WXWY#*,}
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/collapsed.png" >/dev/null 2>&1
DISPLAY=:0 xdotool mousemove $((WX+340)) $((WY+210)); sleep .12
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
sleep .12
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/opening-120.png" >/dev/null 2>&1
sleep .06
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/opening-180.png" >/dev/null 2>&1
sleep .06
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/opening-240.png" >/dev/null 2>&1
sleep .7
DISPLAY=:0 xdotool mousemove $((WX+700)) $((WY+500)); sleep .15
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/expanded.png" >/dev/null 2>&1
# Re-click the same summary row after expansion; the transcript layout below the row does not shift it.
DISPLAY=:0 xdotool mousemove $((WX+340)) $((WY+210)); sleep .12
DISPLAY=:0 xdotool mousedown 1; sleep .08; DISPLAY=:0 xdotool mouseup 1
sleep .12
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/closing-120.png" >/dev/null 2>&1
sleep .06
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/closing-180.png" >/dev/null 2>&1
sleep .7
$ROOT/tools/zcode-ui-port/validation/capture-linux-window.sh "$OUT/recollapsed.png" >/dev/null 2>&1
