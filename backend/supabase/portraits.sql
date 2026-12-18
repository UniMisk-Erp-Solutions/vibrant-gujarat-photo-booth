-- Permanent portrait archive. Run once in the Supabase SQL editor (project settings stay as they are).
-- Nothing here is readable with the public (anon) key: only the backend's secret key can use it.

-- 1. The private bucket. Not public: images are only ever read by the backend.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portraits', 'portraits', false, 10485760, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2. One row per archived portrait. No photograph of the visitor, no URL, no key.
create table if not exists public.portraits (
  id                    uuid primary key,
  created_at            timestamptz not null default now(),
  attempt_id            bigint,                 -- the usage-log row (public.attempts.id)
  request_id            text,
  session_id            text,                   -- the visit
  template_id           text not null,
  experience            text not null,
  people                smallint,
  provider              text not null check (provider = 'wavespeed'),  -- a sample can never be recorded
  storage_path          text not null unique,   -- inside the private bucket `portraits`
  content_type          text not null,
  size_bytes            integer not null check (size_bytes > 0),
  download_token_hash   text unique,            -- sha256 of the QR token; the token itself is never stored
  download_expires_at   timestamptz             -- the link stops working then; the portrait stays
);

create index if not exists portraits_created_idx on public.portraits (created_at desc);
create index if not exists portraits_session_idx on public.portraits (session_id);

-- 3. Row level security on, with no policies: the anon and authenticated roles see nothing.
alter table public.portraits enable row level security;
revoke all on public.portraits from anon, authenticated;

-- 4. Archived portraits are never deleted by the app. This stops the backend's own key
--    from doing it through the API by mistake (delete the rows in the dashboard if you must).
-- Some projects do not give service_role access to new tables by default, so grant exactly what
--    the backend needs (no delete).
grant select, insert, update on public.portraits to service_role;
revoke delete on public.portraits from service_role;
