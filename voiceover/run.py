#!/usr/bin/env python3
"""Makes the voiced, captioned copy of a published video.

    python3 voiceover/run.py rnn              build voiceover/work/rnn/rnn-vulgar.mp4
    python3 voiceover/run.py rnn --save       also store it in Supabase
    python3 voiceover/run.py rnn --no-voice   captions only, no speech (needs no speech key)
    python3 voiceover/run.py rnn --fresh      ignore lines and audio kept from an earlier run
    python3 voiceover/run.py rnn --verbose    print the rewritten lines (leave off in public logs)

What it does:
  0. Downloads the published MP4 and its subtitle lines from Supabase.
  1. Has the language model rewrite every line (prompt.md sets the tone) as a caption for the
     screen, then asks it to spell those captions in Devanagari for the voice to read. Lines
     written by hand and stored with write_lines.py are used instead, when they fit the script.
  2. Has ElevenLabs, or failing that Fish Audio, say each line in its character's voice
     (settings.json). One speech model voices the whole video, so a character sounds the same
     from line to line.
  3. Gives every line the time it takes to say. The stretch of video under a line is slowed down
     or sped up to match, so no line is cut short and no two overlap. The video's length changes.
  4. Writes the captions into the video's blank band, a readable piece at a time, lays the music
     again under the new length, and turns it down while someone speaks.
  5. With --save, uploads the result and records it.

Needs ffmpeg with the Inter font installed, and these in the environment:
SUPABASE_URL, SUPABASE_SECRET_KEY, OPENROUTER_API_KEY, and ELEVEN_LABS_API_KEY or FISHAUDIO_API_KEY.
"""
import array
import base64
import datetime
import hashlib
import json
import math
import os
import pathlib
import random
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave

HERE = pathlib.Path(__file__).resolve().parent
SETTINGS = json.loads((HERE / 'settings.json').read_text())
PROMPT = (HERE / 'prompt.md').read_text().strip()
CUES = SETTINGS.get('mood_cues') or []
GAALI = re.search(r'^Gaali to use.*\n((?:.+\n)+)', PROMPT + '\n', re.M)     # the prompt's own lists: the lines under that heading
GAALI = [[g.strip(' .').lower() for g in row.split(':')[-1].split(',') if g.strip(' .')] for row in GAALI.group(1).splitlines()] if GAALI else []
NAMES = GAALI[0] if GAALI else []                                         # the first list holds what a friend is called; hands are dealt from it
GAALI = sorted({tuple(g.split()) for row in GAALI for g in row}, key=len, reverse=True)
PROMPT_WORDS = ' '.join(re.findall(r'[a-z]+', PROMPT.lower()))             # to catch a line that copies the prompt's examples
INSIDE = {pair for g in GAALI for pair in zip(g, g[1:])}                   # word pairs inside one gaali, such as "ko xora": never counted as a worn-out phrase
SWEAR = {word for g in GAALI for word in g}
FAVOURITES = set(SETTINGS.get('favourites', {}).get('gaali', []))                              # every word of the prompt's gaali
FORMAT = '''

You will be given a JSON object. "video" says what the video is about. "lines" holds the dialogue in the order it is spoken: "speaker" says the line to "to", "text" is the line as first written, and "english" is what it means. Reply with one JSON object and nothing else:
{"lines": [{"n": 1, "caption": "..."}]}
- "caption": your line, in Roman letters only, never Devanagari. Use at least "min_words" words and never more than "max_words": what you add is gaali, roast, joke and comeback.
- "pick" is a hand of names this line may call the friend, if one fits what is going on: every line gets a different hand, so the swearing changes from line to line.
- A line marked "fixed" is a catchphrase: return it exactly as it is.
- A line marked "comeback" opens with a comeback, a sentence of its own about the friend, then says its own line whole. No other line has one.
- A line marked "signature" has, as its comeback, the speaker's own line from the cartoon given there: word for word, then its own line whole.
- Every line says the name of the friend in "to".
- A line marked "joke" also tells a your-mom ("mom") or your-dad ("dad") joke about the friend, built from the topic.
- A line marked "curse" also has "teri aama ko" with its own tech word ("Teri aama ko RNN!").
- A line that comes with "last_try" and "problem" was written before and broke a rule: write it again so that the problem is gone.
- Return every line you were given, each with the "n" it came with.'''
SPOKEN = '''You prepare lines of Roman Nepali for a Nepali voice to read aloud. You will be given a JSON object with "lines". Reply with one JSON object and nothing else:
{"lines": [{"n": 1, "say": "..."}]}
- "say": the same line, word for word, written in Devanagari the way it is said in Nepal. Change nothing, add nothing and leave nothing out, however rude the line is.
- No Latin letters at all. Write English words, technical words and numbers in Devanagari too, the way a Nepali says them (RNN -> आर एन एन, hidden state -> हिडन स्टेट, overfitting -> ओभरफिटिङ, 99% -> उनान्सय प्रतिशत). The names are written ''' + ', '.join(
    v['spoken'] for v in SETTINGS['voices'].values()) + '.' + (f'''
- "say" may start with one mood cue in square brackets, in English, where one fits how the speaker says the line: {', '.join(f'[{c}]' for c in CUES)}.''' if CUES else '') + '''
- Return every line, each with the "n" it came with.'''
RATE = 44100                                   # the sample rate asked of the speech model
GAP = (0.06, 0.12)                             # quiet left before and after each spoken line, seconds: in an argument the next one comes in fast
BAND_MARGINS = (60, 120)                       # captions keep clear of the left edge and of the apps' buttons on the right
CAPTION_CHARS = 54                             # the most a caption shows at once: two rows of the band
LIMIT = 50 * 1024 * 1024                       # the bucket takes files up to 50 MiB


def http(method, url, headers, body=None, timeout=240):
    data = body if body is None or isinstance(body, bytes) else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, res.read()
    except urllib.error.HTTPError as err:
        return err.code, err.read()
    except (urllib.error.URLError, TimeoutError, ConnectionError) as err:
        return 0, str(err).encode()


def secret(*names):
    """A key from the environment. Without one, a placeholder: a Claude cloud session can swap in the real key."""
    return next((os.environ[n] for n in names if os.environ.get(n)), 'added-by-the-network-proxy')


def said(data):
    """The message in an error reply, short enough for a log."""
    try:
        found = json.loads(data)
        found = found.get('error', found)
        return str(found.get('message', found))[:160]
    except (ValueError, AttributeError):
        return data[:160].decode('utf-8', 'replace')


def supabase(method, path, body=None, headers=None, raw=False):
    base, key = os.environ.get('SUPABASE_URL', '').rstrip('/'), os.environ.get('SUPABASE_SECRET_KEY')
    if not base or not key:
        raise SystemExit('SUPABASE_URL and SUPABASE_SECRET_KEY must be set')
    head = {'apikey': key, 'Authorization': f'Bearer {key}', **(headers or {})}
    if body is not None and not isinstance(body, bytes):
        head.setdefault('Content-Type', 'application/json')
    status, data = http(method, base + path, head, body)
    if not 200 <= status < 300:
        raise SystemExit(f'Supabase {method} {path.split("?")[0]} failed: {status} {data[:200].decode("utf-8", "replace")}')
    return data if raw else (json.loads(data) if data else None)


# ---------------------------------------------------------------- 1. rewrite
def script(name, rows):
    """The video's subtitle lines, each with what the rewrite is asked for it ('ask'): who it is said to, its word limits and its marks."""
    lines = []
    for n, row in enumerate(rows, start=1):
        words = len(row['text'].split())
        others = [l['speaker'] for l in lines if l['speaker'] != row['data']['speaker']]       # he is talking to whoever spoke last
        lines.append({'n': n, 'start': float(row['start_seconds']), 'end': float(row['end_seconds']), 'speaker': row['data']['speaker'],
                      'text': row['text'], 'english': row['data'].get('english', ''),
                      'fixed': bool(row['data'].get('fixed')), 'say': row['data'].get('say'),
                      'ask': {'n': n, 'speaker': row['data']['speaker'], **({'to': others[-1]} if others else {}),
                              **({'fixed': True} if row['data'].get('fixed') else {}),
                              **({'comeback': True} if row['data']['speaker'] in SETTINGS.get('comebacks', {}).get('who', [])
                                 and any(l['speaker'] == row['data']['speaker'] for l in lines) else {}),
                              'text': row['text'], 'english': row['data'].get('english', ''),
                              'min_words': words + SETTINGS['extra_words'][0], 'max_words': words + SETTINGS['extra_words'][1]}})
        if lines[-1]['ask'].get('comeback'):                   # a comeback is a sentence of its own, so the line may grow by that much more
            lines[-1]['ask'].update({k: lines[-1]['ask'][k] + SETTINGS['comebacks']['words'] for k in ('min_words', 'max_words')})
    deal(name, [l['ask'] for l in lines])
    return lines


def written(video, lines):
    """Lines written by hand for this video, kept in public.written_lines: ({n: {caption, say}}, author), or (None, None).

    They are used only when every line but the fixed ones has one, written for the line the video says now: a row whose
    original is another line was written before the script changed."""
    try:
        rows = supabase('GET', f"/rest/v1/written_lines?video_id=eq.{video['id']}&style=eq.{SETTINGS['suffix']}&select=n,original,caption,say,author")
    except SystemExit as err:                      # no such table yet: the migration has not been applied
        print(f'  no written lines to look at ({str(err)[:80]})')
        return None, None
    if not rows:
        return None, None
    got = {r['n']: r for r in rows}
    stale = [l['n'] for l in lines if not l['fixed'] and (l['n'] not in got or got[l['n']]['original'] != l['text'])]
    if stale:
        print(f"  the written lines do not fit the script now (lines {', '.join(map(str, stale))}): the language model writes them instead")
        return None, None
    return ({l['n']: {'caption': l['text'], 'say': clean_say(l['say'] or l['text'])} if l['fixed'] else
             {'caption': ' '.join(got[l['n']]['caption'].split()), 'say': clean_say(got[l['n']]['say'])} for l in lines},
            sorted({got[l['n']]['author'] for l in lines if not l['fixed']})[0])


def problems(lines, new):
    """What breaks a rule of the rewrite in finished lines: {n: why}."""
    asks, captions = [l['ask'] for l in lines], {n: v['caption'] for n, v in new.items()}
    bad = {a['n']: why for a in asks if (why := caption_problem(a, captions[a['n']]) or say_problem(a, new[a['n']]['say']))}
    return {**worn_out(asks, captions), **bad}


def clean_say(say):
    """The words for the voice, with at most one mood cue, at the start, and only one the settings allow."""
    cue = re.match(r'\s*\[([^\]]*)\]', say)
    cue = cue.group(1).strip().lower() if cue else ''
    words = ' '.join(re.sub(r'\[[^\]]*\]', ' ', say).split())
    return (f'[{cue}] ' if cue in CUES else '') + words


def ask(system, payload, temperature, field, wrong, wrong_together=None):
    """One text for every line from the language model: ({n: text}, {n: what is still wrong with it}).

    `wrong(line, text)` says what is wrong with a text, or returns nothing; `wrong_together(lines, {n: text})` does the
    same for what only shows across lines. Lines that come back wrong are sent again on their own, each with the
    last try and the reason, four times at most. The lines that were right are kept."""
    head = {'Authorization': f"Bearer {secret('OPENROUTER_API_KEY', 'OPENROUTER_KEY')}", 'Content-Type': 'application/json'}
    todo, got, bad, problem = payload['lines'], {}, {}, ''
    for _ in range(5):
        send = {**payload, 'lines': [{**l, **({'last_try': got[l['n']], 'problem': bad[l['n']]} if l['n'] in bad else {})} for l in todo]}
        body = {'model': SETTINGS['llm_model'], 'temperature': temperature, 'response_format': {'type': 'json_object'},
                'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': json.dumps(send, ensure_ascii=False)}]}
        status, data = http('POST', 'https://openrouter.ai/api/v1/chat/completions', head, body)
        if not 200 <= status < 300:
            problem = f'{status} {said(data)}'
            continue
        try:
            text = json.loads(data)['choices'][0]['message']['content']
            found = json.loads(text[text.index('{'):text.rindex('}') + 1])['lines']
            out = {int(x['n']): ' '.join(str(x[field]).split()) for x in found}
        except (KeyError, ValueError, TypeError) as err:
            problem = f'unreadable reply ({err.__class__.__name__})'
            continue
        if not all(out.get(l['n']) for l in todo):
            problem = 'reply left lines out'
            continue
        got.update({l['n']: out[l['n']] for l in todo})
        bad = {l['n']: why for l in todo if (why := wrong(l, out[l['n']]))}
        for n, why in (wrong_together(payload['lines'], got) if wrong_together else {}).items():
            if n in out and n not in bad:          # only a line that was just written is sent back
                bad[n] = why
        todo = [l for l in todo if l['n'] in bad]
        if not todo:
            break
    if len(got) < len(payload['lines']):
        raise SystemExit(f'the language model did not return usable lines: {problem}')
    return got, bad


def gaali_of(text):
    """The prompt's swear words a caption has, in order, with "randi ko ban" as one and not as three."""
    words, i, found = re.findall(r'[a-z]+', text.lower()), 0, []
    while i < len(words):
        hit = next((g for g in GAALI if tuple(words[i:i + len(g)]) == g), None)
        found, i = found + ([' '.join(hit)] if hit else []), i + (len(hit) if hit else 1)
    return found


def gaali_in(text):
    return len(gaali_of(text))


def gaali_run(text):
    """The most gaali said one straight after another, with no other word between them ("muji randi ko ban sala" is 3)."""
    words, i, run, most = re.findall(r'[a-z]+', text.lower()), 0, 0, 0
    while i < len(words):
        hit = next((g for g in GAALI if tuple(words[i:i + len(g)]) == g), None)
        run = run + 1 if hit else 0
        most, i = max(most, run), i + (len(hit) if hit else 1)
    return most


def deal(name, asks, hand=3):
    """Gives every line a hand of the prompt's names to choose from, a different one each time.

    Asked to choose freely from the whole list, the model puts the same two on every line. The same video always gets the same deal."""
    deck = random.Random(name).sample(NAMES, len(NAMES))
    comebacks = SETTINGS.get('comebacks', {})
    for who, line in comebacks.get('signature', {}).items():    # his own line from the cartoon is his first comeback
        ask = next((a for a in asks if a.get('comeback') and a.get('speaker') == who), None)
        if ask:
            ask['signature'] = line
            ask.update({k: ask[k] + max(0, len(line.split()) - comebacks.get('words', 0)) for k in ('min_words', 'max_words') if k in ask})
    for i, ask in enumerate(a for a in asks if not a.get('fixed') and deck):
        ask['pick'] = [deck[(2 * i + k) % len(deck)] for k in range(min(hand, len(deck)))]
    # Every few plain lines carry a your-mom or your-dad joke, by turns: left to choose, the model tells none or one on every line.
    jokes = SETTINGS.get('jokes', {})
    every, kinds = jokes.get('every', 0), jokes.get('kinds', [])
    for i, ask in enumerate(a for a in asks if not a.get('fixed') and not a.get('comeback')):
        if every and kinds and i % every == every - 1:
            ask['joke'] = kinds[i // every % len(kinds)]
            ask.update({k: ask[k] + jokes.get('words', 0) for k in ('min_words', 'max_words') if k in ask})
        elif every and i % every == 1:             # and others swear by the friend's mother with the line's tech word (never the first line: nobody is wrong yet)
            ask['curse'] = True
            ask.update({k: ask[k] + jokes.get('curse_words', 0) for k in ('min_words', 'max_words') if k in ask})


def worn_out(lines, got):
    """The lines that repeat what the lines before them have used up: {n: why}.

    Left alone, the model opens every line the same way, hangs the same insult on each and tells one comeback
    story twice. So a pair of words that the line's own text does not have may come back in a quarter of the
    lines and no more, and so may a gaali that is not in the line's own hand. Two words of one gaali are not
    such a pair: "lado ko tuppo" and "randi ko ban" are different gaali. And no comeback, which is a line's
    opening sentence, may share two runs of three words, gaali aside, with a comeback before it. Each "teri aama ko"
    swears by a word that no line before it has sworn by."""
    limit, seen, told, cursed, bad = max(2, len(lines) // 4), {}, {}, {}, {}
    sworn_by = {l['n']: re.findall(r'teri aama ko ([a-z]+)', got[l['n']].lower()) for l in lines if not l.get('fixed')}
    favoured = max(limit, round(len(lines) * SETTINGS.get('favourites', {}).get('share', 0)))     # the favourites may come back more often
    for l in lines:
        if l.get('fixed'):
            continue
        words, own = re.findall(r'[a-z]+', got[l['n']].lower()), re.findall(r'[a-z]+', l['text'].lower())
        pairs = set(zip(words, words[1:])) - set(zip(own, own[1:])) - INSIDE
        names = set(gaali_of(got[l['n']])) - set(gaali_of(l['text']))
        first = re.findall(r'[a-z]+', re.split(r'[.!?]', got[l['n']], maxsplit=1)[0].lower()) if l.get('comeback') else []      # the comeback is the opening sentence
        story = {t for t in zip(first, first[1:], first[2:]) if not SWEAR & set(t)} - set(zip(own, own[1:], own[2:]))
        again = sorted(t for t in story if t in told and sum(told.get(u) == told[t] for u in story) > 1)   # one shared run is the way a comeback ends, not its story
        spent = sorted(g for g in names - set(l.get('pick', [])) if seen.get(g, 0) >= (favoured if g in FAVOURITES else limit))
        over = sorted(p for p in pairs if seen.get(p, 0) >= limit)
        sworn = re.findall(r'teri aama ko ([a-z]+)', ' '.join(words))         # "teri aama ko RNN": what each one swears by is new every time
        twice = next((w for w in sworn if w in cursed), None)
        if twice:
            taken = lambda n: ', '.join(sorted({w for m, ws in sworn_by.items() if m != n for w in ws}))
            bad[l['n']] = f'"teri aama ko {twice}" was the curse of line {cursed[twice]}. Other lines swear by {taken(l["n"])}: swear by a word of this line that none of them uses'
            bad.setdefault(cursed[twice], f'"teri aama ko {twice}" is the curse of line {l["n"]} too. Other lines swear by {taken(cursed[twice])}: swear by a word of this line that none of them uses')   # whichever of the two was just written goes back
        elif again:
            bad[l['n']] = f'"{" ".join(again[0])}": this comeback tells the story that line {told[again[0]]} told. Make up a different story here'
        elif spent:
            bad[l['n']] = f'"{spent[0]}" is in {seen[spent[0]]} lines before this one already: use other gaali here'
        elif over:
            bad[l['n']] = f'"{" ".join(over[0])}" is in {seen[over[0]]} lines before this one already: say it another way here'
        for p in pairs | names:
            seen[p] = seen.get(p, 0) + 1
        for t in story:
            told.setdefault(t, l['n'])
        for w in sworn:
            cursed.setdefault(w, l['n'])
    return bad


def caption_problem(line, text):
    """What is wrong with a rewritten caption, if anything."""
    if re.search('[\u0900-\u097f]', text):
        return 'Roman letters only, no Devanagari'
    if line.get('fixed'):
        return ''
    words = len(text.split())
    if words < line['min_words']:
        return f'too tame, {words} words: use at least {line["min_words"]}, the added ones being gaali, roast or comeback'
    if words > line['max_words'] + 1:
        return f'too long, {words} words: {line["max_words"]} at most, with nothing the line says left out'
    banned = next((b for b in SETTINGS.get('banned', []) if re.search(rf'\b{b}', text, re.I) and not re.search(rf'\b{b}', line['text'], re.I)), None)
    if banned:
        return f'"{banned}" is never said, in any form: use another gaali'
    if '!' not in text:
        return 'too calm: they are angry the whole time, so every line shouts at least once with a "!"'
    if GAALI and gaali_in(text) < SETTINGS.get('min_gaali', 0):
        return f'too tame, {gaali_in(text)} gaali: every line has at least {SETTINGS["min_gaali"]}, each with a reason from what is going on'
    if gaali_run(text) >= 3:
        return f'{gaali_run(text)} gaali in a row with nothing between them: two together at most, each with a reason from what is going on'
    alone = [w for w in re.findall(r'(?:^|[.!?])\s*([A-Za-z]+)[.!?]', text) if not re.search(rf'(?:^|[.!?])\s*{w}[.!?]', line['text'], re.I)]
    if alone:
        return f'"{alone[0]}" stands alone as its own sentence: put it inside a sentence'
    if len(re.findall(r'[,.!?]', text)) < words // 12:
        return 'hardly any punctuation: a comma, full stop or question mark every ten words or so'
    said, own = re.findall(r'[a-z]+', text.lower()), ' '.join(re.findall(r'[a-z]+', line['text'].lower()))
    signature = ' '.join(re.findall(r'[a-z]+', line.get('signature', '').lower()))  # the speaker's own line from the cartoon is in the prompt too
    if signature and signature not in ' '.join(said):
        return f'this line is marked "signature": its comeback is "{line["signature"]}", word for word, then the line itself'
    copied = next((run for i in range(len(said) - 5) if (run := ' '.join(said[i:i + 6])) in PROMPT_WORDS and run not in own and run not in signature), None)
    if copied:
        return f'"{copied}" is copied from the examples you were shown: they only show the shape, make up your own'
    if 'hoina ho sere' in ' '.join(said) and 'hoina ho sere' not in own:
        return '"Hoina ho Sere" is the catchphrase of the opening only: no other line says it'
    if line.get('curse') and 'teri aama ko' not in ' '.join(said):
        return 'this line is marked "curse" and has no "teri aama ko" with its tech word: add it, at the start or as the last jab'
    joke = {'mom': 'aama', 'dad': 'bau'}.get(line.get('joke'))
    if joke and joke not in said:
        return f'this line is marked "joke": "{line["joke"]}" and has no joke about the friend\'s {joke}: add one, built from the topic'
    if line.get('comeback'):                       # the comeback is about the friend: it must not swallow the speaker's own line
        first, mine = re.findall(r'[a-z]+', re.split(r'[.!?]', text, maxsplit=1)[0].lower()), own.split()
        if {tuple(first[i:i + 4]) for i in range(len(first) - 3)} & {tuple(mine[i:i + 4]) for i in range(len(mine) - 3)}:
            return 'the comeback is a sentence of its own about the friend, with a full stop after it: the line itself comes after it, whole, and is not quoted inside it'
    for name in SETTINGS['voices']:                # "muji" is also a swear word, so that name cannot be checked
        there, was = re.search(rf'\b{name}\b', text, re.I), re.search(rf'\b{name}\b', line['text'], re.I)
        if was and not there:
            return f'the line names {name}: keep the name where it was'
        if there and not was and name not in ('Muji', line.get('to')):
            return f'{line["speaker"]} is talking to {line.get("to", "his friend")}, not to {name}'
    if line.get('to') and not re.search(rf'\b{line["to"]}\b', text, re.I):
        return f'{line["speaker"]} is talking to {line["to"]}: say his name, "{line["to"]}", in the line'
    return ''


def say_problem(line, text):
    if re.search('[A-Za-z]', re.sub(r'^\s*\[[^\]]*\]', '', text)):
        return 'no Latin letters: every word in Devanagari'
    return ''


def rewrite(lines, about):
    """lines: [{n, speaker, to, text, english, min_words, max_words, fixed?}] -> {n: {caption, say}}

    Two requests. The first writes the captions, in Roman letters. The second spells those same captions in Devanagari for the voice.
    Asked for both at once, the model mixes the two scripts."""
    captions, bad = ask(PROMPT + FORMAT, {'video': about, 'lines': lines}, 0.9, 'caption', caption_problem, worn_out)
    for l in lines:
        if l.get('fixed') or 'Devanagari' in bad.get(l['n'], ''):       # a fixed line stays as written; so does one the caption font could not draw
            captions[l['n']] = l['text']
    says, _ = ask(SPOKEN, {'lines': [{'n': l['n'], 'speaker': l['speaker'], 'caption': captions[l['n']]} for l in lines]}, 0.2, 'say', say_problem)
    return {l['n']: {'caption': captions[l['n']], 'say': clean_say(says[l['n']])} for l in lines}, bad


# ----------------------------------------------------------------- 2. voices
class NoCredit(Exception):
    """The account cannot use this speech model: no credit left, or the plan does not allow the model or the voice."""


PROVIDERS = {'gemini': 'Gemini', 'elevenlabs': 'ElevenLabs', 'fish': 'Fish Audio'}
# Gemini 3.8 reads square brackets as speaker names: a mood cue becomes a sound in angle brackets and a style for the whole line.
GEMINI_CUES = {'laughing': ('<laugh>', 'mocking, angry laugh'), 'angry': ('', 'angry, shouting'), 'shouting': ('', 'shouting loudly, furious'),
               'sighing': ('<sigh>', 'fed up, angry')}
ELEVEN_TAGS = {'laughing': 'laughs', 'shouting': 'shouts', 'whispering': 'whispers', 'sighing': 'sighs'}   # ElevenLabs' words for the mood cues


def to_samples(data, tempo=1.0):
    """Any audio the provider sent, as 16-bit mono samples at RATE."""
    args = ['-f', 's16le', '-ar', '24000', '-ac', '1'] if data[:4] != b'RIFF' else []       # ElevenLabs sends bare samples at 24 kHz
    done = subprocess.run(['ffmpeg', '-loglevel', 'error', *args, '-i', 'pipe:0', *(['-af', f'atempo={tempo}'] if tempo != 1 else []),
                           '-f', 's16le', '-ac', '1', '-ar', str(RATE), 'pipe:1'], input=data, capture_output=True)
    return done.stdout if done.returncode == 0 and len(done.stdout) > RATE // 2 else b''


def gemini_text(text, speaker):
    """A line for Gemini: (the words, with a mood cue turned into a sound tag, and the style of the whole line).

    The style is the cue's when the line has one, otherwise the character's own from settings.json, and stays a few words long:
    a long one makes the voice drift. Stage directions are never written into the words."""
    cue = re.match(r'\[(\w+)\]\s*', text)
    tag, style = GEMINI_CUES.get(cue.group(1), ('', '')) if cue else ('', '')
    words = re.sub(r'\[[^\]]*\]\s*', '', text).strip()
    return (f'{tag} {words}' if tag else words), style or SETTINGS['voices'][speaker].get('gemini', {}).get('style', '')


def gemini_audio(data):
    """The WAV in a reply from Gemini's Interactions API: the last audio the model gave back."""
    reply = json.loads(data)
    for step in reversed(reply.get('steps', [])):
        for part in reversed(step.get('content') or []):
            if part.get('data') and (part.get('type') == 'audio' or str(part.get('mime_type', '')).startswith('audio')):
                return base64.b64decode(part['data'])
    return b''


def wait_asked(data):
    """How long a refusal for too many requests says to wait, in seconds, if it says."""
    found = re.search(rb'"retryDelay":\s*"(\d+)', data or b'')
    return int(found.group(1)) if found else 0


def speak(text, speaker, engine):
    """One line of speech, as 16-bit mono samples at RATE."""
    voice, name = SETTINGS['voices'][speaker][engine['provider']], PROVIDERS[engine['provider']]
    if engine['provider'] == 'gemini':
        # Gemini 3.8 takes Devanagari as it is and finds the language itself; it sends a whole WAV at 24 kHz, and takes no speed.
        words, style = gemini_text(text, speaker)
        url = 'https://generativelanguage.googleapis.com/v1beta/interactions'
        head = {'x-goog-api-key': secret('GOOGLE_API_KEY', 'GEMINI_API_KEY'), 'Content-Type': 'application/json'}
        part = {'type': 'text', 'text': words, **({'annotations': [{'type': 'speech_metadata', 'style': style}]} if style else {})}
        body = {'model': engine['model'], 'input': [{'type': 'user_input', 'content': [part]}], 'response_format': {'type': 'audio'},
                'generation_config': {'speech_config': [{'voice': voice['id']}]}}
        tempo, refused = voice.get('speed', 1), (400, 401, 403, 404)          # a key or plan that does not allow it, or a voice that is gone
    elif engine['provider'] == 'elevenlabs':
        # The newest models take no speed, so a voice's speed is applied afterwards. Samples above 24 kHz need a higher plan.
        text = re.sub(r'^\[(\w+)\]', lambda m: f'[{ELEVEN_TAGS.get(m.group(1), m.group(1))}]', text)
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice['id']}?output_format=pcm_24000"
        head = {'xi-api-key': secret('ELEVEN_LABS_API_KEY', 'ELEVENLABS_API_KEY'), 'Content-Type': 'application/json'}
        body = {'text': text, 'model_id': engine['model'], 'language_code': 'ne', 'voice_settings': SETTINGS.get('elevenlabs', {})}
        tempo, refused = voice.get('speed', 1), (400, 401, 402, 403, 404)        # no credit left, a plan that does not allow it, or a voice that is gone
    else:
        url = 'https://api.fish.audio/v1/tts'
        head = {'Authorization': f"Bearer {secret('FISHAUDIO_API_KEY', 'FISH_AUDIO_API_KEY')}", 'Content-Type': 'application/json', 'model': engine['model']}
        body = {'text': text, 'reference_id': voice['id'], 'format': 'wav', 'sample_rate': RATE, 'latency': 'normal',
                'prosody': {'speed': voice.get('speed', 1), 'volume': 0}}
        tempo, refused = 1, (401, 402)
    problem = ''
    for attempt in range(6):
        status, data = http('POST', url, head, body, timeout=180)
        if status == 200:
            samples = to_samples(gemini_audio(data) if engine['provider'] == 'gemini' else data, tempo)
            if samples:
                return samples
            problem = 'the audio came back empty'
        else:
            problem = f'{status}: {said(data)}'
            if status in refused:
                raise NoCredit(problem)
            if status not in (0, 408, 429, 500, 502, 503, 504):
                break                              # a refusal that waiting will not change
        # too many requests at once, or a passing fault: wait as long as the reply asks, or longer each time, and try again
        time.sleep(min(max(3 * 2 ** attempt, wait_asked(data) + 1), 65))
    if problem.startswith('429'):
        raise NoCredit(problem)                    # still too many after waiting: the day's or the plan's allowance is spent
    raise SystemExit(f'{name} could not say a line ({problem})')


def tidy(pcm, pauses=True):
    """Cuts the silence off both ends, shortens long pauses inside the line, and brings it to an even level."""
    s = array.array('h')
    s.frombytes(pcm[:len(pcm) // 2 * 2])
    win, floor = RATE // 100, 32768 * 10 ** (-42 / 20)
    loud = [i for i in range(0, len(s) - win, win) if max(abs(v) for v in s[i:i + win]) > floor]
    if not loud:
        return array.array('h')
    pad = 3 * win
    s = s[max(0, loud[0] - pad):min(len(s), loud[-1] + win + pad)]
    if pauses:
        s = shorten_pauses(s, win)
    rms = math.sqrt(sum(v * v for v in s) / len(s)) or 1
    gain = min(32768 * 10 ** (-18 / 20) / rms, 30000 / max(abs(v) for v in s))
    return array.array('h', (int(v * gain) for v in s))


def voice_line(line, new, engine, work, fresh):
    """Speaks one line, whole. Returns (wav path, details)."""
    voice = SETTINGS['voices'][line['speaker']][engine['provider']]
    take = voice.get('opening') if line.get('fixed') and (HERE.parent / voice.get('opening', '-')).is_file() else None    # the catchphrase, said once and kept
    path, note = work / f"line{line['n']:02d}.wav", work / f"line{line['n']:02d}.json"
    want = {'say': new['say'], 'voice': voice['id'], 'voice_name': voice.get('name'), 'model': f"{engine['provider']}/{engine['model']}",
            'speed': voice.get('speed', 1), **({'settings': SETTINGS.get('elevenlabs', {})} if engine['provider'] == 'elevenlabs' else {}),
            **({'style': gemini_text(new['say'], line['speaker'])[1]} if engine['provider'] == 'gemini' else {}),
            **({'take': take, 'take_sha': hashlib.sha256((HERE.parent / take).read_bytes()).hexdigest()[:16]} if take else {})}
    if path.exists() and note.exists() and not fresh:
        kept = json.loads(note.read_text())
        if all(kept.get(k) == v for k, v in want.items()):
            return path, kept
    samples = tidy(to_samples((HERE.parent / take).read_bytes(), voice.get('speed', 1)), pauses=False) if take else tidy(speak(new['say'], line['speaker'], engine))
    if len(samples) < RATE // 5:
        raise SystemExit(f"line {line['n']} came back silent")
    with wave.open(str(path), 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(samples.tobytes())
    details = {**want, 'seconds': round(len(samples) / RATE, 3)}
    note.write_text(json.dumps(details, ensure_ascii=False))
    return path, details


def voice_all(lines, new, work, fresh):
    """Every line spoken by one speech model: the first in the settings that the account can use. Returns (its name, the lines)."""
    for engine in SETTINGS['tts']:
        label = f"{engine['provider']}/{engine['model']}"
        if not all(SETTINGS['voices'][l['speaker']].get(engine['provider'], {}).get('id') for l in lines):
            print(f'  {label}: skipped, a character has no voice for it in settings.json')
            continue
        try:
            return label, [voice_line(line, new[line['n']], engine, work, fresh) for line in lines]
        except NoCredit as why:
            print(f"  {label}: the account cannot use it ({str(why).split(':')[0]}); using the next speech model for the whole video")
    raise SystemExit('no speech model in settings.json could be used: add credit at Gemini, ElevenLabs or Fish Audio, or list a free model')


def shorten_pauses(s, win):
    """Cuts every pause inside a line down to SETTINGS['max_pause'] seconds.

    The voice stops for a long breath at every full stop and "!", which sounds read out rather than shouted in an argument.
    A pause is a stretch quieter than 35 dB under the line's loudest moment; half of what is kept stays on each side of the cut."""
    most = round(SETTINGS.get('max_pause', 0) * RATE)
    if not most or not s:
        return s
    floor, keep, a, quiet = max(abs(v) for v in s) * 10 ** (-35 / 20), [], 0, None
    for i in range(0, len(s), win):
        if max(abs(v) for v in s[i:i + win]) < floor:
            quiet = i if quiet is None else quiet
            continue
        if quiet is not None and i - quiet > most:
            keep.append((a, quiet + most // 2))
            a = i - most // 2
        quiet = None
    out = array.array('h')
    for x, y in keep + [(a, len(s))]:
        out.extend(s[x:y])
    return out


# ---------------------------------------------------------------- 3. timing
def lay_out(lines, duration, fps, spoken):
    """Cuts the source video where the lines start and end, and decides how long each piece plays now.
    Returns the pieces (source frames a to b, shown over n frames) and the new length in seconds.
    Each line also gets its new start and end."""
    frame = lambda t: round(t * fps)
    pieces, at = [], 0
    for line in lines:
        a, b = max(frame(line['start']), at), frame(line['end'])
        if a > at:
            pieces.append({'a': at, 'b': a, 'n': a - at})          # nobody speaks here: left as it is
        n = b - a
        if spoken:
            n = max(math.ceil((sum(GAP) + line['seconds']) * fps), round(n * SETTINGS['stretch']['fastest']))
        pieces.append({'a': a, 'b': b, 'n': n, 'line': line})
        at = b
    if frame(duration) > at:
        pieces.append({'a': at, 'b': frame(duration), 'n': frame(duration) - at})
    at = 0
    for piece in pieces:
        if 'line' in piece:
            piece['line']['new_start'], piece['line']['new_end'] = at / fps, (at + piece['n']) / fps
        at += piece['n']
    return pieces, at / fps


def video_graph(pieces, fps):
    """The ffmpeg filters that cut the video into its pieces, slow down or speed up each one to its
    new length (to the exact frame), join them again and write the captions on."""
    parts = [f'[0:v]split={len(pieces)}' + ''.join(f'[s{k}]' for k in range(len(pieces)))]
    for k, p in enumerate(pieces):
        cut = f"[s{k}]trim=start_frame={p['a']}:end_frame={p['b']},setpts=PTS-STARTPTS"
        if p['n'] != p['b'] - p['a']:
            cut += (f",setpts=PTS*{p['n'] / (p['b'] - p['a']):.6f},fps={fps},"
                    f"tpad=stop_mode=clone:stop=3,trim=end_frame={p['n']},setpts=PTS-STARTPTS")
        parts.append(f'{cut}[p{k}]')
    parts.append(''.join(f'[p{k}]' for k in range(len(pieces))) + f'concat=n={len(pieces)}:v=1:a=0,subtitles=captions.ass[v]')
    return ';'.join(parts)


# --------------------------------------------------------------- 4. captions
def split_caption(text, most=CAPTION_CHARS):
    """A caption cut into pieces short enough to read in the band, at sentence ends and commas where it can."""
    words = text.split()
    if len(text) <= most or len(words) < 2:
        return [text]
    aim = len(text) / math.ceil(len(text) / most)
    best = {0: (0.0, [])}                          # words used so far -> (cost, where the pieces end)
    for end in range(1, len(words) + 1):
        for start in range(end):
            if start not in best:
                continue
            piece = ' '.join(words[start:end])
            if len(piece) > most and end - start > 1:
                continue
            stop = 0 if end == len(words) or piece[-1] in '.!?…' else 0.25 if piece[-1] in ',;:' else 0.7
            cost = best[start][0] + ((len(piece) - aim) / aim) ** 2 + stop
            if end not in best or cost < best[end][0]:
                best[end] = (cost, best[start][1] + [end])
    ends = best[len(words)][1]
    return [' '.join(words[a:b]) for a, b in zip([0] + ends[:-1], ends)]


def ass_time(t):
    return f'{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}'


def captions_file(lines, new, band, path):
    """Captions for the blank band, centred on it. A long line is shown a piece at a time, each piece
    for its share of the time the line takes to say. Returns {n: [{start, end, text}]}."""
    left, right = BAND_MARGINS
    middle, rows, shown = (band[0] + band[1]) / 2, [], {}
    for line in lines:
        parts = split_caption(re.sub(r'[{}\\\n]', ' ', new[line['n']]['caption']).strip())
        first, last = line['new_start'] + 0.02, line['new_end'] - 0.05
        begins = line['new_start'] + GAP[0] if 'seconds' in line else first
        takes = line['seconds'] if 'seconds' in line else last - first
        weight = [len(re.sub(r'\W', '', part)) + (3 if part[-1] in '.!?…,;:' else 0) for part in parts]
        edges = [first] + [begins + takes * sum(weight[:k]) / sum(weight) for k in range(1, len(parts))] + [last]
        shown[line['n']] = []
        for k, part in enumerate(parts):
            size = 62 if len(part) <= 24 else 54 if len(part) <= CAPTION_CHARS else 44
            rows.append(f"Dialogue: 0,{ass_time(edges[k])},{ass_time(edges[k + 1])},Line,,0,0,0,,"
                        f"{{\\an5\\pos({(left + 1080 - right) / 2:.0f},{middle:.0f})\\fs{size}\\fad(80,60)}}{part}")
            shown[line['n']].append({'start': round(edges[k], 3), 'end': round(edges[k + 1], 3), 'text': part})
    path.write_text(f'''[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Line,Inter,54,&H00FFF1F6,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,{left},{right},0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
''' + '\n'.join(rows) + '\n', encoding='utf-8')
    return shown


# ------------------------------------------------------------------ 5. sound
def ffmpeg(*args, cwd=None):
    done = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *args], cwd=cwd, capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(f'ffmpeg failed: {done.stderr.strip()[-600:]}')
    return done.stderr


def has_sound(path):
    found = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', str(path)],
                           capture_output=True, text=True).stdout
    return bool(found.strip())


def tempos(speed):
    """A change of speed as steps ffmpeg's atempo accepts (each between a half and double)."""
    steps = []
    while speed < 0.5 or speed > 2:
        step = 0.5 if speed < 0.5 else 2
        steps.append(step)
        speed /= step
    return steps + [speed]


def mix_audio(video, pieces, spoken, total, fps, work):
    """The voices over the music, the music turned down while someone speaks, at the loudness the
    settings ask for. The music is laid again from the repo's own file, so it plays at its normal
    speed under the new length; a video whose music file is not known keeps its own sound, stretched."""
    music = video['metadata'].get('music')
    asset = HERE.parent / 'assets' / 'music' / pathlib.Path(str(music.get('file') or '-')).name if isinstance(music, dict) else None
    under = SETTINGS['music_under_voice']
    if asset and asset.is_file():
        inputs = ['-stream_loop', '-1', '-ss', f"{float(music.get('start', 0)):.3f}", '-t', f'{total:.3f}', '-i', str(asset)]
        parts = [f"[0:a]aresample=48000,aformat=channel_layouts=stereo,volume={float(music.get('volume', 1)) * under:.4f},"
                 f"afade=t=in:d=0.5,afade=t=out:st={max(0, total - 1.5):.3f}:d=1.5[music]"]
    elif has_sound(work / 'source.mp4'):
        inputs, parts = ['-i', str(work / 'source.mp4')], []
        for k, p in enumerate(pieces):
            speed = ','.join(f'atempo={step:.5f}' for step in tempos((p['b'] - p['a']) / p['n']))
            parts.append(f"[0:a]atrim=start={p['a'] / fps:.4f}:end={p['b'] / fps:.4f},asetpts=PTS-STARTPTS,{speed}[m{k}]")
        parts.append(''.join(f'[m{k}]' for k in range(len(pieces))) + f'concat=n={len(pieces)}:v=0:a=1,aresample=48000,aformat=channel_layouts=stereo,volume={under}[music]')
    else:
        inputs, parts = ['-f', 'lavfi', '-t', f'{total:.3f}', '-i', 'anullsrc=r=48000:cl=stereo'], ['[0:a]anull[music]']
    for k, (line, path) in enumerate(spoken, start=1):
        inputs += ['-i', str(path)]
        parts.append(f'[{k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={round((line["new_start"] + GAP[0]) * 1000)}:all=1[v{k}]')
    names = ''.join(f'[v{k}]' for k in range(1, len(spoken) + 1))
    parts.append(f'{names}amix=inputs={len(spoken)}:normalize=0,asplit=2[key][voice]')
    parts.append('[music][key]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=400[low]')
    parts.append(f'[low][voice]amix=inputs=2:normalize=0:duration=longest,apad,atrim=end={total:.3f}[out]')
    rough = work / 'mix.wav'
    ffmpeg(*inputs, '-filter_complex', ';'.join(parts), '-map', '[out]', '-ar', '48000', str(rough))
    heard = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(rough), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    loudness = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', heard)[-1])
    target = SETTINGS['loudness_lufs']
    noise = SETTINGS.get('noise') or {}
    if noise.get('db') is None:
        ffmpeg('-i', str(rough), '-af', f'volume={target - loudness:.2f}dB,alimiter=limit=0.89:level=false', '-ar', '48000', str(work / 'audio.wav'))
        return target
    # A faint, steady noise under everything, so the voices sound like a room and not a studio.
    source = f"anoisesrc=color={noise.get('color', 'pink')}:sample_rate=48000:amplitude=0.5:seed=7"
    probe = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'lavfi', '-t', '5', '-i', source, '-af', 'astats=measure_overall=RMS_level:measure_perchannel=0', '-f', 'null', '-'],
                           capture_output=True, text=True).stderr
    level = float(re.findall(r'RMS level dB:\s+(-?[\d.]+)', probe)[-1])
    ffmpeg('-i', str(rough), '-f', 'lavfi', '-t', f'{total:.3f}', '-i', source, '-filter_complex',
           f"[0:a]volume={target - loudness:.2f}dB[v];[1:a]aformat=channel_layouts=stereo,volume={noise['db'] - level:.2f}dB[n];"
           f"[v][n]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.89:level=false[out]", '-map', '[out]', '-ar', '48000', str(work / 'audio.wav'))
    return target


def ending_clip(video):
    """The clip the source video ends on (window.ENDING, kept in its metadata), from assets/ending, if there is one."""
    name = video['metadata'].get('ending')
    path = HERE.parent / 'assets' / 'ending' / pathlib.Path(str(name)).name if name else None
    return path if path and path.is_file() else None


def build(video, pieces, spoken, total, fps, work, out):
    """Writes the finished MP4, small enough for the bucket, with the source's ending clip after the
    last line (a voiced copy only). Returns its loudness, when it has voices."""
    loudness = mix_audio(video, pieces, spoken, total, fps, work) if spoken else None
    end = ending_clip(video) if spoken else None
    sound_in = ['-i', 'audio.wav'] if spoken else []
    graph, picture, sound = video_graph(pieces, fps), '[v]', '1:a'
    if end:
        w, h = video['width'], video['height']
        sound_in += ['-i', str(end)]
        graph += (f";[v]setsar=1,format=yuv420p[main];[2:v]fps={fps},scale={w}:-2:flags=lanczos,pad={w}:{h}:0:(oh-ih)/2:black,setsar=1,format=yuv420p[end];"
                  f"[1:a]aresample=48000,aformat=channel_layouts=stereo[said];[2:a]aresample=48000,aformat=channel_layouts=stereo[endsound];"
                  f"[main][said][end][endsound]concat=n=2:v=1:a=1[vv][aa]")
        picture, sound = '[vv]', '[aa]'
    seconds = total + (float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(end)],
                                            capture_output=True, text=True).stdout) if end else 0)
    sound_out = ['-map', sound, '-c:a', 'aac', '-b:a', '128k'] if spoken else ['-map', '0:a?', '-c:a', 'copy']
    rate = int(min(1500, 0.92 * LIMIT * 8 / seconds / 1000 - 200))         # kbps for the picture: small, and always under 50 MiB
    ffmpeg('-i', 'source.mp4', *sound_in, '-filter_complex', graph, '-map', picture, *sound_out,
           '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-maxrate', f'{rate}k', '-bufsize', f'{2 * rate}k',
           '-pix_fmt', 'yuv420p', '-r', str(fps), '-movflags', '+faststart', out.name, cwd=work)
    return loudness, seconds


# -------------------------------------------------------------------- 6. save
def save(name, video, lines, new, shown, model, out, loudness, total, writer):
    size = out.stat().st_size
    if size > LIMIT:
        raise SystemExit(f'{out.name} is {size / 1e6:.0f} MB; the bucket takes at most 50 MiB')
    slug, now = f"{name}-{SETTINGS['suffix']}", datetime.datetime.now(datetime.timezone.utc).isoformat()
    supabase('POST', f'/storage/v1/object/videos/{slug}.mp4', out.read_bytes(), {'Content-Type': 'video/mp4', 'x-upsert': 'true'})
    row = supabase('POST', '/rest/v1/videos?on_conflict=slug', {
        'slug': slug, 'title': video['title'], 'topic': video['topic'], 'theme': video['theme'], 'duration_seconds': round(total, 3),
        'width': video['width'], 'height': video['height'], 'fps': video['fps'], 'storage_path': f'{slug}.mp4', 'file_size_bytes': size,
        'status': 'ready', 'updated_at': now,
        'metadata': {**video['metadata'], 'voiceover': SETTINGS['suffix'], 'source_slug': name, 'source_duration_seconds': float(video['duration_seconds'])},
    }, {'Prefer': 'resolution=merge-duplicates,return=representation'})[0]
    supabase('DELETE', f"/rest/v1/video_segments?video_id=eq.{row['id']}")
    supabase('POST', '/rest/v1/video_segments', [{
        'video_id': row['id'], 'kind': 'voiceover', 'position': k, 'start_seconds': round(line['new_start'], 3), 'end_seconds': round(line['new_end'], 3),
        'text': new[line['n']]['caption'],
        'data': {'speaker': line['speaker'], 'say': new[line['n']]['say'], 'original': line['text'], 'english': line['english'],
                 'voice': line.get('voice', {}).get('voice'), 'voice_name': line.get('voice', {}).get('voice_name'), 'model': model,
                 'seconds': line.get('seconds'), 'source_start': line['start'], 'source_end': line['end'], 'shown': shown[line['n']]},
    } for k, line in enumerate(lines)])
    supabase('POST', '/rest/v1/voiceovers?on_conflict=source_video_id,style', {
        'video_id': row['id'], 'source_video_id': video['id'], 'style': SETTINGS['suffix'], 'llm_model': writer,
        'tts_model': model, 'voices': {l['speaker']: l['voice'].get('voice') for l in lines if l.get('voice')},
        'loudness_lufs': loudness, 'line_count': len(lines), 'updated_at': now,
    }, {'Prefer': 'resolution=merge-duplicates'})
    return row['id']


def main():
    sys.stdout.reconfigure(line_buffering=True)        # so a workflow log shows progress as it happens
    args = sys.argv[1:]
    flags = {a for a in args if a.startswith('--')}
    names = [a for a in args if not a.startswith('--')]
    if len(names) != 1 or not re.fullmatch(r'[a-z0-9][a-z0-9-]*', names[0]) or flags - {'--save', '--no-voice', '--fresh', '--verbose'}:
        raise SystemExit(__doc__)
    name, fresh = names[0], '--fresh' in flags
    work = HERE / 'work' / name
    work.mkdir(parents=True, exist_ok=True)

    found = supabase('GET', f'/rest/v1/videos?slug=eq.{name}&select=*')
    if not found:
        raise SystemExit(f'no published video called {name}')
    video = found[0]
    rows = supabase('GET', f"/rest/v1/video_segments?video_id=eq.{video['id']}&kind=eq.caption&order=start_seconds")
    if not rows:
        raise SystemExit(f'{name} has no subtitle lines stored')
    (work / 'source.mp4').write_bytes(supabase('GET', f"/storage/v1/object/authenticated/videos/{video['storage_path']}", raw=True))
    duration, fps = float(video['duration_seconds']), int(round(float(video['fps'])))
    lines = script(name, rows)
    unknown = sorted({l['speaker'] for l in lines} - set(SETTINGS['voices']))
    if unknown:
        raise SystemExit(f'settings.json has no voice for {unknown}')

    # A fixed line, such as the opening catchphrase, is never rewritten. The model still sees it, so the talk reads as one.
    kept = work / 'lines.json'
    mark = hashlib.sha256(json.dumps([PROMPT, FORMAT, SPOKEN, SETTINGS['llm_model'], [l['ask'] for l in lines]], ensure_ascii=False).encode()).hexdigest()
    new, writer = written(video, lines)
    if new:
        weak = problems(lines, new)
        if weak:
            print(f"  {len(weak)} written lines break a rule of the rewrite (lines {', '.join(map(str, sorted(weak)))})")
        writer = f'{writer}, by hand'
    elif kept.exists() and not fresh and json.loads(kept.read_text()).get('mark') == mark:
        new, writer = {int(k): v for k, v in json.loads(kept.read_text())['lines'].items()}, SETTINGS['llm_model']
    else:
        writer = SETTINGS['llm_model']
        new, weak = rewrite([l['ask'] for l in lines], {'title': video['title'], 'topic': video['topic']})
        if weak:
            print(f"  {len(weak)} lines still break a rule of the rewrite after four corrections (lines {', '.join(map(str, sorted(weak)))})")
        for l in lines:
            if l['fixed'] and l['say']:
                new[l['n']]['say'] = clean_say(l['say'])
        kept.write_text(json.dumps({'mark': mark, 'lines': new}, ensure_ascii=False, indent=1))
    print(f'{name}: {len(lines)} lines written by {writer}')
    if '--verbose' in flags:
        for line in lines:
            print(f"  {line['n']}. {line['speaker']}: {new[line['n']]['caption']}  |  {new[line['n']]['say']}")

    spoken, model = [], None
    if '--no-voice' not in flags:
        model, voiced = voice_all(lines, new, work, fresh)
        for line, (path, details) in zip(lines, voiced):
            line['seconds'], line['voice'] = details['seconds'], details
            spoken.append((line, path))
        print(f'  voices by {model}')
    pieces, total = lay_out(lines, duration, fps, bool(spoken))
    for piece in pieces:
        if 'line' in piece and spoken:
            line, was = piece['line'], (piece['b'] - piece['a']) / fps
            print(f"  line {line['n']}: {line['speaker']}, {line['seconds']:.1f} s spoken, its {was:.1f} s of video now runs {piece['n'] / fps:.1f} s"
                  + (' (slowed a lot: give this line more time in the script)' if piece['n'] / fps > was * SETTINGS['stretch']['warn'] else ''))

    out = work / f"{name}-{SETTINGS['suffix']}.mp4"
    shown = captions_file(lines, new, video['metadata'].get('caption_band', [868, 1052]), work / 'captions.ass')
    loudness, total = build(video, pieces, spoken, total, fps, work, out)
    print(f'wrote {out.relative_to(HERE.parent)}: {total:.1f} s (was {duration:.1f} s), {out.stat().st_size / 1e6:.1f} MB' + ('' if spoken else ', captions only'))
    if '--save' in flags:
        print(f'saved as video {save(name, video, lines, new, shown, model, out, loudness, total, writer)}')


if __name__ == '__main__':
    main()
