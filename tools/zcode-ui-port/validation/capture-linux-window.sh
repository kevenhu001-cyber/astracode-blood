#!/bin/sh
# Capture one Linux X11 window-region frame for visual regression evidence.
# Usage: capture-linux-window.sh OUT.png [X Y W H] [DISPLAY]
set -eu
out=$1
x=${2:-496}
y=${3:-446}
w=${4:-2048}
h=${5:-1280}
display=${6:-:0.0}
mkdir -p "$(dirname "$out")"
ffmpeg -hide_banner -loglevel error -y -f x11grab -video_size "${w}x${h}" -i "${display}+${x},${y}" -frames:v 1 "$out"
