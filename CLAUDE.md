# Working in this repo

- Commit directly to `main` and push there. Do not create side branches or pull requests unless asked.

## Videos

- Every new video is vertical, 1080x1920 (9:16) at 30 fps, made for TikTok and Instagram. Do not make a landscape video unless asked.
- Keep text and key visuals clear of the areas those apps cover with their own buttons: the top 220 px, the bottom 420 px, and the right 120 px in the lower half.
- Each video lives in `videos/<name>/`, with an `index.html` that defines `window.renderAt(t)` and `window.DURATION`. From `videos/`, `node render.js <name>` writes `videos/<name>/out/<name>.mp4`.
- Each `video.js` also defines `window.META` (`title`, `topic`, optional `theme`; any other keys are kept as extra details) and `window.TIMELINE`, a list of `{ kind, start, end, text, data? }` holding the subtitles (`kind: 'caption'`) and everything written on screen. Build it from the same lists that set the video's timing, so the stored transcript can never drift from the video.
- Never draw subtitles on a video. What the characters say is not written on screen at all, and neither are the speakers' names. Where a layout has a section for captions, keep the section and leave it blank. Save every line with its start and end time, its text and who is speaking: in the video's script in this repo and in Supabase. Labels that are part of the explainer diagram are not subtitles and stay on screen.
- Build new videos on `videos/lib/kit.js`, which holds the shared look: colour themes, the grid floor, glow, grain, and `Kit.start`, which sets everything above. `videos/redis-cache` shows how to use it. `videos/cnn-kernel` has the same look but predates the kit, and `videos/svm-kernel` is an older landscape video that declares its own size.
- The character-duel format is `videos/rnn`, a split screen of two equal halves, each the full width: the explainer in the top half, and footage of whichever character is speaking filling the bottom half. A band centred on the join (y 868 to 1052, full width) stays in the layout as a blank section, with no text and no speaker name in it. One character gets something wrong and another corrects them; those lines are subtitles, so they are stored and not drawn. Use it when asked for a video with the characters. Do not shrink the footage into a box or add a list of the cast. `videos/rnn` was made before the no-subtitles rule and still writes the lines in that band.
- A video that shows character footage has a `build_sprites.py` that cuts the frames each line needs out of `assets/people-hd` into `sprites/` (generated, not in git; `render.js` and `publish.js` run it when `sprites.js` is missing). The page loads one frame at a time and returns a promise from `render`, and it stores each line's `speaker` and `clip` in the segment's `data`.
- Every new video starts with the same opening, taken from the first scene of the cartoon and shown in the split-screen layout:
  1. `muji/clip_01` from its start (Muji alone, giggling with his hand at his mouth). For the first second or so there is only music, and nobody speaks.
  2. Still on the giggling clip, the first subtitle line is Muji's catchphrase: "Hoina ho Sere, aeee Ser Bahadur.." ("Isn't that so, Sere, hey Ser Bahadur"). The giggle and this line always go together.
  3. A cut to `muji+sere/clip_01` (Muji turned towards Sere), where Muji brings up the video's topic. The rest of the script follows from there.
- To put the background music under a video, pass `music: { file, start, volume }` to `Kit.start`; `render.js` mixes it in with a fade in and out. `--no-music` leaves it out.
- When subtitles are in Nepali, write them in Roman script the way people text: `x` for छ (`herxa`, `xaina`), short casual sentences, and technical words left in English. Keep the English meaning of each line in the segment's `data.english`.

## Supabase

- This repo has its own Supabase project, named `content`, reached with `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from the environment. Never print, log or commit those values.
- Do not use the Supabase connector for this repo. It is signed in to an unrelated account, so anything done through it lands in the wrong project.
- Change the database structure only by adding a new file to `supabase/migrations/`. Supabase's GitHub integration applies new migrations, and the buckets declared in `supabase/config.toml`, on every push to `main`.
- Every finished video is stored there. After rendering, run `node publish.js <name>` from `videos/`: it uploads the MP4 to the private `videos` bucket, writes the row in `public.videos`, and replaces the video's timeline in `public.video_segments`. `--dry-run` prints what would be stored.
- `public.videos.id` is the permanent ID of a video. `public.video_segments` holds what is on screen from which second to which second (`kind` is `caption` for the transcript, plus `chapter`, `title`, `label`, or any new kind), and the `video_timeline` view adds frame numbers.
- Keep the database open to new features: give each feature its own table that points at `videos.id`, and put one-off details in the `metadata` or `data` JSON columns before adding columns.

## Assets

- `assets/people/` holds silent clips of the characters from the Twake Production cartoon, one folder per character (`muji`, `sere`, `sarki`, `bahun`) and one per group that shares the frame (`muji+sere`). `assets/people/README.md` says who is who, and `clips.csv` lists where each clip sits in the source video.
- Clips of people are stored without audio.
- `assets/people-hd/` holds sharpened, four-times-larger copies of the clips that videos have used. Show footage from there, never the 144p originals. `python3 assets/upscale.py <clip>` adds one; it needs PyTorch (`pip install torch --index-url https://download.pytorch.org/whl/cpu`).
- `assets/music/krishna-theme-flute-cover.m4a` is the background music for videos. `assets/music/README.md` says where it came from.
