-- REVIEW ONLY: durable progress markers for personal push social ingestion.
-- Never advance a cursor until its events have been successfully enqueued
-- (including safe suppression of unverified/unknown owners).
create table if not exists arcade_private.personal_push_ingestion_cursors (
  stream text primary key check (stream in ('comments','reactions')),
  last_id bigint not null check (last_id >= 0),
  activated_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table arcade_private.personal_push_ingestion_cursors enable row level security;
revoke all on arcade_private.personal_push_ingestion_cursors from public,anon,authenticated;

-- Operator must seed both streams at activation to their current MAX(id)
-- using an approved staging/production rollout, not zero.
-- The service role can only advance; never reset or rewind.
create or replace function public.arcade_personal_push_advance_cursor(
  p_stream text,
  p_expected_id bigint,
  p_next_id bigint
) returns boolean
language plpgsql security definer set search_path=''
as $$
declare
  v_updated bigint;
begin
  if p_stream not in ('comments','reactions') or
     p_expected_id is null or p_next_id is null or
     p_expected_id < 0 or p_next_id < p_expected_id then
    return false;
  end if;
  update arcade_private.personal_push_ingestion_cursors
  set last_id=p_next_id,updated_at=now()
  where stream=p_stream and last_id=p_expected_id;
  get diagnostics v_updated=row_count;
  return v_updated=1;
end;
$$;
revoke all on function public.arcade_personal_push_advance_cursor(text,bigint,bigint)
  from public,anon,authenticated;
grant execute on function public.arcade_personal_push_advance_cursor(text,bigint,bigint)
  to service_role;

-- Rollout procedure: insert one row per stream, with current MAX(id) and
-- activation timestamp; do not use historical zero cursors.
-- The worker must acquire a single-run lock or use cursor compare-and-swap.
-- On a CAS conflict, re-read and retry; never silently overwrite progress.
