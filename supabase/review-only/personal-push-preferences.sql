-- REVIEW ONLY: private player-level personal notification preferences.
-- Apply only after operator-approved staging verification.
create table if not exists arcade_private.player_push_preferences (
  player_id uuid primary key references arcade_private.player_pass_players(id) on delete cascade,
  trash_talk_enabled boolean not null,
  props_enabled boolean not null,
  initialized_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table arcade_private.player_push_preferences enable row level security;
revoke all on arcade_private.player_push_preferences from public,anon,authenticated;
-- No implicit defaults: absence of a row means UNKNOWN, not ON.
-- At approved rollout, initialize only eligible active Player Pass accounts,
-- with both toggles true after the operator has approved notice/consent wording.
-- Do not backfill users or change production preferences during draft work.

create or replace function public.arcade_personal_push_preference(
  p_player_id uuid,p_kind text
) returns boolean
language sql security definer set search_path = ''
as $$
  select case
    when p_kind='medal_props' then p.props_enabled
    when p_kind='medal_trash_talk' then p.trash_talk_enabled
    else null
  end
  from arcade_private.player_push_preferences p
  join arcade_private.player_pass_players a on a.id=p.player_id
  where a.id=p_player_id
$$;
revoke all on function public.arcade_personal_push_preference(uuid,text)
  from public,anon,authenticated;
grant execute on function public.arcade_personal_push_preference(uuid,text)
  to service_role;
-- A future authenticated user update path must derive player_id from a
-- verified active Player Pass device; never accept a browser-supplied player_id.
