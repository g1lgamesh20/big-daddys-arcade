
-- Weekly Retro Trivia: closed Eastern Tue-Mon periods, immutable aggregates,
-- one recap delivery per period, and a separate seven-day submitted-answer trophy.
alter table arcade_private.trivia_achievement_awards drop constraint trivia_achievement_awards_kind_check;
alter table arcade_private.trivia_achievement_awards add constraint trivia_achievement_awards_kind_check check(kind in (
 'trivia_correct_1','trivia_correct_25','trivia_correct_100','trivia_correct_250','trivia_correct_500',
 'trivia_streak_7','trivia_streak_14','trivia_streak_30','trivia_streak_60','trivia_streak_90','trivia_streak_180','trivia_streak_365',
 'trivia_attendance_7'));

create function arcade_private.award_trivia_attendance() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.correct is not null or new.correct is null or new.selected is null or new.answered_at is null
    or new.answered_at>=new.deadline or not exists(select 1 from arcade_private.trivia_config where singleton and enabled)
 then return new; end if;
 if (select count(*) from arcade_private.trivia_attempts where player_id=new.player_id
     and day between new.day-6 and new.day and correct is not null and selected is not null and answered_at<deadline)=7 then
   with earned as (
     insert into arcade_private.trivia_achievement_awards(player_id,kind,earned_day,awarded_at)
     values(new.player_id,'trivia_attendance_7',new.day,new.answered_at)
     on conflict do nothing returning *
   )
   insert into public.arcade_trivia_awards(type,player,date,verified_at)
   select e.kind,p.iscored_handle,e.earned_day,e.awarded_at from earned e
   join arcade_private.player_pass_players p on p.id=e.player_id on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function arcade_private.award_trivia_attendance() from public,anon,authenticated;
grant execute on function arcade_private.award_trivia_attendance() to service_role;
create trigger trivia_attendance_after_answer after update of correct on arcade_private.trivia_attempts
 for each row when (new.correct is not null and old.correct is null)
 execute function arcade_private.award_trivia_attendance();

create table arcade_private.trivia_weekly_recaps (
 week_start date primary key check(week_start>=date '2026-12-22' and extract(isodow from week_start)=2),
 id uuid not null unique default gen_random_uuid(),
 recap jsonb not null,
 status text not null default 'pending' check(status in ('pending','dispatching','sent','needs_review')),
 created_at timestamptz not null default now(),
 next_attempt_at timestamptz not null default now(),
 token_hash text, token_expires_at timestamptz,
 attempts integer not null default 0 check(attempts>=0),
 first_attempt_at timestamptz, sent_at timestamptz, provider_id text, last_error text
);
alter table arcade_private.trivia_weekly_recaps enable row level security;
revoke all on arcade_private.trivia_weekly_recaps from public,anon,authenticated;
grant select,update on arcade_private.trivia_weekly_recaps to service_role;

-- Ranking by official correct answers only; ties are competition ranks (1,1,3).
-- Attendance means an actual timely submission, not starting and timing out.
-- Active streak is frozen as of the final Monday, including correct days before this week.
create function arcade_private.trivia_weekly_summary(p_start date,p_closed_before date default (now() at time zone 'America/New_York')::date) returns jsonb
language sql stable security invoker set search_path='' as $$
 with eligible as (
   select p_start as start_day,p_start+6 as end_day
   where p_start>=date '2026-12-22' and extract(isodow from p_start)=2
     and p_start+6<p_closed_before
     and (select count(*) from arcade_private.trivia_days where day between p_start and p_start+6)=7
 ), totals as (
   select a.player_id,count(*) filter(where a.correct is true)::integer as correct,
     count(*) filter(where a.selected is not null and a.correct is not null and a.answered_at<a.deadline)::integer as participation
   from arcade_private.trivia_attempts a cross join eligible e
   where a.day between e.start_day and e.end_day group by a.player_id
 ), streak_days as (
   select a.player_id,a.day+((row_number() over(partition by a.player_id order by a.day desc))-1)::integer as run_end
   from arcade_private.trivia_attempts a cross join eligible e
   join totals t on t.participation>0
   where a.player_id=t.player_id and a.correct is true and a.day<=e.end_day
 ), streaks as (
   select player_id,count(*)::integer as active_streak from streak_days cross join eligible
   where run_end=end_day group by player_id
 ), ranked as (
   select p.iscored_handle as player,t.correct,t.participation,coalesce(s.active_streak,0) as active_streak,
     rank() over(order by t.correct desc)::integer as rank
   from totals t join arcade_private.player_pass_players p on p.id=t.player_id
   left join streaks s on s.player_id=t.player_id where t.participation>0
 )
 select jsonb_build_object('week_start',e.start_day,'week_end',e.end_day,'players',
   coalesce((select jsonb_agg(to_jsonb(r) order by r.rank,r.player) from ranked r),'[]'::jsonb))
 from eligible e where exists(select 1 from ranked)
$$;
revoke all on function arcade_private.trivia_weekly_summary(date,date) from public,anon,authenticated,service_role;

-- Core leaderboard Edge Function first verifies JWT and Player Pass through the
-- existing leaderboard RPC; only then can it use this service-only projection.
create function public.arcade_trivia_latest_weekly_recap() returns jsonb
language sql stable security invoker set search_path='' as $$
 select recap from arcade_private.trivia_weekly_recaps order by week_start desc limit 1
$$;
revoke all on function public.arcade_trivia_latest_weekly_recap() from public,anon,authenticated;
grant execute on function public.arcade_trivia_latest_weekly_recap() to service_role;

-- Scheduler gate: UTC cron checks hourly, local-date gating handles daylight saving.
-- Tuesday at 9 AM Eastern; catch up only through Thursday, never replay older weeks.
create function arcade_private.trivia_weekly_tick(p_dispatch boolean default true) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 local_now timestamp:=now() at time zone 'America/New_York';
 today date:=local_now::date;
 tue date:=today-((extract(isodow from today)::integer+5)%7);
 w date:=tue-7;
 payload jsonb;
 a arcade_private.trivia_weekly_recaps%rowtype;
 token text;
begin
 if not exists(select 1 from arcade_private.trivia_config where singleton and enabled) then
   return jsonb_build_object('status','disabled'); end if;
 if p_dispatch then
   update arcade_private.trivia_weekly_recaps set status='needs_review',token_hash=null,token_expires_at=null,last_error='Weekly delivery window expired'
   where status in ('pending','dispatching') and (week_start+9<today or (week_start+9=today and extract(hour from local_now)>21));
 end if;
 if tue<date '2026-12-29' or today>tue+2 or extract(hour from local_now) not between 9 and 21 then
   return jsonb_build_object('status','outside_window'); end if;
 payload:=arcade_private.trivia_weekly_summary(w);
 if payload is null then return jsonb_build_object('status','incomplete_week'); end if;
 if not p_dispatch then return jsonb_build_object('status','ready','week_start',w); end if;
 insert into arcade_private.trivia_weekly_recaps(week_start,recap) values(w,payload) on conflict do nothing;
 select * into a from arcade_private.trivia_weekly_recaps where week_start=w for update;
 if a.status in ('sent','needs_review') then return jsonb_build_object('status',a.status,'week_start',w); end if;
 if a.next_attempt_at>now() then return jsonb_build_object('status','waiting','week_start',w); end if;
 token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 update arcade_private.trivia_weekly_recaps set status='dispatching',
   token_hash=encode(extensions.digest(token,'sha256'),'hex'),token_expires_at=now()+interval '5 minutes',
   next_attempt_at=now()+interval '1 hour' where week_start=w;
 perform net.http_post(url:='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/trivia-weekly-worker',
   headers:=jsonb_build_object('Content-Type','application/json','x-trivia-weekly-token',token),
   body:='{}'::jsonb,timeout_milliseconds:=30000);
 return jsonb_build_object('status','queued','week_start',w);
end $$;
revoke all on function arcade_private.trivia_weekly_tick(boolean) from public,anon,authenticated,service_role;

grant select (subscription_id,device_id,revoked_at) on arcade_private.player_push_subscriptions to service_role;
create function public.arcade_trivia_weekly_claim(p_token text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a arcade_private.trivia_weekly_recaps%rowtype; targets text[];
begin
 if p_token is null or p_token!~'^[0-9a-f]{64}$' then return null; end if;
 select * into a from arcade_private.trivia_weekly_recaps
 where token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
 and status='dispatching' and token_expires_at>now() for update;
 if not found then return null; end if;
 update arcade_private.trivia_weekly_recaps set token_hash=null,token_expires_at=null where id=a.id;
 if not exists(select 1 from arcade_private.trivia_config where singleton and enabled) then
   update arcade_private.trivia_weekly_recaps set status='pending' where id=a.id;return null;end if;
 select array_agg(distinct s.subscription_id order by s.subscription_id)
 into targets from arcade_private.player_pass_players p
 join arcade_private.player_pass_devices d on d.player_id=p.id and d.auth_user_id is not null and d.revoked_at is null
 join arcade_private.player_push_subscriptions s on s.device_id=d.id and s.revoked_at is null;
 if coalesce(cardinality(targets),0)=0 then
   update arcade_private.trivia_weekly_recaps set status='pending',last_error='No verified push targets' where id=a.id;return null;end if;
 update arcade_private.trivia_weekly_recaps set attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),last_error=null
 where id=a.id returning * into a;
 return jsonb_build_object('id',a.id,'attempt',a.attempts,'recap',a.recap,'targets',to_jsonb(targets));
end $$;
revoke all on function public.arcade_trivia_weekly_claim(text) from public,anon,authenticated;
grant execute on function public.arcade_trivia_weekly_claim(text) to service_role;

create function public.arcade_trivia_weekly_finish(p_id uuid,p_attempt integer,p_status text,p_provider_id text default null) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if p_status is null or p_status not in ('sent','pending') or (p_status='sent' and
    (p_provider_id is null or length(p_provider_id) not between 1 and 100)) then return false; end if;
 update arcade_private.trivia_weekly_recaps set status=p_status,
 sent_at=case when p_status='sent' then now() else null end,
 provider_id=case when p_status='sent' then p_provider_id else null end,
 last_error=case when p_status='pending' then 'Provider acceptance not confirmed; retry scheduled' else null end
 where id=p_id and attempts=p_attempt and status='dispatching' and token_hash is null;
 return found;
end $$;
revoke all on function public.arcade_trivia_weekly_finish(uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.arcade_trivia_weekly_finish(uuid,integer,text,text) to service_role;
