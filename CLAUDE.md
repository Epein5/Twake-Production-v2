# Working in this repo

- Commit directly to `main` and push there. Do not create side branches or pull requests unless asked.

## Videos

- Every new video is vertical, 1080x1920 (9:16) at 30 fps, made for TikTok and Instagram. Do not make a landscape video unless asked.
- Keep text and key visuals clear of the areas those apps cover with their own buttons: the top 220 px, the bottom 420 px, and the right 120 px in the lower half.
- Each video lives in `videos/<name>/`, with an `index.html` that defines `window.renderAt(t)` and `window.DURATION`. From `videos/`, `node render.js <name>` writes `videos/<name>/out/<name>.mp4`. It caps the bitrate at 6 Mbps, and lower for a long video, because Supabase rejects files over 50 MiB.
- Each `video.js` also defines `window.META` (`title`, `topic`, optional `theme`; any other keys are kept as extra details) and `window.TIMELINE`, a list of `{ kind, start, end, text, data? }` holding the subtitles (`kind: 'caption'`) and everything written on screen. Build it from the same lists that set the video's timing, so the stored transcript can never drift from the video.
- The render never draws subtitles. `video.js` does not write what the characters say on screen, nor the speakers' names. Where a layout has a section for captions, keep the section and leave it blank: the voiceover step (see Voiceover) writes its captions there afterwards. Save every line with its start and end time, its text and who is speaking: in the video's script in this repo and in Supabase. Labels that are part of the explainer diagram are not subtitles and stay on screen.
- The lines are spoken aloud later, so give each one time to be said: at least one second for every 2.4 words. `videos/overfitting` sets every line's time from its word count, from one script table.
- Build new videos on `videos/lib/kit.js`, which holds the shared look: colour themes, the grid floor, glow, grain, and `Kit.start`, which sets everything above. `videos/redis-cache` shows how to use it. `videos/cnn-kernel` has the same look but predates the kit, and `videos/svm-kernel` is an older landscape video that declares its own size.
- The character-duel format is `videos/rnn`, a split screen of two equal halves, each the full width: the explainer in the top half, and footage of whichever character is speaking filling the bottom half. A band centred on the join (y 868 to 1052, full width) stays in the layout as a blank section, with no text and no speaker name in it. One character gets something wrong and another corrects them; those lines are subtitles, so they are stored and not drawn. Use it when asked for a video with the characters. Do not shrink the footage into a box or add a list of the cast. Put the band's position in the video's meta as `caption_band: [868, 1052]`, so the voiceover step knows where to write.
- A video that shows character footage has a `build_sprites.py` that cuts the frames each line needs out of `assets/people-hd` into `sprites/` (generated, not in git; `render.js` and `publish.js` run it when `sprites.js` is missing). The page loads one frame at a time and returns a promise from `render`, and it stores each line's `speaker` and `clip` in the segment's `data`.
- Every new video starts with the same opening, taken from the first scene of the cartoon and shown in the split-screen layout:
  1. `muji/clip_01` from its start (Muji alone, giggling with his hand at his mouth). For the first second or so there is only music, and nobody speaks.
  2. Still on the giggling clip, the first subtitle line is Muji's catchphrase: "Hoina ho Sere, aeee Ser Bahadur.." ("Isn't that so, Sere, hey Ser Bahadur"). The giggle and this line always go together. In the line's data set `fixed: true` and `say: '[laughing] होइन हो सेरे, एए शेर बहादुर..'`, so the voiceover step never rewrites it and knows how to pronounce it.
  3. A cut to `muji+sere/clip_01` (Muji turned towards Sere), where Muji brings up the video's topic. The rest of the script follows from there.
- To put the background music under a video, pass `music: { file, start, volume }` to `Kit.start`; `render.js` mixes it in with a fade in and out. `--no-music` leaves it out.
- When subtitles are in Nepali, write them in Roman script the way people text: `x` for छ (`herxa`, `xaina`), short casual sentences, and technical words left in English. Keep the English meaning of each line in the segment's `data.english`.

## Supabase

- This repo has its own Supabase project, named `content`, reached with `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from the environment. Never print, log or commit those values.
- Do not use the Supabase connector for this repo. It is signed in to an unrelated account, so anything done through it lands in the wrong project.
- Change the database structure only by adding a new file to `supabase/migrations/`. Supabase's GitHub integration applies new migrations, and the buckets declared in `supabase/config.toml`, on every push to `main`.
- Every finished video is stored there. After rendering, run `node publish.js <name>` from `videos/`: it uploads the MP4 to the private `videos` bucket, writes the row in `public.videos`, and replaces the video's timeline in `public.video_segments`. `--dry-run` prints what would be stored. It also writes `videos/<name>/published.json`; commit and push that file, because pushing it is what starts the voiceover workflow.
- `public.videos.id` is the permanent ID of a video. `public.video_segments` holds what is on screen from which second to which second (`kind` is `caption` for the transcript, plus `chapter`, `title`, `label`, or any new kind), and the `video_timeline` view adds frame numbers.
- Keep the database open to new features: give each feature its own table that points at `videos.id`, and put one-off details in the `metadata` or `data` JSON columns before adding columns.

## Voiceover

- Each published video gets a second, voiced copy: every line rewritten in a crude style, written into the blank caption band while it is spoken, and spoken in its character's voice over the music.
- `python3 voiceover/run.py <name>` builds it from what is in Supabase and writes `voiceover/work/<name>/<name>-vulgar.mp4`. `--save` stores it, `--no-voice` makes captions only, `--verbose` prints the lines, and `--fresh` asks for new lines and voices instead of reusing the ones kept in `voiceover/work`.
- `voiceover/prompt.md` sets the tone of the rewrite and holds the list of swear words. It belongs to the owner: do not reword it unless asked. `voiceover/settings.json` holds the models, each character's Fish Audio voice (its id, its speed, and the character's name in Devanagari), the mood cues a line may start with (`[laughing]`, `[angry]` and so on; an empty list turns them off) and the timing limits.
- The model is asked twice, first for the captions in Roman letters and then to spell those captions in Devanagari for the voice; asked for both at once it mixes the two scripts. `run.py` reads the swear words from the line under "Gaali to use" in the prompt and gives each line two of them in turn, so the swearing changes from line to line. A caption that comes back too tame, too long, without punctuation, in the wrong script or aimed at the wrong friend is sent back with the reason, twice at most. `extra_words` in the settings is how many words a line may grow by.
- The voices come from Fish Audio. `tts_models` in the settings is tried in order, and one model speaks the whole video, so a voice never changes between lines: when the account has no credit for a model (`s3-pro` needs paid API credit), the next one takes over. `s2.1-pro-free` costs nothing.
- No line is cut short or shortened to fit. Each line takes as long as it takes to say, and the stretch of video under it is slowed down or sped up to match, so the voiced copy is a little longer or shorter than the video it came from. Lines never overlap. The music is laid again from `assets/music` at its normal speed, and turned down while someone speaks.
- The copy is stored as its own video with the slug `<name>-vulgar`, its lines as `video_segments` of kind `voiceover` (caption, spoken spelling, original line, speaker, voice, and the pieces of the caption as shown), and one row in `public.voiceovers` linking it to the video it came from.
- `.github/workflows/voiceover.yml` runs this on GitHub when a `videos/<name>/published.json` is pushed to `main`, or by hand from the Actions tab. It needs four repository secrets: `OPENROUTER_API_KEY`, `FISHAUDIO_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`.
- The repo and its Actions logs are public. Never print the rewritten lines, signed links or keys in a workflow, and never upload a video as a workflow artifact.
- In a cloud session the OpenRouter key is added to requests by the network proxy. The Fish Audio key is read from `FISHAUDIO_API_KEY`; without it the proxy must hold a Bearer key for `api.fish.audio`.

## Assets

- `assets/people/` holds silent clips of the characters from the Twake Production cartoon, one folder per character (`muji`, `sere`, `sarki`, `bahun`) and one per group that shares the frame (`muji+sere`). `assets/people/README.md` says who is who, and `clips.csv` lists where each clip sits in the source video.
- Clips of people are stored without audio.
- `assets/people-hd/` holds sharpened, four-times-larger copies of the clips that videos have used. Show footage from there, never the 144p originals. `python3 assets/upscale.py <clip>` adds one; it needs PyTorch (`pip install torch --index-url https://download.pytorch.org/whl/cpu`).
- `assets/music/bahun-ko-khasi-bgm.m4a` is the background music for videos: use `music: { file: '../../assets/music/bahun-ko-khasi-bgm.m4a', start: 0, volume: 0.36 }`. `assets/music/README.md` says where it came from.
