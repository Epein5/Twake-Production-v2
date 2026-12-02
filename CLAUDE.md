# Working in this repo

- Commit directly to `main` and push there. Do not create side branches or pull requests unless asked.

## Videos

- Every new video is vertical, 1080x1920 (9:16) at 30 fps, made for TikTok and Instagram. Do not make a landscape video unless asked.
- Keep text and key visuals clear of the areas those apps cover with their own buttons: the top 220 px, the bottom 420 px, and the right 120 px in the lower half.
- Each video lives in `videos/<name>/`, with an `index.html` that defines `window.renderAt(t)` and `window.DURATION`. From `videos/`, `node render.js <name>` writes `videos/<name>/out/<name>.mp4`.
- Use `videos/cnn-kernel` as the reference for layout and look. `videos/svm-kernel` is an older landscape video and declares its own size.
