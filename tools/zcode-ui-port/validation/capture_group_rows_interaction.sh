#!/bin/sh
# Capture deterministic real Linux interaction for a ZCode-style grouped tool row.
# usage: capture_group_rows_interaction.sh BIN OUTDIR [fixture-root]
set -eu
BIN=$1
OUT=$2
FIXTURE=${3:-/tmp/group-validation-fixture}
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
mkdir -p "$OUT"
rm -rf "$FIXTURE"
sh "$ROOT/probe_blood_read_tool.sh" "$BIN" "$OUT" 'exercise tools' "$FIXTURE" >/dev/null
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
# The deterministic three-tool fixture places the group summary at this stable row.
click_exact $((WX + 300)) $((WY + 208))
sleep .12
"$ROOT/capture-linux-window.sh" "$OUT/opening-120.png" >/dev/null 2>&1
sleep .68
DISPLAY=:0 xdotool mousemove $((WX + 700)) $((WY + 500))
sleep .1
"$ROOT/capture-linux-window.sh" "$OUT/expanded.png" >/dev/null 2>&1
rm -rf "$OUT/close-frames"
mkdir -p "$OUT/close-frames"
ffmpeg -hide_banner -loglevel error -f x11grab -video_size 1280x800 -framerate 30 -i ":0.0+$WX,$WY" -t 1.2 -y "$OUT/close.mp4" >/dev/null 2>&1 &
FPID=$!
sleep .25
DISPLAY=:0 xdotool mousemove $((WX + 300)) $((WY + 208))
sleep .08
DISPLAY=:0 xdotool mousedown 1
sleep .06
DISPLAY=:0 xdotool mouseup 1
wait "$FPID"
ffmpeg -hide_banner -loglevel error -i "$OUT/close.mp4" -vf fps=30 "$OUT/close-frames/f%03d.png"
python3 - "$OUT" <<'PY'
import shutil,sys
from pathlib import Path
from PIL import Image
out=Path(sys.argv[1])
bg=(22,22,22); guide=(45,45,45)
expanded=Image.open(out/'expanded.png').convert('RGB').load()
def run(px,x,y0=220,y1=330,exact=False):
    ys=[]
    for y in range(y0,y1):
        c=px[x,y]
        hit=(c==guide) if exact else (c!=bg and max(c)<100)
        if hit: ys.append(y)
        elif ys and y>ys[-1]+2: break
    return 0 if not ys else ys[-1]-ys[0]+1
bestx=max(range(286,300),key=lambda x:run(expanded,x,exact=True))
chosen=None
for frame in sorted((out/'close-frames').glob('f*.png')):
    px=Image.open(frame).convert('RGB').load()
    length=run(px,bestx)
    if 8 <= length < 79:
        chosen=frame
        break
if chosen is None:
    raise SystemExit('no partial grouped-row closing frame found')
shutil.copyfile(chosen,out/'closing-frame.png')
print(f'guide_x={bestx} closing_frame={chosen.name}')
PY
sleep .35
"$ROOT/capture-linux-window.sh" "$OUT/recollapsed.png" >/dev/null 2>&1
WID_NOW=$(DISPLAY=:0 xdotool search --name '^Astracode$' | head -1 || true)
[ -n "$WID_NOW" ] && DISPLAY=:0 xdotool windowkill "$WID_NOW" 2>/dev/null || true
echo "group interaction captures written to $OUT"
