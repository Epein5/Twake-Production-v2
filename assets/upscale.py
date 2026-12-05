"""Makes sharper, four-times-larger copies of the character clips.

    python3 assets/upscale.py sere/clip_09.mp4 muji/clip_02.mp4    these clips
    python3 assets/upscale.py --all                                 every clip not done yet

Reads assets/people/<clip> and writes assets/people-hd/<clip>: 792x576, same speed, no audio.
The originals are a 144p download; this runs each frame through Real-ESRGAN's small animation
model, which redraws clean edges instead of stretching the blur.

Needs PyTorch (the CPU build is enough):
    pip install torch --index-url https://download.pytorch.org/whl/cpu
The model's weights (2.5 MB) are downloaded once into assets/.cache/.
"""
import pathlib, subprocess, sys, urllib.request

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

HERE = pathlib.Path(__file__).resolve().parent
SRC, OUT, CACHE = HERE / 'people', HERE / 'people-hd', HERE / '.cache'
WEIGHTS = 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-animevideov3.pth'
W, H, FPS, SCALE, PAD = 198, 144, 15, 4, 8


class Compact(nn.Module):
    """Real-ESRGAN's SRVGGNetCompact: a stack of 3x3 convolutions, then a pixel shuffle."""
    def __init__(self, convs=16, feat=64):
        super().__init__()
        body = [nn.Conv2d(3, feat, 3, 1, 1), nn.PReLU(feat)]
        for _ in range(convs):
            body += [nn.Conv2d(feat, feat, 3, 1, 1), nn.PReLU(feat)]
        body.append(nn.Conv2d(feat, 3 * SCALE * SCALE, 3, 1, 1))
        self.body = nn.ModuleList(body)
        self.upsampler = nn.PixelShuffle(SCALE)

    def forward(self, x):
        out = x
        for layer in self.body:
            out = layer(out)
        return self.upsampler(out) + F.interpolate(x, scale_factor=SCALE, mode='nearest')


def model():
    path = CACHE / 'realesr-animevideov3.pth'
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        print('downloading the model weights...')
        urllib.request.urlretrieve(WEIGHTS, path)
    state = torch.load(path, map_location='cpu', weights_only=True)
    net = Compact()
    net.load_state_dict(state.get('params_ema', state.get('params', state)))
    return net.eval()


@torch.no_grad()
def upscale(net, clip):
    src, dst = SRC / clip, OUT / clip
    dst.parent.mkdir(parents=True, exist_ok=True)
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(src), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    enc = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W * SCALE}x{H * SCALE}',
                            '-r', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
                            '-movflags', '+faststart', str(dst)], stdin=subprocess.PIPE)
    for frame in frames:
        x = torch.from_numpy(frame.astype(np.float32) / 255).permute(2, 0, 1)[None]
        x = F.pad(x, (PAD, PAD, PAD, PAD), mode='reflect')             # padding keeps the picture's edges clean
        y = net(x)[0, :, PAD * SCALE:-PAD * SCALE, PAD * SCALE:-PAD * SCALE]
        enc.stdin.write((y.clamp(0, 1).permute(1, 2, 0).numpy() * 255 + 0.5).astype(np.uint8).tobytes())
    enc.stdin.close()
    if enc.wait() != 0:
        raise SystemExit(f'ffmpeg failed on {clip}')
    print(f'{clip}: {len(frames)} frames')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['--all']:
        args = sorted(str(p.relative_to(SRC)) for p in SRC.glob('*/*.mp4') if not (OUT / p.relative_to(SRC)).exists())
    if not args:
        raise SystemExit(__doc__)
    missing = [a for a in args if not (SRC / a).exists()]
    if missing:
        raise SystemExit(f'not in assets/people: {missing}')
    net = model()
    for clip in args:
        upscale(net, clip)
