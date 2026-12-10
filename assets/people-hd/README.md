# Sharpened people clips

Larger, sharper copies of clips from `assets/people`, for when the footage is shown big in a video.

- Each file has the same name and folder as its original, and is 792x576 where the original is 198x144. Same speed, no audio.
- Every clip in `assets/people` has a copy here, so a new video never needs to make one. If a clip is added to `assets/people`, make its copy from the repo root:

  ```bash
  python3 assets/upscale.py --all
  ```

- The script needs PyTorch. It redraws each frame with Real-ESRGAN's small animation model, so edges come out clean, but it cannot bring back detail the 144p download never had.
- The picture has a black bar about 10 px wide down each side, carried over from the source. Crop it off when using a clip.
