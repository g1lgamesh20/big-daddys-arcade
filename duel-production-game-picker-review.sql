-- REVIEW ONLY. Production Player Pass-aware Duel game picker.
-- Execute only after duel-production-issuance-review.sql has been reviewed
-- and its game catalog has been populated from trusted iScored game IDs.
-- Catalog remains default-ineligible until explicitly approved.
create or replace function public.arcade_duel_eligible_games()
returns table(id bigint,name text,eligible boolean)
language plpgsql security definer set search_path=''
as $$
declare v_player uuid;
begin
 select d.player_id into v_player
 from arcade_private.player_pass_devices d
 where d.auth_user_id=(select auth.uid()) and d.revoked_at is null
 order by d.activated_at desc limit 1;
 if v_player is null then
  raise exception 'active Player Pass required' using errcode='42501';
 end if;
 return query
 select g.game_id,g.game_name,true
 from public.arcade_duel_game_catalog g
 where g.eligible is true
 order by g.game_name,g.game_id limit 1000;
end;
$$;
revoke all on function public.arcade_duel_eligible_games() from public,anon,authenticated;
grant execute on function public.arcade_duel_eligible_games() to authenticated;
