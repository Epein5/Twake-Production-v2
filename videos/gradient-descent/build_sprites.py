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
# sides, so x stays between 14 and 778. The comment names the beats of the script the shot belongs to;
# a turn of several beats by one person has one or two shots.
SHOTS = [
    ('muji/clip_01.mp4', 0, 68, FULL),                     # the opening: Muji giggling, then his catchphrase
    ('muji+sere/clip_01.mp4', 0, 57, (14, 94, 600, 482)),  # 2 Muji turned towards Sere, asking him and saying he knows it already
    ('sere/clip_01.mp4', 20, 156, (74, 0, 700, 563)),      # 3-4 Sere answers him; a dark tree trunk fills the left edge at first, so start past it
    ('muji/clip_02.mp4', 0, 92, FULL),                     # 5 Muji, sure of himself: random numbers
    ('sarki/clip_03.mp4', 0, 65, (280, 0, 478, 384)),      # 6-7 Sarki is small in this shot: pushed in on him
    ('sarki/clip_05.mp4', 0, 37, FULL),                    # 6-7
    ('muji/clip_03.mp4', 0, 91, (14, 0, 716, 576)),        # 8 Muji asks Sere again
    ('sere/clip_06.mp4', 0, 106, (338, 150, 440, 354)),    # 9-10 Sere stands at the right edge: pushed in on him
    ('bahun/clip_08.mp4', 0, 54, FULL),                    # 11 Bahun backs Muji
    ('sarki/clip_07.mp4', 0, 42, FULL),                    # 12 Sarki goes off
    ('sarki/clip_12.mp4', 0, 46, FULL),                    # 12
    ('muji/clip_04.mp4', 0, 32, FULL),                     # 13 Muji asks Sere a third time
    ('sere/clip_09.mp4', 0, 150, FULL),                    # 14 and Sere answers
    ('sarki/clip_13.mp4', 0, 72, FULL),                    # 15 Sarki brings back the random tries
    ('muji+bahun/clip_01.mp4', 20, 42, FULL),              # 16 Muji blames Bahun, both in the frame (Muji walks in by frame 20)
    ('bahun/clip_03.mp4', 6, 36, FULL),                    # 17 Bahun fires back; the first frames of this clip are blurred
    ('sarki/clip_10.mp4', 0, 64, FULL),                    # 18 Sarki's last word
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
