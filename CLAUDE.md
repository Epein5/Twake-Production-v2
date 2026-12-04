# Working in this repo

- Commit directly to `main` and push there. Do not create side branches or pull requests unless asked.

## Videos

- Every new video is vertical, 1080x1920 (9:16) at 30 fps, made for TikTok and Instagram. Do not make a landscape video unless asked.
- Keep text and key visuals clear of the areas those apps cover with their own buttons: the top 220 px, the bottom 420 px, and the right 120 px in the lower half.
- Each video lives in `videos/<name>/`, with an `index.html` that defines `window.renderAt(t)` and `window.DURATION`. From `videos/`, `node render.js <name>` writes `videos/<name>/out/<name>.mp4`.
- Each `video.js` also defines `window.META` (`title`, `topic`, optional `theme`; any other keys are kept as extra details) and `window.TIMELINE`, a list of `{ kind, start, end, text, data? }` covering everything written on screen. Build it from the same lists that draw the captions, so the stored transcript can never drift from the video.
- Build new videos on `videos/lib/kit.js`, which holds the shared look: colour themes, the grid floor, glow, grain, and `Kit.start`, which sets everything above. `videos/redis-cache` shows how to use it. `videos/cnn-kernel` has the same look but predates the kit, and `videos/svm-kernel` is an older landscape video that declares its own size.
- When captions are in Nepali, write them in Roman script the way people text: `x` for छ (`herxa`, `xaina`), short casual sentences, and technical words left in English. Keep the English meaning of each line in the segment's `data.english`.

## Supabase

- This repo has its own Supabase project, named `content`, reached with `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from the environment. Never print, log or commit those values.
- Do not use the Supabase connector for this repo. It is signed in to an unrelated account, so anything done through it lands in the wrong project.
- Change the database structure only by adding a new file to `supabase/migrations/`. Supabase's GitHub integration applies new migrations, and the buckets declared in `supabase/config.toml`, on every push to `main`.
- Every finished video is stored there. After rendering, run `node publish.js <name>` from `videos/`: it uploads the MP4 to the private `videos` bucket, writes the row in `public.videos`, and replaces the video's timeline in `public.video_segments`. `--dry-run` prints what would be stored.
- `public.videos.id` is the permanent ID of a video. `public.video_segments` holds what is on screen from which second to which second (`kind` is `caption` for the transcript, plus `chapter`, `title`, `label`, or any new kind), and the `video_timeline` view adds frame numbers.
- Keep the database open to new features: give each feature its own table that points at `videos.id`, and put one-off details in the `metadata` or `data` JSON columns before adding columns.

## Assets

- `assets/people/` holds silent clips of the characters from the Twake Production cartoon, one folder per character (`person1` to `person4`) and one per group that shares the frame (`person1+person2`). `assets/people/README.md` says who is who, and `clips.csv` lists where each clip sits in the source video.
- The characters' names: `person2` is Sere, `person3` is Sarki, `person4` is Bahun, and `person1` has no name. The folders keep their `person` names.
- Clips of people are stored without audio.
