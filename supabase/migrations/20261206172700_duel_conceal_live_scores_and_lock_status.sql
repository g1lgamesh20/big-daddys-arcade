alter table public.arcade_duel_public_events add column challenger_locked_in boolean not null default false, add column opponent_locked_in boolean not null default false;
update public.arcade_duel_public_events set challenger_locked_in=challenger_live_score is not null,opponent_locked_in=opponent_live_score is not null,challenger_live_score=null,opponent_live_score=null;
-- Compatibility with an in-flight/older worker: transform its live-score writes before storage.
create function arcade_private.duel_conceal_live_scores() returns trigger language plpgsql set search_path='' as $$
begin
 new.challenger_locked_in := new.challenger_live_score is not null;
 new.opponent_locked_in := new.opponent_live_score is not null;
 new.challenger_live_score := null;new.opponent_live_score := null;
 return new;
end; $$;
revoke all on function arcade_private.duel_conceal_live_scores() from public,anon,authenticated;
create trigger duel_conceal_live_scores before update of challenger_live_score,opponent_live_score on public.arcade_duel_public_events for each row execute function arcade_private.duel_conceal_live_scores();
alter table public.arcade_duel_public_events add constraint duel_live_scores_concealed check(challenger_live_score is null and opponent_live_score is null);
grant select(challenger_locked_in,opponent_locked_in),update(challenger_locked_in,opponent_locked_in) on public.arcade_duel_public_events to service_role;
CREATE OR REPLACE FUNCTION public.arcade_duel_claim_progress(p_duel_id uuid, p_side text, p_submitted_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare recipient uuid;
begin
 if p_side is null or p_side not in ('challenger','opponent') or p_submitted_at is null or p_submitted_at < '2026-12-06T17:04:01Z'::timestamptz or p_submitted_at > now() then return null; end if;
 insert into arcade_private.duel_progress_push(duel_id,recipient_player_id,submitted_side)
 select d.id,case when p_side='challenger' then d.opponent_player_id else d.challenger_player_id end,p_side
 from public.arcade_duels d join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type='accepted'
 where d.id=p_duel_id and d.status='accepted' and now()<d.score_deadline and p_submitted_at>=d.created_at and p_submitted_at<d.score_deadline
 and ((p_side='challenger' and e.challenger_locked_in and not e.opponent_locked_in) or (p_side='opponent' and e.opponent_locked_in and not e.challenger_locked_in))
 on conflict(duel_id) do nothing returning recipient_player_id into recipient;
 return recipient;
end; $function$
;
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
 'jobs',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select j.jobname,j.active,j.schedule,r.status,r.start_time from cron.job j left join lateral (select status,start_time from cron.job_run_details r where r.jobid=j.jobid order by start_time desc limit 1) r on true where j.jobname in ('arcade-duel-completion-every-minute','arcade-personal-award-scan-request','arcade-personal-award-scan-reconcile')) x),
 'duels',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select d.challenger_name,e.opponent_name,d.game_name,d.status,d.response_deadline,d.score_deadline,e.challenger_locked_in,e.opponent_locked_in,e.live_scores_checked_at from public.arcade_duels d left join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type=case when d.status='pending' then 'issued' else 'accepted' end where d.status in ('pending','accepted','awaiting_scores') order by d.score_deadline limit 100)x),
 'personal_push',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from arcade_private.personal_push_outbox group by status)x),
 'active_subscriptions',(select count(*) from arcade_private.player_push_subscriptions where revoked_at is null),
 'invite_delivery',(select jsonb_build_object('recorded',count(*) filter(where delivered_at is not null),'claimed_unconfirmed',count(*) filter(where delivered_at is null and claimed_at is not null),'unclaimed',count(*) filter(where delivered_at is null and claimed_at is null)) from public.arcade_duel_notification_outbox)
 );
end;$function$
;