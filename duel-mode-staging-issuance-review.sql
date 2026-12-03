-- DRAFT / STAGING ONLY. Requires duel-mode-staging-schema-review.sql first.
-- Do not deploy until fair-notice and spam limits are approved.
-- Idempotency: client must supply a fresh UUID per intentional challenge attempt.
-- If a three-argument draft was previously installed, revoke and DROP it separately before exposing this revision.
-- Catalog is an operator-controlled snapshot of real iScored games.
begin;
create table if not exists public.arcade_duel_game_catalog(
 game_id bigint primary key check(game_id>0),
 game_name text not null check(length(btrim(game_name)) between 1 and 160),
 eligible boolean not null default false,
 verified_at timestamptz not null default now()
);
alter table public.arcade_duel_game_catalog enable row level security;
revoke all on public.arcade_duel_game_catalog from public,anon,authenticated;

create table if not exists public.arcade_duel_issuance_config(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 minimum_notice_hours integer not null default 24 check(minimum_notice_hours between 1 and 168),
 max_open_per_challenger integer not null default 1 check(max_open_per_challenger between 1 and 20)
);
insert into public.arcade_duel_issuance_config(singleton,enabled)
values(true,false) on conflict(singleton) do nothing;
alter table public.arcade_duel_issuance_config enable row level security;
revoke all on public.arcade_duel_issuance_config from public,anon,authenticated;

alter table public.arcade_duels add column if not exists request_key uuid;
create unique index if not exists arcade_duels_challenger_request_key_uq on public.arcade_duels(challenger_user_id,request_key) where request_key is not null;

create table if not exists public.arcade_duel_notification_outbox(
 event_key text primary key,
 duel_id uuid not null references public.arcade_duels(id),
 recipient_user_id uuid not null references auth.users(id),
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
declare v_actor uuid:=auth.uid();
declare v_actor_handle text;
declare v_opponent_handle text;
declare v_game text;
declare v_config public.arcade_duel_issuance_config%rowtype;
declare v_today date;
declare v_days integer;
declare v_thursday date;
declare v_response timestamptz;
declare v_score timestamptz;
declare v_open integer;
declare v_id uuid;
declare v_existing public.arcade_duels%rowtype;
begin
 if v_actor is null or p_opponent_id is null or p_game_id is null
    or p_oath_accepted is distinct from true or p_opponent_id=v_actor
    or p_request_key is null then
  return jsonb_build_object('ok',false,'reason','invalid-request');
 end if;
 select d.iscored_handle into v_actor_handle
 from public.arcade_test_player_pass_devices d
 where d.user_id=v_actor and d.active and d.revoked_at is null;
 if v_actor_handle is null then
  raise exception 'verified Player Pass required' using errcode='42501';
 end if;
 select * into v_config from public.arcade_duel_issuance_config where singleton=true;
 if not found or not v_config.enabled then
  return jsonb_build_object('ok',false,'reason','issuance-disabled');
 end if;
 select d.iscored_handle into v_opponent_handle
 from public.arcade_test_player_pass_devices d
 where d.user_id=p_opponent_id and d.active and d.revoked_at is null;
 select g.game_name into v_game from public.arcade_duel_game_catalog g
 where g.game_id=p_game_id and g.eligible=true;
 if v_opponent_handle is null or v_game is null then
  return jsonb_build_object('ok',false,'reason','ineligible-choice');
 end if;
 -- Serialize per challenger to enforce the configured open-duel limit.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_actor::text,711));
 select * into v_existing from public.arcade_duels d
 where d.challenger_user_id=v_actor and d.request_key=p_request_key;
 if found then
  if v_existing.opponent_user_id=p_opponent_id and v_existing.game_id=p_game_id then
   return jsonb_build_object('ok',true,'id',v_existing.id,'replayed',true);
  end if;
  return jsonb_build_object('ok',false,'reason','request-key-conflict');
 end if;
 select count(*) into v_open from public.arcade_duels d
 where d.challenger_user_id=v_actor and d.status in ('pending','accepted','awaiting_scores')
 and d.score_deadline>now();
 if v_open>=v_config.max_open_per_challenger then
  return jsonb_build_object('ok',false,'reason','open-duel-limit');
 end if;
 v_today=(now() at time zone 'America/New_York')::date;
 v_days=(4-extract(isodow from v_today)::integer+7)%7;
 if v_days=0 then v_days:=7;end if;
 v_thursday=v_today+v_days;
 v_response=(v_thursday::timestamp+interval '21 hours') at time zone 'America/New_York';
 v_score=((v_thursday+1)::timestamp) at time zone 'America/New_York';
 if v_response<now()+make_interval(hours=>v_config.minimum_notice_hours) then
  return jsonb_build_object('ok',false,'reason','insufficient-notice');
 end if;
 insert into public.arcade_duels(challenger_user_id,opponent_user_id,challenger_name,
  game_id,game_name,target_thursday,response_deadline,score_deadline,request_key)
 values(v_actor,p_opponent_id,v_actor_handle,p_game_id,v_game,v_thursday,v_response,v_score,p_request_key)
 returning id into v_id;
 insert into public.arcade_duel_notification_outbox(event_key,duel_id,recipient_user_id,event_type)
 values('duel-invitation:'||v_id::text,v_id,p_opponent_id,'duel-invitation');
 return jsonb_build_object('ok',true,'id',v_id);
end;
$$;
revoke all on function public.arcade_duel_create(uuid,bigint,boolean,uuid) from public,anon,authenticated;
grant execute on function public.arcade_duel_create(uuid,bigint,boolean,uuid) to authenticated;
commit;
-- Intentionally no client INSERT/UPDATE privileges and no OneSignal side effects.
-- TODO: approved notice/limit policy, secure outbox dispatcher,
-- real iScored catalog sync, authoritative production Player Pass mapping.
