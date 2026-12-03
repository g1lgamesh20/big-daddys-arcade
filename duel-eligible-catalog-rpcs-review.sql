-- REVIEW ONLY: Staging-only verified Duel selection catalog RPCs.
-- Apply after the base Duel schema and issuance draft, in a controlled migration.
-- No direct SELECT grants to Player Pass devices or game catalog.
begin;
create or replace function public.arcade_duel_eligible_opponents()
returns table(id uuid,name text,eligible boolean)
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null or not exists(
  select 1 from public.arcade_test_player_pass_devices p
  where p.user_id=v_actor and p.active is true and p.revoked_at is null
 ) then raise exception 'verified Player Pass required' using errcode='42501'; end if;
 return query
 select distinct on(p.user_id) p.user_id,p.iscored_handle::text,true
 from public.arcade_test_player_pass_devices p
 where p.user_id<>v_actor and p.active is true and p.revoked_at is null
   and nullif(btrim(p.iscored_handle),'') is not null
 order by p.user_id,p.activated_at desc
 limit 100;
end;
$$;
revoke all on function public.arcade_duel_eligible_opponents() from public,anon,authenticated;
grant execute on function public.arcade_duel_eligible_opponents() to authenticated;

create or replace function public.arcade_duel_eligible_games()
returns table(id bigint,name text,eligible boolean)
language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null or not exists(
  select 1 from public.arcade_test_player_pass_devices p
  where p.user_id=v_actor and p.active is true and p.revoked_at is null
 ) then raise exception 'verified Player Pass required' using errcode='42501'; end if;
 return query
 select g.game_id,g.game_name,true
 from public.arcade_duel_game_catalog g where g.eligible is true
 order by g.game_name,g.game_id limit 1000;
end;
$$;
revoke all on function public.arcade_duel_eligible_games() from public,anon,authenticated;
grant execute on function public.arcade_duel_eligible_games() to authenticated;
commit;
-- Security review: this exposes verified players' handles to other verified
-- players; confirm consent and operator policy before deployment.
-- iScored catalog remains empty until populated from authoritative feed.
