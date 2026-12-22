create table public.arcade_performance_badges (
  player text not null check (player ~ '^[A-Z0-9 ]{1,24}$'),
  badge text not null check (badge in ('brainiac','unstoppable')),
  verified_until timestamptz not null,
  primary key(player,badge)
);
alter table public.arcade_performance_badges enable row level security;
revoke all on public.arcade_performance_badges from public,anon,authenticated;
grant select on public.arcade_performance_badges to anon,authenticated;
create policy current_performance_badges_read on public.arcade_performance_badges for select to anon,authenticated using (verified_until > now());

create function arcade_private.refresh_performance_badges() returns void
language plpgsql security invoker set search_path='' as $$
declare today date := (now() at time zone 'America/New_York')::date;
begin
  delete from public.arcade_performance_badges;
  insert into public.arcade_performance_badges(player,badge,verified_until)
  with correct_days as (
    select player_id,day,day-(row_number() over(partition by player_id order by day))::integer as grp
    from arcade_private.trivia_attempts where correct is true and answered_at is not null and day<=today
  ), runs as (
    select player_id,max(day) last_day,count(*) n from correct_days group by player_id,grp
  )
  select distinct p.iscored_handle,'brainiac',least(now()+interval '3 minutes',((today+1)::timestamp at time zone 'America/New_York'))
  from runs r join arcade_private.player_pass_players p on p.id=r.player_id
  where r.n>=7 and r.last_day>=today-1
    and not exists(select 1 from arcade_private.trivia_attempts a where a.player_id=r.player_id and a.day=today and (a.correct is false or (a.answered_at is null and a.deadline<=now())))
    and p.iscored_handle ~ '^[A-Z0-9 ]{1,24}$';
  insert into public.arcade_performance_badges(player,badge,verified_until)
  with complete as (
    select d.id,d.challenger_player_id,d.opponent_player_id,e.occurred_at,e.winner_name
    from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='completed'
    where d.status='resolved' and (
      (e.resolution_type='played' and e.challenger_score is not null and e.opponent_score is not null)
      or (e.resolution_type in ('challenger_no_show','opponent_no_show','double_no_show') and exists(select 1 from arcade_private.duel_cutoff_reviews r where r.duel_id=d.id and r.resolution_type=e.resolution_type))
    )
  ), outcomes as (
    select v.player_id,c.id,c.occurred_at,coalesce(p.iscored_handle=c.winner_name,false) won
    from complete c cross join lateral(values(c.challenger_player_id),(c.opponent_player_id)) v(player_id)
    join arcade_private.player_pass_players p on p.id=v.player_id
    union all
    select h.player_id,h.duel_id,h.occurred_at,false from arcade_private.duel_badge_history h where h.badge='chicken'
  ), ordered as (
    select player_id,won,row_number() over(partition by player_id order by occurred_at desc,id desc,won asc) as rn from outcomes
  )
  select p.iscored_handle,'unstoppable',now()+interval '3 minutes'
  from ordered o join arcade_private.player_pass_players p on p.id=o.player_id
  where o.rn<=3 and p.iscored_handle ~ '^[A-Z0-9 ]{1,24}$'
  group by p.iscored_handle having count(*)=3 and bool_and(o.won);
end $$;
revoke all on function arcade_private.refresh_performance_badges() from public,anon,authenticated;
select arcade_private.refresh_performance_badges();
select cron.schedule('arcade-performance-badges-minute','* * * * *','select arcade_private.refresh_performance_badges()');
