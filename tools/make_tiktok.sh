#!/usr/bin/env bash
# Assemble the 9:16 social video from frames made by tools/capture_tiktok.mjs.
# usage: tools/make_tiktok.sh <frames folder> <output.mp4>
# Captions are kept away from the bottom 20% and right edge, where TikTok draws its own buttons.
set -euo pipefail
FR=${1:-/tmp/tiktok}; OUT=${2:-wynwood-grand-tiktok.mp4}; W=$(mktemp -d)
SERIF=/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf; I=/usr/share/fonts/opentype/inter/Inter-Medium.otf; IB=/usr/share/fonts/opentype/inter/Inter-SemiBold.otf
[ -f /usr/share/fonts/opentype/inter/Inter-Bold.otf ] && IB=/usr/share/fonts/opentype/inter/Inter-Bold.otf
t(){ printf '%s' "$2" > "$W/$1.txt"; }
t t1 'WYNWOOD GRAND'; t t2 'Executive Condominium · Woodlands'
t t3 'Where does the sun hit?'; t t4 'Yellow = floors in direct sun'; t t4b 'East in the morning, west in the afternoon'
t t5 'Every unit type in 3D'; t t6 'Checked against the developer floor plans'
t t7 'Walk through at eye level'; t t8 '4-Bedroom Premium + Study (4PS2) · 1,173 sq ft'; t t9 'Master bedroom'
t e1 'WYNWOOD GRAND'; t e2 'Explore the 3D models'; t e3 'and book a showflat appointment'; t e4 'WhatsApp +65 8370 5070'
t e5 'Dave Ng · CEA R069350A'; t e6 'Huttons Asia Pte Ltd · Licence L3008899K'; t d1 '3D illustration only. Not the actual unit. Subject to change.'
fd(){ echo "alpha='if(lt(t,$1),0,if(lt(t,$1+0.3),(t-$1)/0.3,if(lt(t,$2-0.3),1,if(lt(t,$2),($2-t)/0.3,0))))'"; }
cap(){ echo "drawtext=fontfile=$IB:textfile=$W/$1.txt:fontsize=$2:fontcolor=white:x=(w-tw)/2:y=$3:box=1:boxcolor=0x0a101b@0.66:boxborderw=18:$(fd $4 $5)"; }
VF="$(cap t1 78 300 0.3 4.9),$(cap t2 40 420 0.6 4.9),$(cap t3 64 1150 5.1 9.9),$(cap t4 44 1260 5.4 9.9),$(cap t4b 36 1335 5.6 9.9),$(cap t5 64 260 10.1 13.4),$(cap t6 38 370 10.3 13.4),$(cap t7 64 260 13.6 20.9),$(cap t8 36 370 13.9 20.9),$(cap t9 56 260 21.1 23.9),drawtext=fontfile=$I:textfile=$W/d1.txt:fontsize=26:fontcolor=white@0.9:x=40:y=1450:box=1:boxcolor=0x0a101b@0.45:boxborderw=8"
ffmpeg -v error -y -framerate 30 -i "$FR/f%04d.png" -vf "$VF,scale=1080:1920,format=yuv420p" -c:v libx264 -preset veryfast -crf 21 -r 30 "$W/main.mp4"
LAST=$(ls "$FR"/f*.png | tail -1)
python3 -c "
from PIL import Image, ImageFilter, ImageEnhance
im=Image.open('$LAST').convert('RGB').filter(ImageFilter.GaussianBlur(18)); ImageEnhance.Brightness(im).enhance(0.35).save('$W/end.png')"
EV="drawtext=fontfile=$SERIF:textfile=$W/e1.txt:fontsize=92:fontcolor=white:x=(w-tw)/2:y=520:$(fd 0.1 6),drawtext=fontfile=$IB:textfile=$W/e2.txt:fontsize=52:fontcolor=0xf2d68b:x=(w-tw)/2:y=700:$(fd 0.4 6),drawtext=fontfile=$IB:textfile=$W/e3.txt:fontsize=52:fontcolor=0xf2d68b:x=(w-tw)/2:y=770:$(fd 0.4 6),drawbox=x=170:y=905:w=740:h=120:color=0x25d366@1:t=fill:enable='gte(t,0.8)',drawtext=fontfile=$IB:textfile=$W/e4.txt:fontsize=50:fontcolor=white:x=(w-tw)/2:y=940:$(fd 0.8 6),drawtext=fontfile=$I:textfile=$W/e5.txt:fontsize=34:fontcolor=white:x=(w-tw)/2:y=1110:$(fd 1.1 6),drawtext=fontfile=$I:textfile=$W/e6.txt:fontsize=34:fontcolor=white:x=(w-tw)/2:y=1160:$(fd 1.1 6),drawtext=fontfile=$I:textfile=$W/d1.txt:fontsize=26:fontcolor=white@0.8:x=(w-tw)/2:y=1260:$(fd 1.1 6)"
ffmpeg -v error -y -loop 1 -t 6 -framerate 30 -i "$W/end.png" -vf "$EV,scale=1080:1920,format=yuv420p" -c:v libx264 -preset veryfast -crf 21 -r 30 "$W/end.mp4"
printf "file '%s'\nfile '%s'\n" "$W/main.mp4" "$W/end.mp4" > "$W/list.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$W/list.txt" -f lavfi -t 30 -i anullsrc=r=44100:cl=stereo -c:v copy -c:a aac -b:a 96k -shortest -movflags +faststart "$OUT"
rm -rf "$W"; echo "made $OUT"
