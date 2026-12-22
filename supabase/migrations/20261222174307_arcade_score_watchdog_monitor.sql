-- Independent, observation-only score heartbeat monitor. No write credential is used.
create table arcade_private.score_watchdog_state (
 singleton boolean primary key default true check (singleton),
 request_id bigint,
 last_attempt_at timestamptz,
 last_checked_at timestamptz,
 heartbeat_at timestamptz,
 status text not null default 'not_checked' check(status in ('not_checked','fresh','stale','fetch_error','invalid_heartbeat','regressed_heartbeat')),
 last_http_status integer
);
alter table arcade_private.score_watchdog_state enable row level security;
revoke all on arcade_private.score_watchdog_state from public, anon, authenticated;
insert into arcade_private.score_watchdog_state(singleton) values(true);
create function arcade_private.classify_score_heartbeat(payload text, observed_at timestamptz, previous_at timestamptz)
returns table(status text, heartbeat_at timestamptz) language plpgsql immutable set search_path='' as $fn$
declare j jsonb; parsed timestamptz;
begin
 begin
  j := payload::jsonb;
  if j->>'schema_version' is distinct from '1' or j->>'last_success_at' is null or
    (j->>'last_success_at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' then
    return query select 'invalid_heartbeat'::text,previous_at; return;
  end if;
  parsed := (j->>'last_success_at')::timestamptz;
  if not isfinite(parsed) or parsed > observed_at + interval '5 minutes' then
   return query select 'invalid_heartbeat'::text,previous_at; return;
  end if;
 exception when others then
  return query select 'invalid_heartbeat'::text,previous_at; return;
 end;
 if previous_at is not null and parsed < previous_at then
  return query select 'regressed_heartbeat'::text,previous_at; return;
 end if;
 return query select case when observed_at-parsed > interval '35 minutes' then 'stale' else 'fresh' end,parsed;
end;
$fn$;
revoke all on function arcade_private.classify_score_heartbeat(text,timestamptz,timestamptz) from public,anon,authenticated;
create function arcade_private.score_watchdog_tick()
returns void language plpgsql set search_path='' as $fn$
declare s arcade_private.score_watchdog_state%rowtype; resp record; verdict record; t timestamptz:=clock_timestamp(); rid bigint;
begin
 select * into s from arcade_private.score_watchdog_state where singleton for update;
 if s.request_id is not null then
  select status_code,timed_out,error_msg,content into resp from net._http_response where id=s.request_id;
  if found then
   if resp.status_code=200 and not coalesce(resp.timed_out,false) and resp.error_msg is null then
    select * into verdict from arcade_private.classify_score_heartbeat(resp.content,t,s.heartbeat_at);
    update arcade_private.score_watchdog_state set status=verdict.status,heartbeat_at=verdict.heartbeat_at,last_http_status=resp.status_code,last_checked_at=t,request_id=null where singleton;
   else
    update arcade_private.score_watchdog_state set status='fetch_error',last_http_status=resp.status_code,last_checked_at=t,request_id=null where singleton;
   end if;
  elsif t-s.last_attempt_at > interval '4 minutes' then
   update arcade_private.score_watchdog_state set status='fetch_error',last_http_status=null,last_checked_at=t,request_id=null where singleton;
  else return;
  end if;
 end if;
 if s.last_attempt_at is null or t-s.last_attempt_at >= interval '10 minutes' then
  rid:=net.http_get(url:='https://raw.githubusercontent.com/g1lgamesh20/big-daddys-arcade/main/refresh-health.json',params:=jsonb_build_object('watchdog',floor(extract(epoch from t)/600)::text),headers:=jsonb_build_object('Cache-Control','no-cache','User-Agent','BigDaddysArcadeWatchdog/1.0'),timeout_milliseconds:=8000);
  update arcade_private.score_watchdog_state set request_id=rid,last_attempt_at=t where singleton;
 end if;
end;
$fn$;
revoke all on function arcade_private.score_watchdog_tick() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.arcade_operator_readiness()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not public.arcade_operator_is_active_admin(auth.uid()) then
  raise exception 'Operator required' using errcode='42501';
 end if;
 return jsonb_build_object(
 'checked_at',now(),
 'score_watchdog',(select jsonb_build_object('last_attempt_at',last_attempt_at,'last_checked_at',last_checked_at,'heartbeat_at',heartbeat_at,'status',status,'last_http_status',last_http_status,'pending',request_id is not null,'recovery_enabled',false) from arcade_private.score_watchdog_state where singleton),
 'jobs',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select j.jobname,j.active,j.schedule,r.status,r.start_time from cron.job j left join lateral (select status,start_time from cron.job_run_details r where r.jobid=j.jobid order by start_time desc limit 1) r on true where j.jobname in ('arcade-duel-completion-every-minute','arcade-personal-award-scan-request','arcade-personal-award-scan-reconcile')) x),
 'duels',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select d.challenger_name,e.opponent_name,d.game_name,d.status,d.response_deadline,d.score_deadline,e.challenger_locked_in,e.opponent_locked_in,e.live_scores_checked_at from public.arcade_duels d left join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type=case when d.status='pending' then 'issued' else 'accepted' end where d.status in ('pending','accepted','awaiting_scores') order by d.score_deadline limit 100)x),
 'personal_push',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from arcade_private.personal_push_outbox group by status)x),
 'active_subscriptions',(select count(*) from arcade_private.player_push_subscriptions where revoked_at is null),
 'invite_delivery',(select jsonb_build_object('recorded',count(*) filter(where delivered_at is not null),'claimed_unconfirmed',count(*) filter(where delivered_at is null and claimed_at is not null),'unclaimed',count(*) filter(where delivered_at is null and claimed_at is null)) from public.arcade_duel_notification_outbox)
 );
end;$function$;

select cron.schedule('arcade-independent-score-watchdog','*/2 * * * *','select arcade_private.score_watchdog_tick();');
