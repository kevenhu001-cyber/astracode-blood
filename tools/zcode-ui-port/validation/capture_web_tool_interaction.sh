#!/bin/sh
# Capture deterministic real Linux interaction for ZCode-style web-fetch explore rows.
# usage: capture_web_tool_interaction.sh BIN OUTDIR [fixture-root]
set -eu
BIN=$1
OUT=$2
FIXTURE=${3:-/tmp/webtool-validation-fixture}
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
mkdir -p "$OUT"
rm -rf "$FIXTURE"
sh "$ROOT/probe_blood_web_tool.sh" "$BIN" "$OUT" 'exercise web fetch' "$FIXTURE" >/dev/null
WXWY=$(cat "$OUT/xy")
WX=${WXWY%,*}
WY=${WXWY#*,}
WID=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1)
click_exact() {
  DISPLAY=:0 xdotool windowactivate --sync "$WID" 2>/dev/null || true
  DISPLAY=:0 xdotool mousemove "$1" "$2"
  sleep .08
  DISPLAY=:0 xdotool mousedown 1
  sleep .06
  DISPLAY=:0 xdotool mouseup 1
}
cp "$OUT/rest.png" "$OUT/collapsed.png"
click_exact $((WX + 300)) $((WY + 208))
sleep .85
DISPLAY=:0 xdotool mousemove $((WX + 700)) $((WY + 500))
sleep .1
"$ROOT/capture-linux-window.sh" "$OUT/expanded.png" >/dev/null 2>&1
click_exact $((WX + 400)) $((WY + 240))
sleep .45
DISPLAY=:0 xdotool mousemove $((WX + 700)) $((WY + 500))
sleep .1
"$ROOT/capture-linux-window.sh" "$OUT/after-web-click.png" >/dev/null 2>&1
WID_NOW=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1 || true)
[ -n "$WID_NOW" ] && DISPLAY=:0 xdotool windowkill "$WID_NOW" 2>/dev/null || true
webpid=$(ps -eo pid,args | awk '$2=="python3" && $3=="-m" && $4=="http.server" && $5=="18235" {print $1}' | head -1)
[ -n "$webpid" ] && kill "$webpid" 2>/dev/null || true
tavpid=$(ps -eo pid,args | awk '$2=="python3" && $3 ~ /mock_tavily\\.py/ {print $1}' | head -1)
[ -n "$tavpid" ] && kill "$tavpid" 2>/dev/null || true
echo "web tool interaction captures written to $OUT"
