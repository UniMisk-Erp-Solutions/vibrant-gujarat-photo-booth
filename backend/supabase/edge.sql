-- Generation jobs for the Edge Function `booth` (supabase/functions/booth). A function keeps
-- nothing in memory between calls, so each job's state lives in this table.
-- It holds no photograph of the visitor, no URL and no key. The function's service key is the
-- only way in: row level security is on with no policies, so the public (anon) and
-- logged-in roles see nothing.
create table if not exists public.jobs (
  id            text primary key,
  request_id    text not null,                 -- the kiosk's ID for one photo and template
  session_id    text,                          -- the visit
  fingerprint   text not null,                 -- one-way hash of template + people + photo
  template_id   text not null,
  experience    text not null,
  people        smallint,
  attempt_id    bigint,                        -- the usage-log row (public.attempts.id)
  task_id       text,                          -- the WaveSpeed task, once submitted
  status        text not null default 'processing'
                check (status in ('processing', 'finishing', 'succeeded', 'failed')),
  error         text,
  portrait_id   uuid,                          -- the archived portrait (public.portraits.id)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists jobs_request_idx on public.jobs (request_id, created_at desc);
create index if not exists jobs_fingerprint_idx on public.jobs (fingerprint, created_at desc);
create index if not exists jobs_session_idx on public.jobs (session_id, created_at desc);

alter table public.jobs enable row level security;
revoke all on public.jobs from anon, authenticated;
grant select, insert, update, delete on public.jobs to service_role;
