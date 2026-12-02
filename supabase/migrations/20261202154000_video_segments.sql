-- Room to grow. Each video gets free-form details, and a timeline of what is on screen when.
-- New features should add their own tables that point at videos.id, the way video_segments does.

alter table public.videos
  add column fps integer not null default 30 check (fps > 0),
  add column metadata jsonb not null default '{}'::jsonb,
  add column updated_at timestamptz not null default now();

comment on column public.videos.id is 'The permanent ID of the video. Every other table refers to a video by this.';
comment on column public.videos.fps is 'Frames per second. Frame number = seconds x fps.';
comment on column public.videos.metadata is 'Anything else worth keeping about the video that has no column of its own yet.';

-- One row per stretch of time in a video: a caption, a chapter, an on-screen label, or any kind added later.
create table public.video_segments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos (id) on delete cascade,
  kind text not null check (kind <> ''),
  position integer not null check (position >= 0),
  start_seconds numeric(8, 3) not null check (start_seconds >= 0),
  end_seconds numeric(8, 3) not null,
  text text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (end_seconds > start_seconds),
  unique (video_id, kind, position)
);

create index video_segments_video_time_idx on public.video_segments (video_id, start_seconds);

comment on table public.video_segments is 'The timeline of each video: what is shown or said from which second to which second.';
comment on column public.video_segments.kind is 'What the segment is: caption (the transcript), chapter, title, label. New kinds need no schema change.';
comment on column public.video_segments.position is 'Order of the segment among segments of the same kind in the same video, starting at 0.';
comment on column public.video_segments.text is 'The words on screen during the segment, as plain text.';
comment on column public.video_segments.data is 'Extra details for this kind of segment, for example a chapter number.';

alter table public.video_segments enable row level security;
grant select, insert, update, delete on table public.video_segments to service_role;

-- The same timeline with frame numbers worked out, so "what is on frame 412?" is one query.
create view public.video_timeline with (security_invoker = true) as
select
  s.id,
  s.video_id,
  v.slug,
  s.kind,
  s.position,
  s.start_seconds,
  s.end_seconds,
  round(s.start_seconds * v.fps)::integer as start_frame,
  round(s.end_seconds * v.fps)::integer as end_frame,
  s.text,
  s.data
from public.video_segments s
join public.videos v on v.id = s.video_id;

comment on view public.video_timeline is 'video_segments with the video slug and frame numbers added.';
grant select on public.video_timeline to service_role;
