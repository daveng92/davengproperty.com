#!/usr/bin/env bash
# Assemble the 9:16 social video from frames made by tools/capture_tiktok.mjs, timed to a voice-over.
# usage: tools/make_tiktok.sh <frames folder> <output.mp4> [voice-over audio] [music bed audio]
# Frames are expected at 30 fps with shots of 303,168,108,125,62 frames (flyover, sun, dollhouse, walk, master bedroom),
# matching the 30.4 s voice-over; the end card adds 6.5 s. Captions stay out of the bottom 20% and right edge,
# where TikTok draws its own buttons. Music is ducked under the voice and the mix is levelled to -14 LUFS.
set -euo pipefail
FR=${1:-/tmp/tiktok}; OUT=${2:-wynwood-grand-tiktok.mp4}; VO=${3:-}; MUSIC=${4:-}; W=$(mktemp -d)
SITE=wynwoodgrand-showflat.com; END=6.5
SERIF=/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf; I=/usr/share/fonts/opentype/inter/Inter-Medium.otf; IB=/usr/share/fonts/opentype/inter/Inter-SemiBold.otf
[ -f /usr/share/fonts/opentype/inter/Inter-Bold.otf ] && IB=/usr/share/fonts/opentype/inter/Inter-Bold.otf
t(){ printf '%s' "$2" > "$W/$1.txt"; }
t t1 'WYNWOOD GRAND'; t t2 'Executive Condominium · Woodlands'
t t4 'Yellow = floors in direct sun'
t t8 '4-Bedroom Premium + Study (4PS2) · 1,173 sq ft'; t t9 'Master bedroom'
t e1 'WYNWOOD GRAND'; t e2 'Explore the 3D models'; t e3 'and book a showflat appointment'; t e4 'WhatsApp +65 8370 5070'
t e7 "$SITE"
t e5 'Dave Ng · CEA R069350A'; t e6 'Huttons Asia Pte Ltd · Licence L3008899K'; t d1 '3D illustration only. Not the actual unit. Subject to change.'
fd(){ echo "alpha='if(lt(t,$1),0,if(lt(t,$1+0.25),(t-$1)/0.25,if(lt(t,$2-0.25),1,if(lt(t,$2),($2-t)/0.25,0))))'"; }
cap(){ echo "drawtext=fontfile=$IB:textfile=$W/$1.txt:fontsize=$2:fontcolor=white:x=(w-tw)/2:y=$3:box=1:boxcolor=0x0a101b@0.66:boxborderw=18:$(fd $4 $5)"; }
# subtitles: the voice-over, phrase by phrase (times from the recording's pauses)
SUBS=(
"0.05|2.30|This is CDL's Wynwood Grand."
"2.50|4.30|A new EC in Woodlands:"
"4.50|6.85|14 blocks, 430 homes,"
"6.90|9.95|about five minutes' walk
to Woodlands South MRT."
"10.10|12.05|Most units face north–south."
"12.15|15.55|You can check the sun on your own
stack and floor, month by month."
"15.75|17.62|Every unit type is in 3D,"
"17.66|19.20|like this 4-room premium."
"19.38|20.75|Or walk through it yourself,"
"20.88|23.35|from the front door to the
living room and kitchen…"
"23.48|25.40|…right into the master bedroom."
)
SV=""; k=0
for s in "${SUBS[@]}"; do
  a=${s%%|*}; r=${s#*|}; b=${r%%|*}; txt=${r#*|}; printf '%s' "$txt" > "$W/s$k.txt"
  SV="$SV,drawtext=fontfile=$IB:textfile=$W/s$k.txt:fontsize=46:line_spacing=10:fontcolor=white:x=(w-tw)/2:y=1405-th:box=1:boxcolor=0x0a101b@0.72:boxborderw=16:text_align=C:$(fd $a $b)"
  k=$((k+1))
done
VF="$(cap t1 78 300 0.3 4.3),$(cap t2 40 420 0.6 4.3),$(cap t4 44 1150 10.3 15.5),$(cap t8 36 260 15.9 23.3),$(cap t9 56 260 23.6 25.4)$SV,drawtext=fontfile=$I:textfile=$W/d1.txt:fontsize=26:fontcolor=white@0.9:x=40:y=1450:box=1:boxcolor=0x0a101b@0.45:boxborderw=8"
ffmpeg -v error -y -framerate 30 -i "$FR/f%04d.png" -vf "$VF,scale=1080:1920,format=yuv420p" -c:v libx264 -preset veryfast -crf 21 -r 30 "$W/main.mp4"
LAST=$(ls "$FR"/f*.png | tail -1)
python3 -c "
from PIL import Image, ImageFilter, ImageEnhance
im=Image.open('$LAST').convert('RGB').filter(ImageFilter.GaussianBlur(18)); ImageEnhance.Brightness(im).enhance(0.35).save('$W/end.png')"
EV="drawtext=fontfile=$SERIF:textfile=$W/e1.txt:fontsize=92:fontcolor=white:x=(w-tw)/2:y=500:$(fd 0.1 $END),drawtext=fontfile=$IB:textfile=$W/e2.txt:fontsize=52:fontcolor=0xf2d68b:x=(w-tw)/2:y=680:$(fd 0.4 $END),drawtext=fontfile=$IB:textfile=$W/e3.txt:fontsize=52:fontcolor=0xf2d68b:x=(w-tw)/2:y=750:$(fd 0.4 $END),drawbox=x=170:y=880:w=740:h=120:color=0x25d366@1:t=fill:enable='gte(t,0.8)',drawtext=fontfile=$IB:textfile=$W/e4.txt:fontsize=50:fontcolor=white:x=(w-tw)/2:y=915:$(fd 0.8 $END),drawtext=fontfile=$IB:textfile=$W/e7.txt:fontsize=50:fontcolor=white:x=(w-tw)/2:y=1045:box=1:boxcolor=0xffffff@0.12:boxborderw=20:$(fd 1.0 $END),drawtext=fontfile=$I:textfile=$W/e5.txt:fontsize=34:fontcolor=white:x=(w-tw)/2:y=1175:$(fd 1.2 $END),drawtext=fontfile=$I:textfile=$W/e6.txt:fontsize=34:fontcolor=white:x=(w-tw)/2:y=1225:$(fd 1.2 $END),drawtext=fontfile=$I:textfile=$W/d1.txt:fontsize=26:fontcolor=white@0.8:x=(w-tw)/2:y=1320:$(fd 1.2 $END)"
ffmpeg -v error -y -loop 1 -t $END -framerate 30 -i "$W/end.png" -vf "$EV,scale=1080:1920,format=yuv420p" -c:v libx264 -preset veryfast -crf 21 -r 30 "$W/end.mp4"
printf "file '%s'\nfile '%s'\n" "$W/main.mp4" "$W/end.mp4" > "$W/list.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$W/list.txt" -c copy "$W/video.mp4"
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$W/video.mp4")
if [ -n "$VO" ]; then
  if [ -n "$MUSIC" ]; then
    AF="[1:a]aformat=channel_layouts=stereo,aresample=44100,apad,atrim=0:$D,asplit[v][sc];[2:a]aresample=44100,apad,atrim=0:$D,volume=0.30[m];[m][sc]sidechaincompress=threshold=0.025:ratio=5:attack=25:release=450[md];[v][md]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]"
    ffmpeg -v error -y -i "$W/video.mp4" -i "$VO" -i "$MUSIC" -filter_complex "$AF" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart "$OUT"
  else
    ffmpeg -v error -y -i "$W/video.mp4" -i "$VO" -filter_complex "[1:a]aformat=channel_layouts=stereo,apad,atrim=0:$D,loudnorm=I=-14:TP=-1.5[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart "$OUT"
  fi
else
  ffmpeg -v error -y -i "$W/video.mp4" -f lavfi -t "$D" -i anullsrc=r=44100:cl=stereo -c:v copy -c:a aac -b:a 96k -shortest -movflags +faststart "$OUT"
fi
rm -rf "$W"; echo "made $OUT ($D s)"
