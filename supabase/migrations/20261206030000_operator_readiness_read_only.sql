create or replace function public.arcade_operator_readiness()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.arcade_operator_is_active_admin(auth.uid()) then
  raise exception 'Operator required' using errcode='42501';
 end if;
 return jsonb_build_object(
 'checked_at',now(),
 'jobs',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select j.jobname,j.active,j.schedule,r.status,r.start_time from cron.job j left join lateral (select status,start_time from cron.job_run_details r where r.jobid=j.jobid order by start_time desc limit 1) r on true where j.jobname in ('arcade-duel-completion-every-minute','arcade-personal-award-scan-request','arcade-personal-award-scan-reconcile')) x),
 'duels',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select d.challenger_name,e.opponent_name,d.game_name,d.status,d.response_deadline,d.score_deadline,e.challenger_live_score,e.opponent_live_score,e.live_scores_checked_at from public.arcade_duels d left join public.arcade_duel_public_events e on e.duel_id=d.id and e.event_type=case when d.status='pending' then 'issued' else 'accepted' end where d.status in ('pending','accepted','awaiting_scores') order by d.score_deadline limit 100)x),
 'personal_push',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from arcade_private.personal_push_outbox group by status)x),
 'active_subscriptions',(select count(*) from arcade_private.player_push_subscriptions where revoked_at is null),
 'invite_delivery',(select jsonb_build_object('recorded',count(*) filter(where delivered_at is not null),'claimed_unconfirmed',count(*) filter(where delivered_at is null and claimed_at is not null),'unclaimed',count(*) filter(where delivered_at is null and claimed_at is null)) from public.arcade_duel_notification_outbox)
 );
end;$$;
revoke all on function public.arcade_operator_readiness() from public,anon,authenticated;
grant execute on function public.arcade_operator_readiness() to authenticated;