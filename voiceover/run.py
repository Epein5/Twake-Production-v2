#!/usr/bin/env python3
"""Makes the voiced, captioned copy of a published video.

    python3 voiceover/run.py rnn              build voiceover/work/rnn/rnn-vulgar.mp4
    python3 voiceover/run.py rnn --save       also store it in Supabase
    python3 voiceover/run.py rnn --no-voice   captions only, no speech (needs no Gemini key)
    python3 voiceover/run.py rnn --fresh      ignore lines and audio kept from an earlier run
    python3 voiceover/run.py rnn --verbose    print the rewritten lines (leave off in public logs)

What it does:
  0. Downloads the published MP4 and its subtitle lines from Supabase.
  1. Has the language model rewrite every line (prompt.md sets the tone). Each line comes back as
     a caption for the screen and a spelling for the voice to read.
  2. Has the speech model say each line in its character's voice (settings.json), and fits it into
     the line's time: speed it up a little, or ask for a shorter line, and never let two overlap.
  3. Writes the captions into the video's blank band, and mixes the voices over the music with the
     music turned down while someone speaks.
  4. With --save, uploads the result and records it.

Needs ffmpeg with the Inter font installed, and these in the environment:
SUPABASE_URL, SUPABASE_SECRET_KEY, OPENROUTER_API_KEY, GEMINI_API_KEY.
(In a Claude cloud session the last two are added to requests by the network proxy instead.)
"""
import array
import base64
import datetime
import json
import math
import os
import pathlib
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
FORMAT = '''

You will be given a JSON object with "lines". Reply with one JSON object and nothing else:
{"lines": [{"n": 1, "caption": "...", "say": "..."}]}
- "caption": the rewritten line in Roman Nepali, as it is shown on screen. At most "max_words" words.
- "say": the same words written in Devanagari for a voice to read aloud. Leave technical and English words in Latin letters.
- Return every line, each with the "n" it came with.
- A line with "keep": true must come back with its caption exactly as given. Still write its "say".'''
RATE = 24000                                   # the speech model's sample rate
GAP = (0.08, 0.14)                             # quiet left before and after each spoken line, seconds
BAND_MARGINS = (60, 120)                       # captions keep clear of the left edge and of the apps' buttons on the right


def http(method, url, headers, body=None, timeout=240):
    data = body if body is None or isinstance(body, bytes) else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, res.read()
    except urllib.error.HTTPError as err:
        return err.code, err.read()


def secret(*names):
    """A key from the environment. Without one, a placeholder: a Claude cloud session swaps in the real key."""
    return next((os.environ[n] for n in names if os.environ.get(n)), 'added-by-the-network-proxy')


def supabase(method, path, body=None, headers=None, raw=False):
    base, key = os.environ.get('SUPABASE_URL', '').rstrip('/'), os.environ.get('SUPABASE_SECRET_KEY')
    if not base or not key:
        raise SystemExit('SUPABASE_URL and SUPABASE_SECRET_KEY must be set')
    head = {'apikey': key, 'Authorization': f'Bearer {key}', **(headers or {})}
    if body is not None and not isinstance(body, bytes):
        head.setdefault('Content-Type', 'application/json')
    status, data = http(method, base + path, head, body)
    if status >= 300:
        raise SystemExit(f'Supabase {method} {path.split("?")[0]} failed: {status} {data[:200].decode("utf-8", "replace")}')
    return data if raw else (json.loads(data) if data else None)


# ---------------------------------------------------------------- 1. rewrite
def rewrite(lines):
    """lines: [{n, speaker, text, english, max_words, keep?}] -> {n: {caption, say}}"""
    body = {'model': SETTINGS['llm_model'], 'temperature': 0.9, 'response_format': {'type': 'json_object'},
            'messages': [{'role': 'system', 'content': PROMPT + FORMAT},
                         {'role': 'user', 'content': json.dumps({'lines': lines}, ensure_ascii=False)}]}
    head = {'Authorization': f"Bearer {secret('OPENROUTER_API_KEY', 'OPENROUTER_KEY')}", 'Content-Type': 'application/json'}
    problem = ''
    for _ in range(3):
        status, data = http('POST', 'https://openrouter.ai/api/v1/chat/completions', head, body)
        if status >= 300:
            problem = f'{status} {data[:200].decode("utf-8", "replace")}'
            continue
        try:
            text = json.loads(data)['choices'][0]['message']['content']
            found = json.loads(text[text.index('{'):text.rindex('}') + 1])['lines']
            out = {int(x['n']): {'caption': str(x['caption']).strip(), 'say': str(x['say']).strip()} for x in found}
        except (KeyError, ValueError, TypeError) as err:
            problem = f'unreadable reply ({err.__class__.__name__})'
            continue
        if all(out.get(l['n'], {}).get('caption') and out[l['n']]['say'] for l in lines):
            for l in lines:
                if l.get('keep'):
                    out[l['n']]['caption'] = l['text']
            return {l['n']: out[l['n']] for l in lines}
        problem = 'reply left lines out'
    raise SystemExit(f'the language model did not return usable lines: {problem}')


# ----------------------------------------------------------------- 2. voices
SPEECH_MODELS = SETTINGS['tts_models']
used_up = set()                                # speech models that have refused for the day, in this run
GOOGLE = 'https://generativelanguage.googleapis.com/v1beta'


def refusal(data):
    """What an error reply says: (seconds it asks us to wait or None, its message, whether it is a daily limit)."""
    wait, message, limits = None, data[:160].decode('utf-8', 'replace'), ''
    try:
        error = json.loads(data)['error']
        message = str(error.get('message', message))[:200]
        for detail in error.get('details', []):
            if detail.get('@type', '').endswith('RetryInfo'):
                wait = float(str(detail.get('retryDelay', '0')).rstrip('s') or 0)
            if detail.get('@type', '').endswith('QuotaFailure'):
                limits = ' '.join(v.get('quotaId', '') for v in detail.get('violations', []))
    except (KeyError, ValueError, TypeError, AttributeError):
        pass
    return wait, message, bool(re.search(r'per ?day|daily', message + ' ' + limits, re.I))


def speech_request(model, text, style, voice):
    """The request for one line, and how to find the audio in the reply. Google's newer speech models
    take a style note beside the words; the older preview models take it as a lead-in to the words."""
    if 'preview' not in model:
        body = {'model': model,
                'input': [{'type': 'user_input', 'content': [
                    {'type': 'text', 'text': text, 'annotations': [{'type': 'speech_metadata', 'style': style}]}]}],
                'response_format': {'type': 'audio'},
                'generation_config': {'speech_config': [{'voice': voice}]}}
        find = lambda reply: [c['data'] for step in reply.get('steps', []) if step.get('type') == 'model_output'
                              for c in step.get('content', []) if c.get('type') == 'audio']
        return f'{GOOGLE}/interactions', body, find
    body = {'contents': [{'parts': [{'text': f'{style} Say only the line after the colon: {text}'}]}],
            'generationConfig': {'responseModalities': ['AUDIO'],
                                 'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}}}
    find = lambda reply: [part['inlineData']['data'] for cand in reply.get('candidates', [])
                          for part in cand.get('content', {}).get('parts', []) if 'inlineData' in part]
    return f'{GOOGLE}/models/{model}:generateContent', body, find


def speak(text, speaker):
    """One line of speech as raw 16-bit mono samples at RATE, and the model that said it.
    The free tier allows each speech model only a few requests a minute and a day, so a refusal is
    waited out, and when a model is done for the day the next one takes over."""
    voice = SETTINGS['voices'][speaker]
    style = f"{SETTINGS.get('direction', '')} {voice['style']}".strip()     # the direction every voice shares, then this character's own
    head = {'x-goog-api-key': secret('GEMINI_API_KEY'), 'Content-Type': 'application/json'}
    for model in SPEECH_MODELS:
        if model in used_up:
            continue
        url, body, find = speech_request(model, text, style, voice['voice'])
        for attempt in range(3):
            status, data = http('POST', url, head, body)
            if status < 300:
                found = find(json.loads(data))
                if not found:
                    raise SystemExit('the speech model returned no audio for a line (it may have refused the words)')
                sound = base64.b64decode(found[-1])
                shape = [] if sound[:4] == b'RIFF' else ['-f', 's16le', '-ar', str(RATE), '-ac', '1']      # a WAV file, or bare samples
                done = subprocess.run(['ffmpeg', '-loglevel', 'error', *shape, '-i', 'pipe:0', '-f', 's16le', '-ac', '1', '-ar', str(RATE), 'pipe:1'],
                                      input=sound, capture_output=True, check=True)
                return done.stdout, model
            wait, message, daily = refusal(data)
            if status == 429 and not daily and attempt < 2:
                time.sleep(min(wait or 60, 90) + 1)        # a per-minute limit: wait it out
                continue
            print(f'  {model} refused ({status}: {message}); using the next speech model')
            used_up.add(model)
            break
    raise SystemExit('every speech model refused; if they are over their daily limits, run this again tomorrow')


def tidy(pcm):
    """Cuts the silence off both ends and brings the line to an even level."""
    s = array.array('h')
    s.frombytes(pcm[:len(pcm) // 2 * 2])
    win, floor = RATE // 100, 32768 * 10 ** (-42 / 20)
    loud = [i for i in range(0, len(s) - win, win) if max(abs(v) for v in s[i:i + win]) > floor]
    if not loud:
        return s
    pad = 3 * win
    s = s[max(0, loud[0] - pad):min(len(s), loud[-1] + win + pad)]
    rms = math.sqrt(sum(v * v for v in s) / len(s)) or 1
    gain = min(32768 * 10 ** (-20 / 20) / rms, 29000 / max(abs(v) for v in s))
    return array.array('h', (int(v * gain) for v in s))


def faster(samples, speed):
    done = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', 'pipe:0',
                           '-filter:a', f'atempo={speed:.4f}', '-f', 's16le', 'pipe:1'], input=samples.tobytes(), capture_output=True, check=True)
    out = array.array('h')
    out.frombytes(done.stdout[:len(done.stdout) // 2 * 2])
    return out


def voice_line(line, new, work, fresh):
    """Speaks one line so that it fits its time. Returns (wav path, details)."""
    room = line['end'] - line['start'] - sum(GAP)
    path, note = work / f"line{line['n']:02d}.wav", work / f"line{line['n']:02d}.json"
    if path.exists() and note.exists() and not fresh:
        kept = json.loads(note.read_text())
        if kept.get('say') == new['say']:
            return path, kept
    rounds, speed = 0, 1.0
    while True:
        pcm, model = speak(new['say'], line['speaker'])
        samples = tidy(pcm)
        seconds = len(samples) / RATE
        if seconds <= room:
            break
        if seconds / room <= SETTINGS['max_speed'] or rounds == 2 or line.get('keep'):
            speed = min(seconds / room, 1.5)       # past two shorter tries, speed up as far as it takes to fit
            samples = faster(samples, speed)
            break
        rounds += 1                                # too long even sped up: ask for a shorter line
        words = max(3, int(len(new['caption'].split()) * room / seconds * 0.92))
        new.update(rewrite([{**line['ask'], 'text': new['caption'], 'max_words': words,
                             'note': f'This line took {seconds:.1f} s to say and has {room:.1f} s. Say the same thing in fewer words.'}])[line['n']])
    samples = samples[:int(room * RATE)]           # never run into the next line
    with wave.open(str(path), 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(samples.tobytes())
    details = {'say': new['say'], 'caption': new['caption'], 'seconds': round(len(samples) / RATE, 2), 'speed': round(speed, 3), 'shortened': rounds, 'model': model}
    note.write_text(json.dumps(details, ensure_ascii=False))
    return path, details


# ------------------------------------------------------------ 3. put together
def ass_time(t):
    return f'{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}'


def captions_file(lines, new, band, path):
    """Captions for the blank band: centred on it, each shown for its own line's time."""
    left, right = BAND_MARGINS
    middle = (band[0] + band[1]) / 2
    rows = []
    for line in lines:
        text = re.sub(r'[{}\\\n]', ' ', new[line['n']]['caption']).strip()
        size = 60 if len(text) <= 30 else 52 if len(text) <= 68 else 44
        rows.append(f"Dialogue: 0,{ass_time(line['start'])},{ass_time(line['end'] - 0.05)},Line,,0,0,0,,"
                    f"{{\\an5\\pos({(left + 1080 - right) / 2:.0f},{middle:.0f})\\fs{size}\\fad(110,90)}}{text}")
    path.write_text(f'''[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Line,Inter,52,&H00FFF1F6,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,{left},{right},0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
''' + '\n'.join(rows) + '\n', encoding='utf-8')


def ffmpeg(*args, cwd=None):
    done = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *args], cwd=cwd, capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(f'ffmpeg failed: {done.stderr.strip()[-600:]}')
    return done.stderr


def mix_audio(source, spoken, work):
    """Voices over the video's music, the music lowered while someone speaks. Returns (wav, loudness)."""
    target = SETTINGS['loudness_lufs']
    if not spoken:
        return None, None
    inputs, parts = ['-i', str(source)], []
    for k, (line, path) in enumerate(spoken, start=1):
        inputs += ['-i', str(path)]
        parts.append(f'[{k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={round((line["start"] + GAP[0]) * 1000)}:all=1[v{k}]')
    names = ''.join(f'[v{k}]' for k in range(1, len(spoken) + 1))
    parts.append(f'{names}amix=inputs={len(spoken)}:normalize=0,asplit=2[key][voice]')
    parts.append('[0:a]aresample=48000,aformat=channel_layouts=stereo[music]')
    parts.append('[music][key]sidechaincompress=threshold=0.015:ratio=6:attack=20:release=450[low]')
    parts.append('[low][voice]amix=inputs=2:normalize=0:duration=first[out]')
    rough = work / 'mix.wav'
    ffmpeg(*inputs, '-filter_complex', ';'.join(parts), '-map', '[out]', '-ar', '48000', str(rough))
    heard = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(rough), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    loudness = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', heard)[-1])
    final = work / 'audio.wav'
    ffmpeg('-i', str(rough), '-af', f'volume={target - loudness:.2f}dB,alimiter=limit=0.89:level=false', '-ar', '48000', str(final))
    return final, target


def build(name, video, lines, new, spoken, work, out):
    captions_file(lines, new, video['metadata'].get('caption_band', [868, 1052]), work / 'captions.ass')
    audio, loudness = mix_audio(work / 'source.mp4', spoken, work)
    sound = ['-i', 'audio.wav', '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k'] if audio else ['-map', '0:v', '-map', '0:a?', '-c:a', 'copy']
    ffmpeg('-i', 'source.mp4', *sound, '-vf', 'subtitles=captions.ass', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
           '-maxrate', '6M', '-bufsize', '12M', '-pix_fmt', 'yuv420p', '-r', str(video['fps']), '-movflags', '+faststart', out.name, cwd=work)
    return loudness


# -------------------------------------------------------------------- 4. save
def save(name, video, lines, new, details, out, loudness):
    size = out.stat().st_size
    if size > 50 * 1024 * 1024:
        raise SystemExit(f'{out.name} is {size / 1e6:.0f} MB; the bucket takes at most 50 MiB')
    slug, now = f"{name}-{SETTINGS['suffix']}", datetime.datetime.now(datetime.timezone.utc).isoformat()
    supabase('POST', f'/storage/v1/object/videos/{slug}.mp4', out.read_bytes(), {'Content-Type': 'video/mp4', 'x-upsert': 'true'})
    row = supabase('POST', '/rest/v1/videos?on_conflict=slug', {
        'slug': slug, 'title': video['title'], 'topic': video['topic'], 'theme': video['theme'], 'duration_seconds': video['duration_seconds'],
        'width': video['width'], 'height': video['height'], 'fps': video['fps'], 'storage_path': f'{slug}.mp4', 'file_size_bytes': size,
        'status': 'ready', 'updated_at': now, 'metadata': {**video['metadata'], 'voiceover': SETTINGS['suffix'], 'source_slug': name},
    }, {'Prefer': 'resolution=merge-duplicates,return=representation'})[0]
    supabase('DELETE', f"/rest/v1/video_segments?video_id=eq.{row['id']}")
    supabase('POST', '/rest/v1/video_segments', [{
        'video_id': row['id'], 'kind': 'voiceover', 'position': k, 'start_seconds': line['start'], 'end_seconds': line['end'],
        'text': new[line['n']]['caption'],
        'data': {'speaker': line['speaker'], 'say': new[line['n']]['say'], 'original': line['text'], 'english': line['english'],
                 'voice': SETTINGS['voices'][line['speaker']]['voice'], **{key: details.get(line['n'], {}).get(key) for key in ('seconds', 'speed', 'shortened', 'model')}},
    } for k, line in enumerate(lines)])
    supabase('POST', '/rest/v1/voiceovers?on_conflict=source_video_id,style', {
        'video_id': row['id'], 'source_video_id': video['id'], 'style': SETTINGS['suffix'], 'llm_model': SETTINGS['llm_model'],
        'tts_model': ', '.join(sorted({d['model'] for d in details.values() if d.get('model')})) or None, 'voices': {k: v['voice'] for k, v in SETTINGS['voices'].items()},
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
    lines = []
    for n, row in enumerate(rows, start=1):
        start, end = float(row['start_seconds']), float(row['end_seconds'])
        ask = {'n': n, 'speaker': row['data']['speaker'], 'text': row['text'], 'english': row['data'].get('english', ''),
               'max_words': max(3, int((end - start - sum(GAP)) * SETTINGS['words_per_second']))}
        if row['data'].get('fixed'):
            ask['keep'] = True                     # a fixed line, such as the opening catchphrase, is never rewritten
        lines.append({'n': n, 'start': start, 'end': end, 'speaker': ask['speaker'], 'text': row['text'], 'english': ask['english'],
                      'keep': ask.get('keep', False), 'ask': ask, 'say': row['data'].get('say')})
    unknown = sorted({l['speaker'] for l in lines} - set(SETTINGS['voices']))
    if unknown:
        raise SystemExit(f'settings.json has no voice for {unknown}')

    kept = work / 'lines.json'
    if kept.exists() and not fresh and json.loads(kept.read_text()).get('source') == [l['text'] for l in lines]:
        new = {int(k): v for k, v in json.loads(kept.read_text())['lines'].items()}
    else:
        ready = {l['n']: {'caption': l['text'], 'say': l['say']} for l in lines if l['keep'] and l['say']}
        new = {**ready, **rewrite([l['ask'] for l in lines if l['n'] not in ready])}
    print(f'{name}: {len(lines)} lines rewritten by {SETTINGS["llm_model"]}')

    spoken, details = [], {}
    if '--no-voice' not in flags:
        for line in lines:
            path, details[line['n']] = voice_line(line, new[line['n']], work, fresh)
            spoken.append((line, path))
            d = details[line['n']]
            print(f"  line {line['n']}: {line['speaker']}, {line['end'] - line['start']:.1f} s slot, {d['seconds']:.1f} s spoken"
                  + (f", sped up {d['speed']:.2f}x" if d['speed'] > 1 else '') + (f", shortened {d['shortened']}x" if d['shortened'] else ''))
    kept.write_text(json.dumps({'source': [l['text'] for l in lines], 'lines': new}, ensure_ascii=False, indent=1))
    if '--verbose' in flags:
        for line in lines:
            print(f"  {line['n']}. {line['speaker']}: {new[line['n']]['caption']}  |  {new[line['n']]['say']}")

    out = work / f"{name}-{SETTINGS['suffix']}.mp4"
    loudness = build(name, video, lines, new, spoken, work, out)
    print(f'wrote {out.relative_to(HERE.parent)}: {out.stat().st_size / 1e6:.1f} MB' + ('' if spoken else ', captions only'))
    if '--save' in flags:
        print(f'saved as video {save(name, video, lines, new, details, out, loudness)}')


if __name__ == '__main__':
    main()
