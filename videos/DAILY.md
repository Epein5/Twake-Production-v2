# The daily video

A scheduled task wakes the session "Twake daily videos" every morning. That session makes one new character-duel video, has it voiced, and sends both copies to the owner. These are its steps. `CLAUDE.md` holds the rules; this file only says what to do in what order. Read both afresh every day: the conversation's earlier days may have been summarised, and this file may have changed.

Take the time it needs (about an hour and a half). Run long commands in the background and wait for them; never stop halfway without saying where and why.

## 1. Get ready

- Work in the repository's checkout. `git checkout main && git pull --ff-only`. If the pull fails because of local changes, look at them: commit and push anything finished from an earlier day, and drop only what is clearly scratch.
- Check that `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are set (print "set" or "unset", never the values), and that `gh run list --workflow voiceover.yml --limit 1` works. If either fails, stop and tell the owner (step 9).
- `python3 voiceover/fetch.py --usage` prints how full the Supabase `videos` bucket is. Each day adds about 40 MB. Keep the total for the message in step 9. Never delete anything from the bucket.

## 2. Pick the topic

- Find today's date in Nepal time (`TZ=Asia/Kathmandu date +%-d`) and take the line with that date in `videos/topics.md`. Its folder name is `<name>` below.
- If today's line is already ticked, or `videos/<name>/published.json` already exists, today's video is done: tick the line if it isn't, say so in the message, and stop. Never make two videos in one day.
- If today has no line (the month's plan has run out), take the first line under "Later", give it today's date, and say in the message that next month's topics need planning.
- If an earlier date's line is still unticked, a day was missed. Leave it, make today's video, and mention the missed topic in the message so the owner can decide.
- The line says what the mistake is. Give it to the cast as `CLAUDE.md` describes how they treat each other: Muji says it with full confidence and doubles down, Sere stirs it, Sarki destroys it with the right answer, Bahun piles in. Look at how the last few videos went and vary who explains what and how the fight builds.

## 3. Write the script

Copy `videos/vector-embeddings/` (`index.html`, `video.js`, `build_sprites.py` only) to `videos/<name>/`, and rewrite it for the topic. Keep its structure: one `SCRIPT` table that sets every line's time, `TURNS` merged from it, `SCENES` and labels timed with `at(n)`, `window.META` and `window.TIMELINE` built from the same lists.

- About 16 to 20 beats, 100 to 120 seconds in all. The first three beats are the opening from `CLAUDE.md`, word for word: the fixed giggle line, then Muji on `muji+sere/clip_01` asking Sere about the topic, then Sere answering.
- Long turns: two or three sentences each before the next person speaks. Use the beats in `CLAUDE.md`: a confident wrong answer and its correction, the doubling down and a bigger correction, a callback to the earlier mistake, Sarki's explosion, Muji giving in while blaming someone else, and a last word that roasts him and gives one real interview tip. Muji asks Sere at least once more later, and Sere answers.
- Lines in Roman Nepali the way people text (`x` for छ, technical words in English), each with its English meaning. Keep the pace function as it is in `vector-embeddings`, which leaves room for the angry voices.
- No word from the banned list in `voiceover/settings.json` anywhere in the script: if the topic seems to need one, say it another way.
- Make the explainer teach. Each step of the idea gets its own scene in the top half (diagrams, numbers moving, a before and after), with labels that are part of the diagram. Nothing in the caption band (y 868 to 1052), and nothing in the areas the apps cover (top 220 px, bottom 420 px, right 120 px of the lower half). Keep `META.caption_band`, the music and the `ending` clip from `vector-embeddings`: every video ends on the Twake Production card and its jingle.

## 4. Pick the footage

- Every turn shows its speaker, from `assets/people-hd` (every clip is there). `assets/people/clips.csv` says who is in each clip and what happens. The first two shots are fixed by the opening. Give each turn one shot, two at most in a long turn, and do not reuse yesterday's clip for the same moment if there is another.
- Write the shots into `build_sprites.py` (as in `vector-embeddings`: clip, first frame, frame count, and a crop that cuts off the black side bars or frames a face). The number of shots must match what `video.js` expects.

## 5. Render and look

- From `videos/`: `node render.js <name>` (it builds the sprites first; it takes 6 to 10 minutes, so run it in the background).
- The MP4 should be about 20 MB and must be under 50 MiB (`ls -l videos/<name>/out/`). Check that it ends on the Twake Production card with its jingle.
- Pull a frame from the middle of every scene and from every turn (`ffmpeg -ss <t> -i videos/<name>/out/<name>.mp4 -frames:v 1 <scratchpad>/f<t>.png`) and look at each one. Check: the labels are readable and inside the safe areas, nothing overlaps, the caption band is empty, the footage shows whoever is speaking, and the diagram matches what is being said at that moment. Fix and render again until it is right.

## 6. Publish

- `node publish.js <name> --dry-run`, then `node publish.js <name>`. This uploads the clean copy and writes `videos/<name>/published.json`. Do not push yet.

## 7. Write the voiced lines

The owner prefers Claude's lines to the model's, so write them yourself before pushing.

- `python3 voiceover/write_lines.py <name> --plan` prints, for every line but the fixed one, the original, who it is said to (`to`), its word limits, the three names dealt to it (`pick`), and its marks (`comeback`, `signature`, `joke`, `curse`).
- Read `voiceover/prompt.md` and follow it, with the rules in `CLAUDE.md` ("Voiceover"): everyone angry, a "!" in every line, the friend's name in every line, swearing with a reason from what was just said, roasts from the topic, the signature line word for word where marked, a your-mom or your-dad joke or a "teri aama ko" curse where marked, never a banned word. Make it sound like friends really fighting, not a list of insults: let the technical setup breathe and hit hardest in the reactions and punchlines, give Sarki one line that is nothing but a barrage, and let Muji get defensive and blame others.
- Write `lines.json` (`[{"n": 2, "caption": "...", "say": "..."}, ...]`, `say` in Devanagari) in the scratchpad, never in the repository, which is public. Check it with `python3 voiceover/write_lines.py <name> <scratchpad>/lines.json --check` and fix every line it flags. Then store it by running the same command without `--check`.
- Never print the lines in a workflow, a commit or a pushed file.

## 8. Push, and wait for the voiced copy

- Tick today's line in `videos/topics.md`. Commit `videos/<name>/` (`index.html`, `video.js`, `build_sprites.py`, `published.json`; `out/` and `sprites/` are ignored) and `videos/topics.md` to `main`, and push. The push starts the Voiceover workflow.
- `gh run list --workflow voiceover.yml --limit 1` gives the run; wait for it (`gh run watch <id> --exit-status`, about 10 minutes). If it fails, read the log for the reason (the log never holds the lines), fix what is in this repository and run it again by hand: `gh workflow run voiceover.yml -f name=<name>`. If it still fails, carry on without the voiced copy and say so.
- `python3 voiceover/fetch.py <name>-vulgar` downloads the voiced copy to `voiceover/work/<name>/<name>-vulgar.mp4`. Look at a few frames of it: captions in the band and readable, and the Twake Production card at the end.

## 9. Tell the owner

- Send both MP4s with SendUserFile (status `proactive`, so it reaches the phone): `videos/<name>/out/<name>.mp4` and `voiceover/work/<name>/<name>-vulgar.mp4`. Caption: the title and the length of each.
- Then a short message: the topic and its idea in one line, who gets what wrong, how long each copy is, anything that went wrong, and the bucket total from step 1 (say clearly if it is over 800 MB, as the free plan holds 1 GB). If PushNotification is available, also send one line saying the video is ready.
- If the run had to stop early, still send what exists and say which step stopped it and why.
