"""Cuts out the frames of character footage that each shot of the video shows, so the page can
draw the exact frame it needs. Run from this folder:  python3 build_sprites.py
(render.js and publish.js run it themselves when sprites.js is missing.)

It reads the sharpened clips in assets/people-hd. If one is missing it is made first with
assets/upscale.py, which needs PyTorch. Writes sprites/shot<N>/001.jpg ... and sprites.js;
both are generated files and stay out of git."""
import json, pathlib, shutil, subprocess, sys

ASSETS = pathlib.Path('../../assets')
FPS = 15
SIZE = (716, 576)    # every frame is saved at this size, the shape of the footage's part of the video (1080x868)
# Each shot, in the order video.js shows them: clip, first frame, how many frames, and the part of the
# 792x576 picture to show (x, y, width, height). The source has black bars about 10 px wide down both
# sides, so x stays between 14 and 778.
SHOTS = [
    ('muji/clip_01.mp4', 0, 68, (62, 0, 716, 576)),        # the opening: Muji giggling
    ('muji+sere/clip_01.mp4', 0, 54, (14, 94, 600, 482)),  # Muji turned towards Sere; he stands at the left edge of the shot
    ('bahun/clip_05.mp4', 24, 60, (62, 0, 716, 576)),
    ('sere/clip_01.mp4', 20, 72, (74, 0, 700, 563)),       # a dark tree trunk fills the left edge of this shot; start past it
    ('sarki/clip_13.mp4', 0, 72, (62, 0, 716, 576)),
    ('muji/clip_02.mp4', 4, 57, (62, 0, 716, 576)),
    ('sarki/clip_10.mp4', 0, 64, (62, 0, 716, 576)),
    ('bahun/clip_16.mp4', 0, 60, (14, 8, 706, 568)),       # this shot also has a black bar along the top
    ('sere/clip_01.mp4', 95, 81, (182, 0, 538, 432)),      # the same shot as before, pushed in for the last word
]

missing = sorted({clip for clip, *_ in SHOTS if not (ASSETS / 'people-hd' / clip).exists()})
if missing:
    subprocess.run([sys.executable, str(ASSETS / 'upscale.py'), *missing], check=True)

out = pathlib.Path('sprites')
shutil.rmtree(out, ignore_errors=True)
manifest = []
for i, (clip, first, count, (x, y, w, h)) in enumerate(SHOTS):
    folder = out / f'shot{i + 1}'
    folder.mkdir(parents=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(ASSETS / 'people-hd' / clip),
                    '-vf', f"select='between(n,{first},{first + count - 1})',crop={w}:{h}:{x}:{y},scale={SIZE[0]}:{SIZE[1]}:flags=lanczos",
                    '-fps_mode', 'passthrough', '-q:v', '2', str(folder / '%03d.jpg')], check=True)
    made = len(list(folder.glob('*.jpg')))
    if made != count:
        raise SystemExit(f'{clip}: wanted {count} frames from frame {first}, got {made}')
    manifest.append({'dir': f'sprites/shot{i + 1}', 'frames': made, 'clip': clip})
pathlib.Path('sprites.js').write_text('window.SPRITES = ' + json.dumps({'fps': FPS, 'shots': manifest}, indent=2) + ';\n')
print(sum(m['frames'] for m in manifest), 'frames for', len(manifest), 'shots')
