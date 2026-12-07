#!/usr/bin/env python3
"""Shows which ElevenLabs or Gemini voices the key can use, and makes a short test clip of each.

    python3 voiceover/voices.py                 the account's own voices, then Nepali voices from the Voice Library
    python3 voiceover/voices.py <voice id> ...  test these voices only
    python3 voiceover/voices.py opening [voice ...]  ways of writing the opening catchphrase, spoken in Muji's Gemini voice
    python3 voiceover/voices.py gemini [voice ...]   Gemini's Nepali voices, then a test of the characters' Gemini voices
                                                 (or of the voices named) and of a few Nepali men's voices

For choosing each character's voice in settings.json. It prints one row per voice (id, name, what
ElevenLabs says about it, and whether the test line could be spoken) and stores each test clip in
the private videos bucket as lab/<voice id>.mp4, sound only. Voices the owner made or cloned are
counted and not listed, because the workflow's log is public.

Needs ffmpeg, SUPABASE_URL and SUPABASE_SECRET_KEY, and ELEVEN_LABS_API_KEY or GOOGLE_API_KEY, in the environment.
Gemini clips are stored as lab/gemini-<voice>.mp4.
"""
import json
import re
import subprocess
import sys
import time
import urllib.parse

import run

API = 'https://api.elevenlabs.io'
LINE = 'ओइ सेरे, यो भेक्टर इम्बेडिङ भनेको के हो यार? राम्ररी बुझाइदे न, म त केही बुझिनँ।'
TESTS = 10                                         # the most voices tested in one go: each test spends the account's characters
# ElevenLabs' stock voices, tried when the key may speak but may not list voices. Accounts opened since March 2026 may not have them.
STOCK = {'pNInz6obpgDQGcFmaJgB': 'Adam', 'TX3LPaxmHKxFdv7VOQHJ': 'Liam', 'IKne3meq5aSn9XLyUdCD': 'Charlie', 'nPczCjzI2devNBz1zQrb': 'Brian',
         'JBFqnCBsd6RMkjVDRZzb': 'George', 'bIHbv24MWmeRgasZH58o': 'Will', 'cjVigY5qzO86Huf0OWal': 'Eric', 'N2lVS1w4EtoT3dr4eOWO': 'Callum'}


def eleven(method, path, body=None):
    head = {'xi-api-key': run.secret('ELEVEN_LABS_API_KEY', 'ELEVENLABS_API_KEY'), 'Content-Type': 'application/json'}
    return run.http(method, API + path, head, body, timeout=120)


def refusal(data):
    """ElevenLabs' own words for why it said no, such as missing_permissions, with anything that looks like a key taken out."""
    try:
        detail = json.loads(data).get('detail', {})
        detail = detail if isinstance(detail, dict) else {'message': detail}
        said = ' / '.join(str(detail[k]) for k in ('type', 'code', 'status', 'message') if detail.get(k))
    except (ValueError, AttributeError):
        said = data.decode('utf-8', 'replace')
    return re.sub(r'\b(sk_)?[A-Za-z0-9]{24,}\b', '[hidden]', said)[:200]


def about(voice):
    labels = voice.get('labels') or {}
    said = [voice.get(k) or labels.get(k) for k in ('gender', 'age', 'accent', 'language', 'use_case', 'descriptive')]
    nepali = any(v.get('language') == 'ne' for v in voice.get('verified_languages') or [])
    return ', '.join(str(s) for s in said if s) + (', Nepali verified' if nepali else '')


def test(voice_id):
    """Speaks the test line with the first model that will, and stores the clip. Returns what happened."""
    problem = 'settings.json lists no ElevenLabs model'
    for model in [e['model'] for e in run.SETTINGS['tts'] if e['provider'] == 'elevenlabs']:
        status, data = eleven('POST', f'/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128',
                              {'text': LINE, 'model_id': model, 'language_code': 'ne'})
        if status != 200:
            problem = f'{model}: {status} {refusal(data)}'
            continue
        clip = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-vn', '-c:a', 'aac', '-b:a', '128k',
                               '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1'], input=data, capture_output=True)
        if clip.returncode or not clip.stdout:
            return f'{model}: spoken, but the clip could not be packed'
        run.supabase('POST', f'/storage/v1/object/videos/lab/{voice_id}.mp4', clip.stdout,
                     {'Content-Type': 'video/mp4', 'x-upsert': 'true'}, raw=True)
        return f'{model}: ok, clip stored'
    return problem


GEMINI = 'https://generativelanguage.googleapis.com/v1beta'
GEMINI_LINE = 'ओइ सेरे, यो भेक्टर इम्बेडिङ भनेको के हो साला? राम्ररी बुझाइदे न मुजी, म त केही बुझिनँ।'
GEMINI_STYLE = 'annoyed, mocking'


def gemini(method, path, body=None):
    head = {'x-goog-api-key': run.secret('GOOGLE_API_KEY', 'GEMINI_API_KEY'), 'Content-Type': 'application/json'}
    return run.http(method, GEMINI + path, head, body, timeout=180)


def gemini_test(voice):
    """Speaks the test line in one Gemini voice with the first Gemini model that will, and stores the clip."""
    problem = 'settings.json lists no Gemini model'
    for model in [e['model'] for e in run.SETTINGS['tts'] if e['provider'] == 'gemini']:
        body = {'model': model, 'input': [{'type': 'user_input', 'content': [{'type': 'text', 'text': GEMINI_LINE,
                'annotations': [{'type': 'speech_metadata', 'style': GEMINI_STYLE}]}]}],
                'response_format': {'type': 'audio'}, 'generation_config': {'speech_config': [{'voice': voice}]}}
        for attempt in range(4):
            status, data = gemini('POST', '/interactions', body)
            if status not in (429, 500, 503):
                break
            time.sleep(min(max(5 * 2 ** attempt, run.wait_asked(data) + 1), 65))
        if status != 200:
            problem = f'{model}: {status} {run.said(data)}'
            continue
        wav = run.gemini_audio(data)
        seconds = len(run.tidy(run.to_samples(wav))) / run.RATE if wav else 0
        if not seconds:
            return f'{model}: the audio came back empty'
        clip = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-vn', '-c:a', 'aac', '-b:a', '128k',
                               '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1'], input=wav, capture_output=True)
        run.supabase('POST', f'/storage/v1/object/videos/lab/gemini-{voice}.mp4', clip.stdout,
                     {'Content-Type': 'video/mp4', 'x-upsert': 'true'}, raw=True)
        return f'{model}: ok, {seconds:.1f} s spoken ({len(GEMINI_LINE.split()) / seconds:.2f} words a second), clip stored'
    return problem


def gemini_main(wanted):
    """Lists Gemini's Nepali voices, then tests the characters' voices and any asked for."""
    rows = []
    for query in ('language_code=ne-NP&page_size=200', 'language_code=ne&page_size=200'):
        status, data = gemini('GET', f'/voices?{query}')
        if status != 200:
            print(f'the key may not list Gemini voices ({query}): {status} {run.said(data)}')
            continue
        found = json.loads(data).get('voices', [])
        mine = [v for v in found if v.get('type') in ('prompted', 'replicated')]
        print(f'{query}: {len(found)} voices' + (f', {len(mine)} of them made by the owner and not listed' if mine else ''))
        for v in found:
            if v not in mine and v.get('id') not in [r[0] for r in rows]:
                said = ', '.join(str(v.get(k)) for k in ('language_code', 'accent', 'gender', 'pitch', 'persona') if v.get(k))
                rows.append((v.get('id'), v.get('display_name', ''), said + ' | ' + str(v.get('description', ''))[:90]))
    for voice_id, name, what in rows:
        print(f'library | {voice_id} | {name} | {what}')
    chosen = [v['gemini']['id'] for v in run.SETTINGS['voices'].values() if v.get('gemini')]
    men = [r[0] for r in rows if 'male' in r[2].lower().replace('female', '')]
    for voice in list(dict.fromkeys(wanted or chosen + men[:6]))[:TESTS]:
        print(f'test | {voice} | {gemini_test(voice)}')


# Ways of writing the opening catchphrase for Gemini: run together, it can come out as "Moina Hossein".
OPENING = [('होइन हो सेरे, एए शेर बहादुर..', 'giggling, teasing'),
           ('होइन हो, सेरे? एए, शेर बहादुर..', 'giggling, teasing'),
           ('होइन हो, सेरे? <laugh> एए, शेर बहादुर!', 'playful, teasing'),
           ('<giggle> होइन हो सेरे? ए ए, शेर बहादुर..', 'teasing, slow'),
           ('होइ न हो, से रे? एए, शेर बहादुर..', 'giggling, speaking slowly'),
           ('होइन हो सेरे? एए शेर बहादुर?', '')]


def opening(voices):
    """Speaks each way of writing the catchphrase in Muji's Gemini voice (or the voices named), and stores the clips."""
    model = next(e['model'] for e in run.SETTINGS['tts'] if e['provider'] == 'gemini')
    for voice in voices or [run.SETTINGS['voices']['Muji']['gemini']['id']]:
        for k, (text, style) in enumerate(OPENING, start=1):
            part = {'type': 'text', 'text': text, **({'annotations': [{'type': 'speech_metadata', 'style': style}]} if style else {})}
            body = {'model': model, 'input': [{'type': 'user_input', 'content': [part]}], 'response_format': {'type': 'audio'},
                    'generation_config': {'speech_config': [{'voice': voice}]}}
            for attempt in range(4):
                status, data = gemini('POST', '/interactions', body)
                if status not in (429, 500, 503):
                    break
                time.sleep(min(max(5 * 2 ** attempt, run.wait_asked(data) + 1), 65))
            wav = run.gemini_audio(data) if status == 200 else b''
            if not wav:
                print(f'opening {k} | {voice} | {status} {run.said(data)}')
                continue
            clip = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-vn', '-c:a', 'aac', '-b:a', '128k',
                                   '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1'], input=wav, capture_output=True)
            run.supabase('POST', f'/storage/v1/object/videos/lab/opening-{voice}-{k}.mp4', clip.stdout,
                         {'Content-Type': 'video/mp4', 'x-upsert': 'true'}, raw=True)
            print(f'opening {k} | {voice} | stored')


def main():
    if sys.argv[1:2] == ['opening']:
        return opening(sys.argv[2:])
    if sys.argv[1:2] == ['gemini']:
        return gemini_main(sys.argv[2:])
    status, data = eleven('GET', '/v1/user/subscription')
    if status == 200:
        plan = json.loads(data)
        print(f"characters left this month: {plan.get('character_limit', 0) - plan.get('character_count', 0)}")
    else:
        print(f'the key may not read the account: {status} {refusal(data)}')

    wanted = sys.argv[1:]
    rows = [(v, '', 'asked for') for v in wanted]
    if not wanted:
        status, data = eleven('GET', '/v2/voices?page_size=100')
        if status != 200:
            print(f'the key may not list the account\'s voices: {status} {refusal(data)}')
        mine = json.loads(data).get('voices', []) if status == 200 else []
        private = [v for v in mine if v.get('category') in ('cloned', 'generated')]
        rows = [(v['voice_id'], v.get('name', ''), f"account, {v.get('category')}, {about(v)}") for v in mine if v not in private]
        print(f'{len(mine)} voices in the account' + (f', {len(private)} of them made by the owner and not listed' if private else ''))
        for query in ({'language': 'ne', 'gender': 'male'}, {'language': 'ne'}):
            status, data = eleven('GET', '/v1/shared-voices?' + urllib.parse.urlencode({**query, 'page_size': 30}))
            if status != 200:
                print(f'the key may not search the Voice Library: {status} {refusal(data)}')
                break
            for v in json.loads(data).get('voices', []):
                if v['voice_id'] not in [r[0] for r in rows]:
                    rows.append((v['voice_id'], v.get('name', ''), f"library, free plan {'yes' if v.get('free_users_allowed') else 'no'}, {about(v)}"))
        if not rows:
            rows = [(v, name, 'stock voice, male') for v, name in STOCK.items()]

    rows.sort(key=lambda r: 'male' not in r[2].lower().replace('female', ''))      # men first: all four characters are men
    for k, (voice_id, name, what) in enumerate(rows):
        print(f"{voice_id} | {name} | {what} | {test(voice_id) if k < TESTS else 'not tested'}")
    if not rows:
        print('no voice found that this key can list')


if __name__ == '__main__':
    main()
