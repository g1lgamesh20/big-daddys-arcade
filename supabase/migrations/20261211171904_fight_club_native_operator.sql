create table public.arcade_fight_club_events (
 week date primary key,
 record jsonb not null check (jsonb_typeof(record)='object'),
 revision integer not null default 1 check (revision>0),
 updated_at timestamptz not null default now()
);
alter table public.arcade_fight_club_events enable row level security;
revoke all on public.arcade_fight_club_events from public, anon, authenticated;
grant select,insert,update on public.arcade_fight_club_events to service_role;
