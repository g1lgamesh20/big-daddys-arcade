-- GitHub write token is held exclusively in an Edge Function environment secret.
-- This database only reserves tightly scoped, short-lived, single-use requests.
create table arcade_private.score_watchdog_recovery (
 singleton boolean primary key default true check (singleton),
 enabled boolean not null default false,
 status text not null default 'disabled' check(status in ('disabled','queued','claimed','verified_read','credential_missing','auth_error','api_error','network_error','skipped_fresh','invalid_heartbeat','accepted','unconfirmed','cancelled')),
 mode text check(mode in ('verify','dispatch')),
 nonce_hash bytea,
 requested_at timestamptz,
 claimed_at timestamptz,
 finished_at timestamptz,
 last_dispatch_requested_at timestamptz,
 last_accepted_at timestamptz,
 last_http_status int
);
alter table arcade_private.score_watchdog_recovery enable row level security;
revoke all on arcade_private.score_watchdog_recovery from public,anon,authenticated;
grant select,update on arcade_private.score_watchdog_recovery to service_role;
grant select on arcade_private.score_watchdog_state to service_role;
insert into arcade_private.score_watchdog_recovery(singleton) values(true);

create function arcade_private.queue_score_recovery(request_mode text)
returns boolean language plpgsql set search_path='' as $f$
declare s arcade_private.score_watchdog_recovery%rowtype; h arcade_private.score_watchdog_state%rowtype; t timestamptz:=clock_timestamp(); nonce text;
begin
 if request_mode is null or request_mode not in ('verify','dispatch') then return false; end if;
 select * into s from arcade_private.score_watchdog_recovery where singleton for update;
 if s.status in ('queued','claimed') then
  if t-s.requested_at <= interval '5 minutes' then return false; end if;
  update arcade_private.score_watchdog_recovery set status='unconfirmed',nonce_hash=null,finished_at=t where singleton;
 end if;
 if request_mode='dispatch' then
  select * into h from arcade_private.score_watchdog_state where singleton;
  if not s.enabled or h.status<>'stale' or h.last_checked_at is null or t-h.last_checked_at>interval '15 minutes'
    or h.heartbeat_at is null or t-h.heartbeat_at<=interval '45 minutes'
    or (s.last_dispatch_requested_at is not null and t-s.last_dispatch_requested_at<interval '30 minutes') then return false; end if;
 end if;
 nonce:=gen_random_uuid()::text||gen_random_uuid()::text;
 update arcade_private.score_watchdog_recovery set status='queued',mode=request_mode,nonce_hash=sha256(convert_to(nonce,'UTF8')),requested_at=t,claimed_at=null,finished_at=null,last_http_status=null,
 last_dispatch_requested_at=case when request_mode='dispatch' then t else last_dispatch_requested_at end where singleton;
 perform net.http_post(url:='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/arcade-watchdog-recovery',body:=jsonb_build_object('nonce',nonce),
 headers:=jsonb_build_object('Content-Type','application/json'),timeout_milliseconds:=25000);
 return true;
end;
$f$;
revoke all on function arcade_private.queue_score_recovery(text) from public,anon,authenticated,service_role;

create function public.arcade_watchdog_claim(request_nonce text)
returns jsonb language plpgsql set search_path='' as $f$
declare s arcade_private.score_watchdog_recovery%rowtype; h arcade_private.score_watchdog_state%rowtype; t timestamptz:=clock_timestamp();
begin
 if request_nonce is null or length(request_nonce)<>72 then return null; end if;
 select * into s from arcade_private.score_watchdog_recovery where singleton for update;
 if s.status<>'queued' or s.nonce_hash is distinct from sha256(convert_to(request_nonce,'UTF8')) or t-s.requested_at>interval '2 minutes' then return null; end if;
 if s.mode='dispatch' then
  select * into h from arcade_private.score_watchdog_state where singleton;
  if not s.enabled or h.status<>'stale' or h.last_checked_at is null or t-h.last_checked_at>interval '15 minutes'
   or h.heartbeat_at is null or t-h.heartbeat_at<=interval '45 minutes' then
   update arcade_private.score_watchdog_recovery set status='cancelled',nonce_hash=null,finished_at=t where singleton;
   return null;
  end if;
 end if;
 update arcade_private.score_watchdog_recovery set status='claimed',claimed_at=t where singleton;
 return jsonb_build_object('mode',s.mode,'heartbeat_at',(select heartbeat_at from arcade_private.score_watchdog_state where singleton));
end;
$f$;
revoke all on function public.arcade_watchdog_claim(text) from public,anon,authenticated;
grant execute on function public.arcade_watchdog_claim(text) to service_role;

create function public.arcade_watchdog_finish(request_nonce text, outcome text, http_status int)
returns boolean language plpgsql set search_path='' as $f$
declare t timestamptz:=clock_timestamp();
begin
 if request_nonce is null or length(request_nonce)<>72 or outcome not in ('verified_read','credential_missing','auth_error','api_error','network_error','skipped_fresh','invalid_heartbeat','accepted','cancelled') then return false; end if;
 update arcade_private.score_watchdog_recovery set status=outcome,nonce_hash=null,finished_at=t,last_http_status=http_status,
 last_accepted_at=case when outcome='accepted' then t else last_accepted_at end
 where singleton and status='claimed' and nonce_hash=sha256(convert_to(request_nonce,'UTF8'))
 and t-claimed_at<=interval '5 minutes'
 and (outcome<>'accepted' or (mode='dispatch' and http_status in (200,204)))
 and (outcome<>'verified_read' or (mode='verify' and http_status=200));
 return found;
end;
$f$;
revoke all on function public.arcade_watchdog_finish(text,text,int) from public,anon,authenticated;
grant execute on function public.arcade_watchdog_finish(text,text,int) to service_role;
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
 'score_watchdog',(select jsonb_build_object('last_attempt_at',last_attempt_at,'last_checked_at',last_checked_at,'heartbeat_at',heartbeat_at,'status',status,'last_http_status',last_http_status,'pending',request_id is not null,'recovery_enabled',coalesce((select enabled from arcade_private.score_watchdog_recovery where singleton),false),'recovery_status',(select status from arcade_private.score_watchdog_recovery where singleton),'recovery_last_attempt_at',(select last_dispatch_requested_at from arcade_private.score_watchdog_recovery where singleton),'recovery_last_accepted_at',(select last_accepted_at from arcade_private.score_watchdog_recovery where singleton),'recovery_last_http_status',(select last_http_status from arcade_private.score_watchdog_recovery where singleton)) from arcade_private.score_watchdog_state where singleton),
 'jobs',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select j.jobname,j.active,j.schedule,r.status,r.start_time from cron.job j left join lateral (select status,start_time from cron.job_run_details r where r.jobid=j.jobid order by start_time desc limit 1) r on true where j.jobname in ('arcade-duel-completion-every-minute','arcade-personal-award-scan-request','arcade-personal-award-scan-reconcile')) x),
 'duels',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select d.challenger_name,e.opponent_name,d.game_name,d.status,d.response_deadline,d.score_deadline,e.challenger_locked_in,e.opponent_locked_in,e.live_scores_checked_at from public.arcade_duels d left join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type=case when d.status='pending' then 'issued' else 'accepted' end where d.status in ('pending','accepted','awaiting_scores') order by d.score_deadline limit 100)x),
 'personal_push',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from arcade_private.personal_push_outbox group by status)x),
 'active_subscriptions',(select count(*) from arcade_private.player_push_subscriptions where revoked_at is null),
 'invite_delivery',(select jsonb_build_object('recorded',count(*) filter(where delivered_at is not null),'claimed_unconfirmed',count(*) filter(where delivered_at is null and claimed_at is not null),'unclaimed',count(*) filter(where delivered_at is null and claimed_at is null)) from public.arcade_duel_notification_outbox)
 );
end;$function$;

select cron.schedule('arcade-independent-score-recovery','*/2 * * * *','select arcade_private.queue_score_recovery(''dispatch'');');
