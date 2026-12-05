-- The voiced, captioned copy of a video, made by voiceover/run.py.
-- The copy is a video in its own right (its own row in public.videos, its own file); this table
-- says which video it was made from and how. Its spoken lines are video_segments of kind 'voiceover'.

create table public.voiceovers (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos (id) on delete cascade,
  source_video_id uuid not null references public.videos (id) on delete cascade,
  style text not null check (style <> ''),
  llm_model text not null,
  tts_model text,
  voices jsonb not null default '{}'::jsonb,
  loudness_lufs numeric(5, 2),
  line_count integer not null check (line_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (video_id <> source_video_id),
  unique (source_video_id, style)
);

create index voiceovers_video_idx on public.voiceovers (video_id);

comment on table public.voiceovers is 'One row per voiced copy of a video: which video it came from, and the models and voices used.';
comment on column public.voiceovers.video_id is 'The voiced copy.';
comment on column public.voiceovers.source_video_id is 'The original video, with the blank caption band and music only.';
comment on column public.voiceovers.style is 'How the lines were rewritten, for example vulgar. One copy per style per video.';
comment on column public.voiceovers.tts_model is 'The speech model. Empty when the copy has captions but no voices.';
comment on column public.voiceovers.voices is 'Which voice each character was given.';
comment on column public.voiceovers.loudness_lufs is 'The loudness the finished audio was set to.';

alter table public.voiceovers enable row level security;
grant select, insert, update, delete on table public.voiceovers to service_role;
