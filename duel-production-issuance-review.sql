-- REVIEW ONLY: player-level invitation issuance; NOT APPLIED.
-- Prerequisites: reviewed player-level schema, roster, eligible game catalog.
-- Invitations are created ONLY by a player's explicit request.
-- A Thursday-issued Duel targets the following Thursday, but play may begin
-- IMMEDIATELY upon receipt. This is NOT the Thursday Arcade Challenge.
-- No OneSignal send in this RPC. Dispatcher remains a separate gated task.
create table if not exists public.arcade_duel_game_catalog (
 game_id bigint primary key check(game_id>0),
 game_name text not null check(length(btrim(game_name)) between 1 and 160),
 eligible boolean not null default false,
 verified_at timestamptz not null default now()
);
alter table public.arcade_duel_game_catalog enable row level security;
revoke all on public.arcade_duel_game_catalog from public,anon,authenticated;

create table if not exists public.arcade_duel_issuance_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 max_open_per_challenger integer not null default 1
   check(max_open_per_challenger between 1 and 20)
);
insert into public.arcade_duel_issuance_config(singleton,enabled)
values(true,false) on conflict(singleton) do nothing;
alter table public.arcade_duel_issuance_config enable row level security;
revoke all on public.arcade_duel_issuance_config from public,anon,authenticated;

create table if not exists public.arcade_duel_notification_outbox (
 event_key text primary key,
 duel_id uuid not null references public.arcade_duels(id),
 recipient_player_id uuid not null references arcade_private.player_pass_players(id),
 event_type text not null check(event_type in ('duel-invitation')),
 created_at timestamptz not null default now(),
 delivered_at timestamptz
);
alter table public.arcade_duel_notification_outbox enable row level security;
revoke all on public.arcade_duel_notification_outbox from public,anon,authenticated;

create or replace function public.arcade_duel_create(
 p_opponent_id uuid,p_game_id bigint,p_oath_accepted boolean,p_request_key uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_player uuid;
declare v_handle text;
declare v_game text;
declare v_enabled boolean;
declare v_limit integer;
declare v_open integer;
declare v_today date;
declare v_days integer;
declare v_thursday date;
declare v_response timestamptz;
declare v_score timestamptz;
declare v_existing public.arcade_duels%rowtype;
declare v_id uuid;
begin
 if p_opponent_id is null or p_game_id is null or p_game_id<=0
    or p_request_key is null or p_oath_accepted is distinct from true then
  return jsonb_build_object('ok',false,'reason','invalid-request');
 end if;
 select d.player_id,p.iscored_handle into v_player,v_handle
 from arcade_private.player_pass_devices d
 join arcade_private.player_pass_players p on p.id=d.player_id
 where d.auth_user_id=(select auth.uid()) and d.revoked_at is null
 order by d.activated_at desc limit 1;
 if v_player is null then
  raise exception 'active Player Pass required' using errcode='42501';
 end if;
 if v_player=p_opponent_id then
  return jsonb_build_object('ok',false,'reason','self-challenge');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_player::text,711));
 select * into v_existing from public.arcade_duels c
 where c.challenger_player_id=v_player and c.request_key=p_request_key;
 if found then
  if v_existing.opponent_player_id=p_opponent_id and v_existing.game_id=p_game_id then
   return jsonb_build_object('ok',true,'id',v_existing.id,'replayed',true);
  end if;
  return jsonb_build_object('ok',false,'reason','request-key-conflict');
 end if;
 select enabled,max_open_per_challenger into v_enabled,v_limit
 from public.arcade_duel_issuance_config where singleton=true;
 if v_enabled is distinct from true then
  return jsonb_build_object('ok',false,'reason','issuance-disabled');
 end if;
 if not exists(
  select 1 from arcade_private.player_pass_devices d
  join arcade_private.player_pass_players p on p.id=d.player_id
  where d.player_id=p_opponent_id and d.revoked_at is null
    and p.iscored_handle<>v_handle
 ) then return jsonb_build_object('ok',false,'reason','opponent-inactive'); end if;
 select g.game_name into v_game from public.arcade_duel_game_catalog g
 where g.game_id=p_game_id and g.eligible is true;
 if v_game is null then
  return jsonb_build_object('ok',false,'reason','game-ineligible');
 end if;
 select count(*) into v_open from public.arcade_duels c
 where c.challenger_player_id=v_player
  and c.status in ('pending','accepted','awaiting_scores')
  and c.score_deadline>now();
 if v_open>=v_limit then
  return jsonb_build_object('ok',false,'reason','open-duel-limit');
 end if;
 v_today=(now() at time zone 'America/New_York')::date;
 v_days=(4-extract(isodow from v_today)::integer+7)%7;
 if v_days=0 then v_days:=7; end if;
 v_thursday=v_today+v_days;
 v_response=(v_thursday::timestamp+interval '21 hours') at time zone 'America/New_York';
 -- End of target Thursday = Friday 00:00 ET, exclusive.
 v_score=((v_thursday+1)::timestamp) at time zone 'America/New_York';
 insert into public.arcade_duels(challenger_player_id,opponent_player_id,
  challenger_name,game_id,game_name,target_thursday,
  response_deadline,score_deadline,request_key)
 values(v_player,p_opponent_id,v_handle,p_game_id,v_game,v_thursday,
  v_response,v_score,p_request_key)
 returning id into v_id;
 insert into public.arcade_duel_notification_outbox(
  event_key,duel_id,recipient_player_id,event_type)
 values('duel-invitation:'||v_id::text,v_id,p_opponent_id,'duel-invitation');
 return jsonb_build_object('ok',true,'id',v_id);
end;
$$;
revoke all on function public.arcade_duel_create(uuid,bigint,boolean,uuid)
 from public,anon,authenticated;
grant execute on function public.arcade_duel_create(uuid,bigint,boolean,uuid)
 to authenticated;

-- REQUIRED REVIEW BEFORE DEPLOY: verify that the production Player Pass\n-- authentication model matches the browser adapter's anonymous-user policy.\n-- Check race-safe recipient revocation again at push delivery time.\n-- REQUIRED REVIEW BEFORE DEPLOY: operator fair-notice policy, accepted game
-- catalog sync, actual Player Pass device security, spam limits, outbox worker
-- private subscription filtering by recipient player ID, race tests.
-- Do NOT merge this with old staging auth.users-keyed Duel tables.
