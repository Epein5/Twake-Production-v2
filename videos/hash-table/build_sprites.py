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
    ('muji+sere/clip_01.mp4', 0, 57, (14, 94, 600, 482)),  # 2 Muji turned towards Sere, asking him and saying he knows it
    ('sere/clip_01.mp4', 20, 156, (74, 0, 700, 563)),      # 3 Sere hands it back; a tree trunk fills the left edge at first, so start past it
    ('muji/clip_02.mp4', 0, 92, FULL),                     # 4 Muji, sure of himself: down the list one by one
    ('sere/clip_06.mp4', 0, 106, (338, 150, 440, 354)),    # 5 Sere pretends to be impressed; he stands at the right edge: pushed in
    ('sarki/clip_13.mp4', 0, 72, FULL),                    # 6-7 Sarki: name, number, slot
    ('sarki/clip_12.mp4', 0, 46, FULL),                    # 6-7
    ('muji/clip_03.mp4', 0, 91, (14, 0, 716, 576)),        # 8 Muji asks Sere: is the number random?
    ('sere/clip_09.mp4', 0, 150, FULL),                    # 9 Sere: the same name, the same number
    ('bahun/clip_05.mp4', 24, 140, FULL),                  # 10 Bahun: Anita wipes Muji out
    ('sarki/clip_07.mp4', 0, 42, FULL),                    # 11 Sarki goes off: a collision
    ('sarki/clip_02.mp4', 0, 69, (40, 60, 600, 483)),      # 11
    ('muji/clip_04.mp4', 0, 32, FULL),                     # 12 Muji doubles down: one slot for everything
    ('sarki/clip_10.mp4', 0, 64, FULL),                    # 13 Sarki: that is the list again
    ('muji+bahun/clip_01.mp4', 20, 42, FULL),              # 14 Muji blames Bahun, both in the frame (Muji walks in by frame 20)
    ('bahun/clip_03.mp4', 6, 36, FULL),                    # 15 Bahun fires back; the first frames of this clip are blurred
    ('sere/clip_05.mp4', 0, 100, (38, 0, 716, 576)),       # 16 Sere's close-up for the last word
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
