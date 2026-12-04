"""Turns the character clips this video uses into sprite sheets, so every frame of the video
can draw the exact clip frame it needs. Run from this folder:  python3 build_sprites.py

One sheet per spoken line, in the order the lines appear in video.js, plus one sheet of faces
for the cast list. Each sheet is a grid of 198x144 frames, 10 across."""
import json, pathlib, subprocess

PEOPLE = pathlib.Path('../../assets/people')
FRAMES = 84          # 5.6 s at the clips' 15 frames per second, enough for the longest line
COLS = 10
LINES = [            # clip, first frame to use
    ('sere+bahun/clip_02.mp4', 0),   # Bahun, talking to Sere
    ('sere/clip_09.mp4', 6),         # Sere
    ('sarki/clip_13.mp4', 0),        # Sarki
    ('muji/clip_02.mp4', 4),         # Muji
    ('sarki/clip_10.mp4', 0),        # Sarki
    ('bahun/clip_16.mp4', 0),        # Bahun, very close
    ('sere/clip_05.mp4', 0),         # Sere
]
CAST = [('muji/clip_02.mp4', 30), ('sere/clip_05.mp4', 12), ('sarki/clip_13.mp4', 20), ('bahun/clip_08.mp4', 20)]

out = pathlib.Path('sprites'); out.mkdir(exist_ok=True)
sheets = []
for i, (clip, first) in enumerate(LINES):
    total = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=nb_frames', '-of', 'csv=p=0',
                                str(PEOPLE / clip)], capture_output=True, text=True).stdout.strip())
    n = min(FRAMES, total - first)
    rows = -(-n // COLS)
    name = f'line{i + 1}.jpg'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(PEOPLE / clip),
                    '-vf', f"select='between(n,{first},{first + n - 1})',tile={COLS}x{rows}", '-frames:v', '1', '-q:v', '2', str(out / name)], check=True)
    sheets.append({'file': f'sprites/{name}', 'frames': n, 'clip': clip})
for k, (clip, frame) in enumerate(CAST):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(PEOPLE / clip), '-vf', f"select='eq(n,{frame})'", '-frames:v', '1', '-q:v', '2',
                    str(out / f'cast{k}.jpg')], check=True)
manifest = {'cols': COLS, 'fw': 198, 'fh': 144, 'fps': 15, 'lines': sheets, 'cast': [f'sprites/cast{k}.jpg' for k in range(len(CAST))]}
pathlib.Path('sprites.js').write_text('window.SPRITES = ' + json.dumps(manifest, indent=2) + ';\n')
print([(s['clip'], s['frames']) for s in sheets])
