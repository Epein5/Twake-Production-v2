#!/usr/bin/env python3
"""Stores lines for a voiced copy written by hand, so run.py voices them instead of asking the language model.

    python3 voiceover/write_lines.py vector-embeddings lines.json            check the lines, then store them
    python3 voiceover/write_lines.py vector-embeddings lines.json --check    only check them
    python3 voiceover/write_lines.py vector-embeddings --plan                print what each line is asked for, before writing
    python3 voiceover/write_lines.py vector-embeddings --clear               remove them: the model writes the lines again

lines.json is a list of {"n": 2, "caption": "...", "say": "..."}: one entry for every subtitle line of the video but the
fixed ones, numbered from 1 in the order they are spoken. --plan prints, for each of those lines, the original, who it is
said to ("to"), its word limits, the three names dealt to it ("pick") and its marks (comeback, signature, joke, curse). "caption" is the line in Roman letters as shown on screen, "say"
the same words in Devanagari for the voice, optionally starting with a mood cue such as [laughing]. The lines are checked
with the same rules as the model's (prompt.md, settings.json), and each rule a line breaks is printed. They are stored in
public.written_lines, tied to the line each one rewrites; when the script changes, run.py stops using them.

Keep lines.json out of the repository, which is public. Run this in a session, never in a workflow: it prints the lines'
problems, which quote them."""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import run

AUTHOR = 'claude'


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    flags = {a for a in sys.argv[1:] if a.startswith('--')}
    if not args or flags - {'--check', '--clear', '--plan'} or len(args) != (1 if flags & {'--clear', '--plan'} else 2):
        raise SystemExit(__doc__)
    name = args[0]
    found = run.supabase('GET', f'/rest/v1/videos?slug=eq.{name}&select=id')
    if not found:
        raise SystemExit(f'no published video called {name}')
    video = found[0]
    where = f"/rest/v1/written_lines?video_id=eq.{video['id']}&style=eq.{run.SETTINGS['suffix']}"
    if '--clear' in flags:
        run.supabase('DELETE', where)
        print(f'{name}: written lines removed; the language model writes them again')
        return
    rows = run.supabase('GET', f"/rest/v1/video_segments?video_id=eq.{video['id']}&kind=eq.caption&order=start_seconds")
    lines = run.script(name, rows)
    if '--plan' in flags:
        print(json.dumps([l['ask'] for l in lines if not l['fixed']], ensure_ascii=False, indent=1))
        return
    given = {int(x['n']): x for x in json.loads(pathlib.Path(args[1]).read_text())}
    missing = [l['n'] for l in lines if not l['fixed'] and l['n'] not in given]
    if missing:
        raise SystemExit(f"no line written for {', '.join(map(str, missing))}")
    new = {l['n']: {'caption': l['text'], 'say': l['say'] or l['text']} if l['fixed'] else
           {'caption': ' '.join(given[l['n']]['caption'].split()), 'say': run.clean_say(given[l['n']]['say'])} for l in lines}
    bad = run.problems(lines, new)
    for l in lines:
        marks = ', '.join(k if v is True else f'{k} {v}' for k, v in l['ask'].items() if k in ('comeback', 'signature', 'joke', 'curse'))
        words = len(new[l['n']]['caption'].split())
        print(f"{l['n']:2} {l['speaker']:6} {words:2} words [{l['ask']['min_words']}-{l['ask']['max_words']}] {run.gaali_in(new[l['n']]['caption'])} gaali"
              + (f'  ({marks})' if marks else '') + (f"  !! {bad[l['n']]}" if l['n'] in bad else ''))
    if '--check' in flags:
        return
    run.supabase('POST', '/rest/v1/written_lines?on_conflict=video_id,style,n', [{
        'video_id': video['id'], 'style': run.SETTINGS['suffix'], 'n': l['n'], 'speaker': l['speaker'], 'original': l['text'],
        'caption': new[l['n']]['caption'], 'say': new[l['n']]['say'], 'author': AUTHOR,
    } for l in lines if not l['fixed']], {'Prefer': 'resolution=merge-duplicates'})
    print(f"{name}: {sum(not l['fixed'] for l in lines)} written lines stored" + (f', {len(bad)} of them breaking a rule' if bad else ''))


if __name__ == '__main__':
    main()
