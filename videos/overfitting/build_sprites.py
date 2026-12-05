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
FULL = (62, 0, 716, 576)
# Each shot, in the order video.js shows them: clip, first frame, how many frames, and the part of the
# 792x576 picture to show (x, y, width, height). The source has black bars about 10 px wide down both
# sides, so x stays between 14 and 778. The comment names the line of the script the shot belongs to.
SHOTS = [
    ('muji/clip_01.mp4', 0, 68, FULL),                     # the opening: Muji giggling, then his catchphrase
    ('muji+sere/clip_01.mp4', 0, 54, (14, 94, 600, 482)),  # 2 Muji turned towards Sere, bringing up the topic
    ('muji/clip_02.mp4', 4, 48, FULL),                     # 2
    ('bahun/clip_05.mp4', 24, 96, FULL),                   # 3
    ('sere/clip_05.mp4', 0, 96, (38, 0, 716, 576)),        # 4 a close-up for the first "Hoina!"
    ('muji/clip_03.mp4', 0, 57, (14, 0, 716, 576)),        # 5
    ('sarki/clip_13.mp4', 0, 72, FULL),                    # 6
    ('sarki/clip_12.mp4', 0, 46, FULL),                    # 6
    ('sere/clip_01.mp4', 20, 96, (74, 0, 700, 563)),       # 7 a dark tree trunk fills the left edge of this shot; start past it
    ('bahun/clip_06.mp4', 0, 81, FULL),                    # 8
    ('bahun/clip_15.mp4', 0, 43, (38, 0, 716, 576)),       # 8
    ('sere/clip_02.mp4', 0, 108, (292, 120, 486, 391)),    # 9 he is small and low in this shot: pushed in
    ('sarki/clip_02.mp4', 0, 69, (40, 60, 600, 483)),      # 10
    ('muji/clip_02.mp4', 50, 42, FULL),                    # 11
    ('sarki/clip_10.mp4', 0, 64, FULL),                    # 12
    ('bahun/clip_11.mp4', 40, 75, (38, 0, 716, 576)),      # 13 he has walked into the frame by here
    ('sere/clip_09.mp4', 0, 120, FULL),                    # 14
    ('sarki/clip_08.mp4', 0, 48, FULL),                    # 15 before he turns away
    ('sarki/clip_11.mp4', 0, 52, (38, 0, 716, 576)),       # 15
    ('muji/clip_04.mp4', 0, 30, (38, 0, 716, 576)),        # 16
    ('muji/clip_02.mp4', 4, 50, FULL),                     # 16
    ('sere/clip_03.mp4', 0, 80, (164, 180, 492, 396)),     # 17 he stands low in this shot: pushed in
    ('sarki/clip_03.mp4', 0, 65, (258, 0, 520, 418)),      # 18 standing with his hands behind his back: pushed in
    ('bahun/clip_14.mp4', 0, 46, (38, 0, 716, 576)),       # 19
    ('bahun/clip_08.mp4', 0, 54, (14, 0, 716, 576)),       # 19
    ('sere/clip_09.mp4', 125, 96, FULL),                   # 20
    ('sarki/clip_13.mp4', 0, 72, FULL),                    # 21
    ('bahun/clip_05.mp4', 110, 54, FULL),                  # 22
    ('bahun/clip_16.mp4', 0, 60, (14, 8, 706, 568)),       # 22 this shot also has a black bar along the top
    ('sere/clip_01.mp4', 95, 81, (182, 0, 538, 432)),      # 23 pushed in for the last word
]

missing = sorted({clip for clip, *_ in SHOTS if not (ASSETS / 'people-hd' / clip).exists()})
if missing:
    subprocess.run([sys.executable, str(ASSETS / 'upscale.py'), *missing], check=True)

out = pathlib.Path('sprites')
shutil.rmtree(out, ignore_errors=True)
manifest = []
for i, (clip, first, count, (x, y, w, h)) in enumerate(SHOTS):
    folder = out / f'shot{i + 1:02d}'
    folder.mkdir(parents=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(ASSETS / 'people-hd' / clip),
                    '-vf', f"select='between(n,{first},{first + count - 1})',crop={w}:{h}:{x}:{y},scale={SIZE[0]}:{SIZE[1]}:flags=lanczos",
                    '-fps_mode', 'passthrough', '-q:v', '2', str(folder / '%03d.jpg')], check=True)
    made = len(list(folder.glob('*.jpg')))
    if made != count:
        raise SystemExit(f'{clip}: wanted {count} frames from frame {first}, got {made}')
    manifest.append({'dir': f'sprites/shot{i + 1:02d}', 'frames': made, 'clip': clip})
pathlib.Path('sprites.js').write_text('window.SPRITES = ' + json.dumps({'fps': FPS, 'shots': manifest}, indent=2) + ';\n')
print(sum(m['frames'] for m in manifest), 'frames for', len(manifest), 'shots')
