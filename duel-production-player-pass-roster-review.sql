-- REVIEW ONLY — DO NOT APPLY WITHOUT EXPLICIT OPERATOR APPROVAL.
-- Inspected production schema 2026-12-03:
-- arcade_private.player_pass_devices(id,player_id,auth_user_id,activated_at,revoked_at,last_seen_at)
-- arcade_private.player_pass_players(id,iscored_handle,display_name,created_at)
-- public.arcade_my_player_pass_role() derives current active device using auth.uid().
--
-- Full iScored standings roster from trusted legends.json sync, including unregistered players.
-- Note: a player with multiple devices may have multiple auth_user_id values;
-- pick a live nonrevoked device and target its auth user for current Duel schema.
-- Before deployment, review multi-device routing and avoid sending private
-- push notifications to shared arcade tablet subscriptions.

create table if not exists public.arcade_duel_player_roster(
 iscored_handle text primary key check(length(btrim(iscored_handle)) between 1 and 24),
 synced_at timestamptz not null default now()
);
alter table public.arcade_duel_player_roster enable row level security;
revoke all on public.arcade_duel_player_roster from public,anon,authenticated;

create or replace function public.arcade_duel_eligible_opponents()
returns table(id uuid,name text,eligible boolean,self boolean)
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid := (select auth.uid());
declare v_player uuid;
begin
 select d.player_id into v_player
 from arcade_private.player_pass_devices d
 where d.auth_user_id=v_actor and d.revoked_at is null
 order by d.activated_at desc limit 1;
 if v_actor is null or v_player is null then
   raise exception 'active Player Pass required' using errcode='42501';
 end if;
 return query
 select
   case when p.id=v_player then null::uuid else active_device.auth_user_id end,
   roster.iscored_handle::text,
   (p.id is distinct from v_player and active_device.auth_user_id is not null),
   (p.id=v_player)
 from public.arcade_duel_player_roster roster
 left join arcade_private.player_pass_players p on p.iscored_handle=roster.iscored_handle
 left join lateral (
   select d.auth_user_id from arcade_private.player_pass_devices d
   where d.player_id=p.id and d.revoked_at is null
   order by d.activated_at desc limit 1
 ) active_device on true
 order by (p.id is distinct from v_player and active_device.auth_user_id is not null) desc,
          roster.iscored_handle
 limit 100;
end;
$$;
revoke all on function public.arcade_duel_eligible_opponents() from public,anon,authenticated;
grant execute on function public.arcade_duel_eligible_opponents() to authenticated;

-- REQUIRED BEFORE DEPLOY:
-- 1. Resolve full iScored standings roster, including never-enrolled players.
-- 2. Confirm active device auth user is appropriate duel recipient identity.
-- 3. Check no shared-tablet subscriptions receive personal Duel pushes.
-- 4. Review access, revoke behavior, and privacy with two real opted-in players.
-- 5. Adapt arcade_duel_create and other Duel RPCs to this same identity schema.
