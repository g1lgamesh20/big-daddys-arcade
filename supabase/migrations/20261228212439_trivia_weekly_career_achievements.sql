begin;
-- Keep existing lifetime awards intact; a year trophy is repeatable once per calendar year.
alter table arcade_private.trivia_achievement_awards add column event_year integer not null default 0;
alter table public.arcade_trivia_awards add column event_year integer not null default 0;
alter table arcade_private.trivia_achievement_awards drop constraint trivia_achievement_awards_pkey;
alter table arcade_private.trivia_achievement_awards add primary key(player_id,kind,event_year);
alter table public.arcade_trivia_awards drop constraint arcade_trivia_awards_pkey;
alter table public.arcade_trivia_awards add primary key(player,type,event_year);
alter table arcade_private.trivia_achievement_awards add constraint trivia_award_year_valid check(
 (kind='trivia_year_360' and event_year=extract(year from earned_day)::integer) or
 (kind<>'trivia_year_360' and event_year=0));
alter table public.arcade_trivia_awards add constraint trivia_public_year_valid check(
 (type='trivia_year_360' and event_year=extract(year from date)::integer) or
 (type<>'trivia_year_360' and event_year=0));
alter table arcade_private.trivia_achievement_awards drop constraint trivia_achievement_awards_kind_check;
alter table arcade_private.trivia_achievement_awards add constraint trivia_achievement_awards_kind_check check(kind in (
 'trivia_correct_1','trivia_correct_25','trivia_correct_100','trivia_correct_250','trivia_correct_500',
 'trivia_streak_7','trivia_streak_14','trivia_streak_30','trivia_streak_60','trivia_streak_90','trivia_streak_180','trivia_streak_365',
 'trivia_attendance_7','trivia_attendance_weeks_2','trivia_attendance_weeks_4','trivia_attendance_weeks_8','trivia_attendance_weeks_12',
 'trivia_attendance_180','trivia_streak_3','trivia_streak_5','trivia_perfect_weeks_1','trivia_perfect_weeks_2','trivia_perfect_weeks_4',
 'trivia_participation_25','trivia_participation_100','trivia_participation_250','trivia_participation_500',
 'trivia_year_360','trivia_year_platinum','trivia_birthday'));
-- Shared pure evidence calculator. input dates are distinct valid official answers.
create or replace function arcade_private.trivia_refined_evidence(
 p_days date[], p_correct date[], p_birthday text, p_today date)
returns table(kind text,event_year integer,progress bigint,earned_day date)
language sql stable security invoker set search_path='' as $$
 with days as (
   select distinct d as day from unnest(p_days) d where d<=p_today
 ), correct_days as (
   select day from days where day=any(p_correct)
 ), day_groups as (
   select day,day-row_number() over(order by day)::integer as grp from days
 ), correct_groups as (
   select day,day-row_number() over(order by day)::integer as grp from correct_days
 ), full_weeks as (
   select day-((extract(isodow from day)::integer+5)%7) as week_start,
          count(*) filter(where day=any(p_correct))=7 as perfect
   from days group by 1
   having count(*)=7 and day-((extract(isodow from day)::integer+5)%7)>=date '2026-12-22'
 ), week_groups as (
   select week_start,week_start-7*row_number() over(order by week_start)::integer as grp from full_weeks
 ), perfect_groups as (
   select week_start,week_start-7*row_number() over(order by week_start)::integer as grp
   from full_weeks where perfect
 ), years as (
   select day,extract(year from day)::integer as y,
     row_number() over(partition by extract(year from day) order by day) as n from days
 ), year_hits as (
   select y,day from years where n=360
 ), events(metric,n,day) as (
   select 'participation',row_number() over(order by day),day from days union all
   select 'correct',row_number() over(order by day),day from correct_days union all
   select 'attendance',row_number() over(partition by grp order by day),day from day_groups union all
   select 'streak',row_number() over(partition by grp order by day),day from correct_groups union all
   select 'attendance_weeks',row_number() over(partition by grp order by week_start),week_start+6 from week_groups union all
   select 'perfect_weeks',row_number() over(partition by grp order by week_start),week_start+6 from perfect_groups union all
   select 'years',row_number() over(order by y),day from year_hits union all
   select 'birthday',1::bigint,day from days where to_char(day,'MM-DD')=p_birthday
 ), rules(kind,metric,target) as (values
  ('trivia_correct_1','correct',1),('trivia_correct_25','correct',25),('trivia_correct_100','correct',100),
  ('trivia_correct_250','correct',250),('trivia_correct_500','correct',500),
  ('trivia_attendance_7','attendance_weeks',1),('trivia_attendance_weeks_2','attendance_weeks',2),
  ('trivia_attendance_weeks_4','attendance_weeks',4),('trivia_attendance_weeks_8','attendance_weeks',8),
  ('trivia_attendance_weeks_12','attendance_weeks',12),('trivia_attendance_180','attendance',180),
  ('trivia_streak_3','streak',3),('trivia_streak_5','streak',5),
  ('trivia_perfect_weeks_1','perfect_weeks',1),('trivia_perfect_weeks_2','perfect_weeks',2),
  ('trivia_perfect_weeks_4','perfect_weeks',4),
  ('trivia_participation_25','participation',25),('trivia_participation_100','participation',100),
  ('trivia_participation_250','participation',250),('trivia_participation_500','participation',500),
  ('trivia_year_platinum','years',5),('trivia_birthday','birthday',1)
 )
 select r.kind,0,coalesce(max(e.n),0),min(e.day) filter(where e.n=r.target)
 from rules r left join events e on e.metric=r.metric group by r.kind
 union all
 select 'trivia_year_360',y, max(n),min(day) filter(where n=360)
 from years group by y
 union all
 select 'trivia_year_360',extract(year from p_today)::integer,0,null::date
 where not exists(select 1 from years where y=extract(year from p_today)::integer)
$$;
revoke all on function arcade_private.trivia_refined_evidence(date[],date[],text,date) from public,anon,authenticated;
grant execute on function arcade_private.trivia_refined_evidence(date[],date[],text,date) to service_role;

-- Birthday values mirror player-birthdays.json (month/day only, no birth year).
-- Keep this private mapping synchronized whenever the operator edits that roster.
create or replace function arcade_private.trivia_birthday_for(p_handle text)
returns text language sql immutable security invoker set search_path='' as $$
 select b.md from (values
 ('DON','01-02'),('SPC','12-04'),('KAK','09-11'),('SMS','02-13'),('RPS','11-15'),
 ('POD','10-27'),('MAB','09-17'),('DAY','02-19'),('BGR','10-05'),('FO','09-28'),
 ('VJG','09-16'),('RDG','03-02'),('BOB','01-23'),('GPS','02-02')) b(handle,md)
 where b.handle=upper(trim(p_handle))
$$;
revoke all on function arcade_private.trivia_birthday_for(text) from public,anon,authenticated;
grant execute on function arcade_private.trivia_birthday_for(text) to service_role;

create or replace function arcade_private.trivia_refined_player(p_player uuid)
returns table(kind text,event_year integer,progress bigint,earned_day date)
language sql stable security invoker set search_path='' as $$
 with valid as (
  select day,correct from arcade_private.trivia_attempts
  where player_id=p_player and selected is not null and correct is not null
   and answered_at<deadline and day<=(now() at time zone 'America/New_York')::date
 ), inputs as (
  select coalesce(array_agg(day order by day),'{}'::date[]) as days,
   coalesce(array_agg(day order by day) filter(where correct),'{}'::date[]) as correct
  from valid
 )
 select e.* from inputs cross join arcade_private.player_pass_players p
 cross join lateral arcade_private.trivia_refined_evidence(inputs.days,inputs.correct,
     arcade_private.trivia_birthday_for(p.iscored_handle),(now() at time zone 'America/New_York')::date) e
 where p.id=p_player
$$;
revoke all on function arcade_private.trivia_refined_player(uuid) from public,anon,authenticated;
grant execute on function arcade_private.trivia_refined_player(uuid) to service_role;
-- Single server-side verifier, idempotent for both retroactive and new answers.
create or replace function arcade_private.refresh_trivia_refined_awards(p_player uuid)
returns void language sql security invoker set search_path='' as $$
 with earned as (
  insert into arcade_private.trivia_achievement_awards(player_id,kind,event_year,earned_day,awarded_at)
  select p_player,e.kind,e.event_year,e.earned_day,now()
  from arcade_private.trivia_refined_player(p_player) e where e.earned_day is not null
  on conflict do nothing returning *
 )
 insert into public.arcade_trivia_awards(type,player,date,verified_at,event_year)
 select e.kind,p.iscored_handle,e.earned_day,e.awarded_at,e.event_year
 from earned e join arcade_private.player_pass_players p on p.id=e.player_id
 on conflict do nothing
$$;
revoke all on function arcade_private.refresh_trivia_refined_awards(uuid) from public,anon,authenticated;
grant execute on function arcade_private.refresh_trivia_refined_awards(uuid) to service_role;
drop trigger trivia_achievement_after_answer on arcade_private.trivia_attempts;
create or replace function arcade_private.award_trivia_attendance()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.correct is not null or new.correct is null or new.selected is null or new.answered_at is null
    or new.answered_at>=new.deadline or not exists(select 1 from arcade_private.trivia_config where singleton and enabled)
 then return new; end if;
 perform arcade_private.refresh_trivia_refined_awards(new.player_id);
 return new;
end $$;
-- All historical official submissions count, without changing their earned dates.
select arcade_private.refresh_trivia_refined_awards(p.player_id)
from (select distinct player_id from arcade_private.trivia_attempts) p;
drop function public.arcade_trophy_progress_metrics();
create function public.arcade_trophy_progress_metrics()
returns table(player text, duel_wins bigint, duel_plays bigint, duel_streak bigint, trivia_correct bigint, trivia_streak bigint, trivia_attendance bigint, trivia_attendance_weeks bigint, trivia_perfect_weeks bigint, trivia_participation bigint, trivia_year_days bigint, trivia_years bigint, trivia_birthday bigint)
language sql stable security invoker set search_path='' as $$
 with completed as (
   select d.id, d.challenger_player_id, d.opponent_player_id,e.occurred_at,e.challenger_score,e.opponent_score
   from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='completed'
   where d.status='resolved' and (
     (e.resolution_type='played' and e.challenger_score is not null and e.opponent_score is not null)
     or (e.resolution_type in ('challenger_no_show','opponent_no_show','double_no_show')
         and exists(select 1 from arcade_private.duel_cutoff_reviews r where r.duel_id=d.id and r.resolution_type=e.resolution_type))
   )
 ), played as (
   select c.id,c.occurred_at,v.player_id,v.score,
     (v.score is not null and (v.other_score is null or v.score>v.other_score)) as won
   from completed c cross join lateral(values(c.challenger_player_id,c.challenger_score,c.opponent_score),(c.opponent_player_id,c.opponent_score,c.challenger_score)) v(player_id,score,other_score)
 ), seq as (
   select *,count(*) filter(where not won) over(partition by player_id order by occurred_at,id rows unbounded preceding) as breaks from played
 ), runs as (
   select player_id,breaks,count(*) filter(where won) as n from seq group by player_id,breaks
 ), duel as (
   select player_id,count(*) filter(where won) wins,count(*) filter(where score is not null) plays,
   (select coalesce(max(n),0) from runs r where r.player_id=p.player_id) streak from played p group by player_id
 ), valid_attempts as (
   select player_id,day,correct from arcade_private.trivia_attempts
   where selected is not null and correct is not null and answered_at < deadline and day <= (now() at time zone 'America/New_York')::date
 ), trivia_runs as (
   select player_id,day-(row_number() over(partition by player_id order by day))::integer grp from valid_attempts where correct
 ), attendance_runs as (
   select player_id,day-(row_number() over(partition by player_id order by day))::integer grp from valid_attempts
 ), correct_best as (
   select player_id,max(n) best from (select player_id,grp,count(*) n from trivia_runs group by player_id,grp) r group by player_id
 ), attendance_best as (
   select player_id,max(n) best from (select player_id,grp,count(*) n from attendance_runs group by player_id,grp) r group by player_id
 ), trivia as (
   select player_id,count(*) filter(where correct) correct,count(*) participation from valid_attempts group by player_id
 )
 select p.iscored_handle,coalesce(d.wins,0),coalesce(d.plays,0),coalesce(d.streak,0),coalesce(t.correct,0),coalesce(c.best,0),coalesce(a.best,0),
   coalesce(refined.attendance_weeks,0),coalesce(refined.perfect_weeks,0),coalesce(t.participation,0),
   coalesce(refined.year_days,0),coalesce(refined.years,0),coalesce(refined.birthday,0)
 from arcade_private.player_pass_players p
 left join duel d on d.player_id=p.id
 left join trivia t on t.player_id=p.id
 left join correct_best c on c.player_id=p.id
 left join attendance_best a on a.player_id=p.id
 left join lateral (
   select max(progress) filter(where kind='trivia_attendance_7') attendance_weeks,
     max(progress) filter(where kind='trivia_perfect_weeks_1') perfect_weeks,
     max(progress) filter(where kind='trivia_year_360' and event_year=extract(year from (now() at time zone 'America/New_York'))) year_days,
     max(progress) filter(where kind='trivia_year_platinum') years,
     max(progress) filter(where kind='trivia_birthday') birthday
   from arcade_private.trivia_refined_player(p.id)
 ) refined on t.player_id is not null
 where d.player_id is not null or t.player_id is not null
 order by p.iscored_handle;
$$;
revoke all on function public.arcade_trophy_progress_metrics() from public, anon, authenticated;
grant execute on function public.arcade_trophy_progress_metrics() to service_role;
commit;
