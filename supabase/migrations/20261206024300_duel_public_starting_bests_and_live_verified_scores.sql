alter table public.arcade_duel_public_events add column if not exists challenger_starting_best bigint, add column if not exists opponent_starting_best bigint, add column if not exists starting_bests_observed_at timestamptz, add column if not exists challenger_live_score bigint, add column if not exists opponent_live_score bigint, add column if not exists live_scores_checked_at timestamptz;
grant select (challenger_starting_best,opponent_starting_best,starting_bests_observed_at,challenger_live_score,opponent_live_score,live_scores_checked_at), update (challenger_live_score,opponent_live_score,live_scores_checked_at) on public.arcade_duel_public_events to service_role;
create or replace function arcade_private.project_duel_starting_bests() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.arcade_duel_public_events set challenger_starting_best=new.challenger_best,opponent_starting_best=new.opponent_best,starting_bests_observed_at=new.observed_at where duel_id=new.duel_id;
 return new;
end;$$;
revoke all on function arcade_private.project_duel_starting_bests() from public,anon,authenticated;
create trigger project_duel_starting_bests after insert on arcade_private.duel_starting_bests for each row execute function arcade_private.project_duel_starting_bests();
create or replace function arcade_private.copy_duel_starting_bests() returns trigger language plpgsql security definer set search_path='' as $$
begin
 select s.challenger_best,s.opponent_best,s.observed_at into new.challenger_starting_best,new.opponent_starting_best,new.starting_bests_observed_at from arcade_private.duel_starting_bests s where s.duel_id=new.duel_id;
 return new;
end;$$;
revoke all on function arcade_private.copy_duel_starting_bests() from public,anon,authenticated;
create trigger copy_duel_starting_bests before insert on public.arcade_duel_public_events for each row execute function arcade_private.copy_duel_starting_bests();
update public.arcade_duel_public_events e set challenger_starting_best=s.challenger_best,opponent_starting_best=s.opponent_best,starting_bests_observed_at=s.observed_at from arcade_private.duel_starting_bests s where s.duel_id=e.duel_id;