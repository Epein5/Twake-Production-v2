-- Lines for a voiced copy written by hand (by Claude in a session, or by a person) instead of by the
-- language model in voiceover/run.py. The repository is public, so the crude lines live here, not in git.
-- run.py uses them when every line of the video's current script has one; otherwise it asks the model.

create table public.written_lines (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos (id) on delete cascade,
  style text not null default 'vulgar' check (style <> ''),
  n integer not null check (n > 0),
  speaker text not null,
  original text not null,
  caption text not null check (caption <> ''),
  say text not null check (say <> ''),
  author text not null check (author <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (video_id, style, n)
);

comment on table public.written_lines is 'Hand-written lines for a voiced copy, one row per subtitle line of the source video.';
comment on column public.written_lines.video_id is 'The original video whose lines these rewrite.';
comment on column public.written_lines.n is 'Which subtitle line, counting from 1 in the order they are spoken.';
comment on column public.written_lines.original is 'The line as the video says it; a row whose original no longer matches the script is not used.';
comment on column public.written_lines.caption is 'The rewritten line in Roman letters, as shown on screen.';
comment on column public.written_lines.say is 'The same line in Devanagari, for the voice to read.';
comment on column public.written_lines.author is 'Who wrote it, for example claude.';

alter table public.written_lines enable row level security;
grant select, insert, update, delete on table public.written_lines to service_role;
