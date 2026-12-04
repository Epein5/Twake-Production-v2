# Working in this repo

- Commit directly to `main` and push there. Do not create side branches or pull requests unless asked.

## Videos

- Every new video is vertical, 1080x1920 (9:16) at 30 fps, made for TikTok and Instagram. Do not make a landscape video unless asked.
- Keep text and key visuals clear of the areas those apps cover with their own buttons: the top 220 px, the bottom 420 px, and the right 120 px in the lower half.
- Each video lives in `videos/<name>/`, with an `index.html` that defines `window.renderAt(t)` and `window.DURATION`. From `videos/`, `node render.js <name>` writes `videos/<name>/out/<name>.mp4`.
- Each `video.js` also defines `window.META` (`title`, `topic`, optional `theme`; any other keys are kept as extra details) and `window.TIMELINE`, a list of `{ kind, start, end, text, data? }` covering everything written on screen. Build it from the same lists that draw the captions, so the stored transcript can never drift from the video.
- Build new videos on `videos/lib/kit.js`, which holds the shared look: colour themes, the grid floor, glow, grain, and `Kit.start`, which sets everything above. `videos/redis-cache` shows how to use it. `videos/cnn-kernel` has the same look but predates the kit, and `videos/svm-kernel` is an older landscape video that declares its own size.
- The character-duel format is `videos/rnn`: the explainer in the top band, the four characters' clips in the bottom band taking turns to speak, and the Nepali caption of the current line in a band between them. One character gets something wrong and another corrects them. Use it when asked for a video with the characters.
- A video that shows character clips turns them into sprite sheets first (`videos/rnn/build_sprites.py`), passes `ready` to `Kit.start` so frames wait for the images, and stores each line's `speaker` and `clip` in the segment's `data`.
- To put the background music under a video, pass `music: { file, start, volume }` to `Kit.start`; `render.js` mixes it in with a fade in and out. `--no-music` leaves it out.
- When captions are in Nepali, write them in Roman script the way people text: `x` for छ (`herxa`, `xaina`), short casual sentences, and technical words left in English. Keep the English meaning of each line in the segment's `data.english`.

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
- `assets/music/krishna-theme-flute-cover.m4a` is the background music for videos. `assets/music/README.md` says where it came from.
