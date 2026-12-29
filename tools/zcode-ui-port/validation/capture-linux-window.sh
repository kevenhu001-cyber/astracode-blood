#!/bin/sh
# Capture one Linux X11 window-region frame for visual regression evidence.
# Usage: capture-linux-window.sh OUT.png [X Y W H] [DISPLAY]
set -eu
out=$1
if [ $# -ge 5 ]; then
  x=$2
  y=$3
  w=$4
  h=$5
else
  geom=$(DISPLAY=${DISPLAY:-:0} xdotool search --name '^Astracode$' getwindowgeometry 2>/dev/null | awk '/Position:/ { sub(/\(.*/, "", $2); split($2, a, ","); x=a[1]; y=a[2] } /Geometry:/ { split($2, a, "x"); w=a[1]; h=a[2] } END { print x, y, w, h }')
  set -- $geom
  x=${1:-496}
  y=${2:-446}
  w=${3:-2048}
  h=${4:-1280}
fi
display=${6:-:0.0}
mkdir -p "$(dirname "$out")"
ffmpeg -hide_banner -loglevel error -y -f x11grab -video_size "${w}x${h}" -i "${display}+${x},${y}" -frames:v 1 "$out"
