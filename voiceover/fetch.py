#!/usr/bin/env python3
"""Downloads a stored video from Supabase, or says how full the videos bucket is.

    python3 voiceover/fetch.py vector-embeddings-vulgar     writes voiceover/work/vector-embeddings/vector-embeddings-vulgar.mp4
    python3 voiceover/fetch.py --usage                      the bucket's files, their sizes and the total

Run it in a session, never in a workflow: the repository and its logs are public, and this writes the video to disk."""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import run

WORK = pathlib.Path(__file__).resolve().parent / 'work'


def usage():
    files = run.supabase('POST', '/storage/v1/object/list/videos', {'prefix': '', 'limit': 1000, 'sortBy': {'column': 'name', 'order': 'asc'}})
    total = 0
    for f in files:
        size = (f.get('metadata') or {}).get('size', 0)
        total += size
        print(f"{size / 2**20:7.1f} MB  {f['name']}")
    print(f'{total / 2**20:7.1f} MB  in {len(files)} files')


def fetch(slug):
    found = run.supabase('GET', f'/rest/v1/videos?slug=eq.{slug}&select=storage_path')
    if not found:
        raise SystemExit(f'no stored video called {slug}')
    out = WORK / slug.removesuffix('-vulgar') / f'{slug}.mp4'
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(run.supabase('GET', f"/storage/v1/object/authenticated/videos/{found[0]['storage_path']}", raw=True))
    print(f'{out.relative_to(WORK.parent.parent)}: {out.stat().st_size / 2**20:.1f} MB')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['--usage']:
        usage()
    elif len(args) == 1 and not args[0].startswith('-'):
        fetch(args[0])
    else:
        raise SystemExit(__doc__)
