-- One row per finished video. The MP4 itself lives in the private "videos" storage bucket.
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  topic text,
  duration_seconds numeric(6, 2) not null check (duration_seconds > 0),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  theme text,
  storage_path text,
  file_size_bytes bigint check (file_size_bytes >= 0),
  status text not null default 'ready' check (status in ('draft', 'ready', 'posted')),
  created_at timestamptz not null default now()
);

comment on table public.videos is 'Every video produced from this repo. One row per rendered file.';
comment on column public.videos.slug is 'Folder name under videos/ in the repo, for example cnn-kernel.';
comment on column public.videos.theme is 'Colour theme the file was rendered with, when the video has themes.';
comment on column public.videos.storage_path is 'Path of the MP4 inside the videos storage bucket.';
comment on column public.videos.status is 'draft = still being worked on, ready = finished, posted = published to social media.';

-- Row level security with no policies: nothing is readable with the publishable key.
-- The secret key bypasses row level security, and is the only way in.
alter table public.videos enable row level security;
grant select, insert, update, delete on table public.videos to service_role;
