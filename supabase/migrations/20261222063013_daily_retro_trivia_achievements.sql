-- The server derives permanent trivia awards only from a correct, finalized attempt.
-- Players may read the intentionally public trophy projection but cannot write awards
-- or read any question, response, player UUID, or attempt history.
create table arcade_private.trivia_achievement_awards (
 player_id uuid not null references arcade_private.player_pass_players(id),
 kind text not null check(kind in (
  'trivia_correct_1','trivia_correct_25','trivia_correct_100','trivia_correct_250','trivia_correct_500',
  'trivia_streak_7','trivia_streak_14','trivia_streak_30','trivia_streak_60','trivia_streak_90','trivia_streak_180','trivia_streak_365')),
 earned_day date not null,
 awarded_at timestamptz not null,
 primary key(player_id,kind)
);
alter table arcade_private.trivia_achievement_awards enable row level security;
revoke all on arcade_private.trivia_achievement_awards from public,anon,authenticated;
grant select,insert on arcade_private.trivia_achievement_awards to service_role;
create table public.arcade_trivia_awards (
 type text not null,
 player text not null,
 date date not null,
 verified_at timestamptz not null,
 primary key(player,type)
);
alter table public.arcade_trivia_awards enable row level security;
revoke all on public.arcade_trivia_awards from public,anon,authenticated;
grant select on public.arcade_trivia_awards to anon,authenticated;
grant select,insert on public.arcade_trivia_awards to service_role;
create policy "Read verified trivia trophies" on public.arcade_trivia_awards for select to anon,authenticated using (true);
create function arcade_private.award_trivia_achievement() returns trigger
language plpgsql security invoker set search_path='' as $$
declare v_lifetime bigint; v_streak bigint;
begin
 if new.correct is not true or old.correct is not null or new.answered_at is null or new.selected is null
    or new.answered_at>=new.deadline or not (select enabled from arcade_private.trivia_config where singleton)
    then return new; end if;
 -- One row per player per Eastern date. Missing, incorrect and expired dates
 -- are absent from this sequence and break the consecutive-day run.
 with correct_days as (
  select day, day+((row_number() over(order by day desc))-1)::integer as run_end
  from arcade_private.trivia_attempts
  where player_id=new.player_id and correct is true and day<=new.day
 )
 select count(*),count(*) filter(where run_end=new.day) into v_lifetime,v_streak from correct_days;
 with newly_earned as (
  insert into arcade_private.trivia_achievement_awards(player_id,kind,earned_day,awarded_at)
  select new.player_id,a.kind,new.day,new.answered_at from (values
    ('trivia_correct_1',v_lifetime>=1),('trivia_correct_25',v_lifetime>=25),
    ('trivia_correct_100',v_lifetime>=100),('trivia_correct_250',v_lifetime>=250),
    ('trivia_correct_500',v_lifetime>=500),('trivia_streak_7',v_streak>=7),
    ('trivia_streak_14',v_streak>=14),('trivia_streak_30',v_streak>=30),
    ('trivia_streak_60',v_streak>=60),('trivia_streak_90',v_streak>=90),
    ('trivia_streak_180',v_streak>=180),('trivia_streak_365',v_streak>=365)
  ) a(kind,eligible) where a.eligible on conflict do nothing returning *
 )
 insert into public.arcade_trivia_awards(type,player,date,verified_at)
 select a.kind,p.iscored_handle,a.earned_day,a.awarded_at
 from newly_earned a join arcade_private.player_pass_players p on p.id=a.player_id
 on conflict do nothing;
 return new;
end $$;
revoke all on function arcade_private.award_trivia_achievement() from public,anon,authenticated;
grant execute on function arcade_private.award_trivia_achievement() to service_role;
create trigger trivia_achievement_after_answer
 after update of correct on arcade_private.trivia_attempts for each row
 when (new.correct is true and old.correct is null)
 execute function arcade_private.award_trivia_achievement();
