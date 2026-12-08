CREATE OR REPLACE FUNCTION public.arcade_duel_create(p_opponent_id uuid, p_game_id bigint, p_oath_accepted boolean, p_request_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_player uuid;
declare v_handle text;
declare v_game text;
declare v_enabled boolean;
declare v_limit integer;
declare v_open integer;
declare v_today date;
declare v_days integer;
declare v_thursday date;
declare v_response timestamptz;
declare v_score timestamptz;
declare v_existing public.arcade_duels%rowtype;
declare v_id uuid;
begin
 if p_opponent_id is null or p_game_id is null or p_game_id<=0
    or p_request_key is null or p_oath_accepted is distinct from true then
  return jsonb_build_object('ok',false,'reason','invalid-request');
 end if;
 select d.player_id,p.iscored_handle into v_player,v_handle
 from arcade_private.player_pass_devices d
 join arcade_private.player_pass_players p on p.id=d.player_id
 where d.auth_user_id=(select auth.uid()) and d.revoked_at is null
 order by d.activated_at desc limit 1;
 if v_player is null then
  raise exception 'active Player Pass required' using errcode='42501';
 end if;
 if v_player=p_opponent_id then
  return jsonb_build_object('ok',false,'reason','self-challenge');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_player::text,711));
 select * into v_existing from public.arcade_duels c
 where c.challenger_player_id=v_player and c.request_key=p_request_key;
 if found then
  if v_existing.opponent_player_id=p_opponent_id and v_existing.game_id=p_game_id then
   return jsonb_build_object('ok',true,'id',v_existing.id,'replayed',true);
  end if;
  return jsonb_build_object('ok',false,'reason','request-key-conflict');
 end if;
 select enabled,max_open_per_challenger into v_enabled,v_limit
 from public.arcade_duel_issuance_config where singleton=true;
 if v_enabled is distinct from true then
  return jsonb_build_object('ok',false,'reason','issuance-disabled');
 end if;
 if not exists(
  select 1 from arcade_private.player_pass_devices d
  join arcade_private.player_pass_players p on p.id=d.player_id
  where d.player_id=p_opponent_id and d.revoked_at is null
    and p.iscored_handle<>v_handle
 ) then return jsonb_build_object('ok',false,'reason','opponent-inactive'); end if;
 select g.game_name into v_game from public.arcade_duel_game_catalog g
 where g.game_id=p_game_id and g.eligible is true;
 if v_game is null then
  return jsonb_build_object('ok',false,'reason','game-ineligible');
 end if;
 select count(*) into v_open from public.arcade_duels c
 where c.challenger_player_id=v_player
  and c.status in ('pending','accepted','awaiting_scores')
  and c.score_deadline>now();
 if v_open>=v_limit then
  return jsonb_build_object('ok',false,'reason','open-duel-limit');
 end if;
 v_today=(now() at time zone 'America/New_York')::date;
 v_days=(4-extract(isodow from v_today)::integer+7)%7;
 if v_days=0 then v_days:=7; end if;
 v_thursday=v_today+v_days;
 v_response=(v_thursday+time '23:00') at time zone 'America/New_York';
 -- End of target Thursday = Friday 00:00 ET, exclusive.
 v_score=((v_thursday+1)::timestamp) at time zone 'America/New_York';
 insert into public.arcade_duels(challenger_player_id,opponent_player_id,
  challenger_name,game_id,game_name,target_thursday,
  response_deadline,score_deadline,request_key)
 values(v_player,p_opponent_id,v_handle,p_game_id,v_game,v_thursday,
  v_response,v_score,p_request_key)
 returning id into v_id;
 insert into public.arcade_duel_notification_outbox(
  event_key,duel_id,recipient_player_id,event_type)
 values('duel-invitation:'||v_id::text,v_id,p_opponent_id,'duel-invitation');
 return jsonb_build_object('ok',true,'id',v_id);
end;
$function$
;
CREATE OR REPLACE VIEW arcade_private.duel_badge_history AS  WITH completed AS (
         SELECT d.id AS duel_id,
            d.challenger_player_id,
            d.opponent_player_id,
            e_1.occurred_at,
            e_1.challenger_score,
            e_1.opponent_score,
            e_1.resolution_type,
            e_1.result_detail,
            d.game_name
           FROM arcade_duels d
             JOIN arcade_duel_public_events e_1 ON e_1.duel_id = d.id AND e_1.event_type = 'completed'::text
          WHERE d.status = 'resolved'::text AND (e_1.resolution_type = 'played'::text AND e_1.challenger_score IS NOT NULL AND e_1.opponent_score IS NOT NULL OR (e_1.resolution_type = ANY (ARRAY['challenger_no_show'::text, 'opponent_no_show'::text, 'double_no_show'::text])) AND (EXISTS ( SELECT 1
                   FROM arcade_private.duel_cutoff_reviews r
                  WHERE r.duel_id = d.id AND r.resolution_type = e_1.resolution_type)))
        ), participation AS (
         SELECT c.duel_id,
            c.challenger_player_id,
            c.opponent_player_id,
            c.occurred_at,
            c.challenger_score,
            c.opponent_score,
            c.resolution_type,
            c.result_detail,
            c.game_name,
            v.player_id,
            v.opponent_id,
            v.score,
            v.other_score
           FROM completed c
             CROSS JOIN LATERAL ( VALUES (c.challenger_player_id,c.opponent_player_id,c.challenger_score,c.opponent_score), (c.opponent_player_id,c.challenger_player_id,c.opponent_score,c.challenger_score)) v(player_id, opponent_id, score, other_score)
        ), chickens AS (
         SELECT d.id AS duel_id,
            d.opponent_player_id AS player_id,
            d.challenger_player_id AS opponent_id,
            d.game_name,
            LEAST(COALESCE(d.responded_at,'infinity'::timestamptz), c.deadline) AS occurred_at,
            'chicken'::text AS badge,
            CASE WHEN d.response_deadline=(d.target_thursday+time '23:00') at time zone 'America/New_York'
              THEN 'Challenge declined or unanswered by Thursday at 11 PM.' ELSE 'Challenge declined or unanswered for 24 hours.' END::text AS result_detail
           FROM public.arcade_duels d
             CROSS JOIN arcade_private.duel_badge_policy policy
             CROSS JOIN LATERAL (SELECT CASE
               WHEN d.response_deadline=(d.target_thursday+time '23:00') at time zone 'America/New_York' THEN d.response_deadline
               WHEN (d.response_deadline=d.created_at+interval '24 hours' OR extract(isodow from d.created_at at time zone 'America/New_York') between 1 and 3)
                 AND d.created_at+interval '24 hours'<=d.response_deadline THEN d.created_at+interval '24 hours'
               ELSE 'infinity'::timestamptz END AS deadline) c
          WHERE d.created_at>=policy.starts_at AND
            (d.status='declined' OR ((d.responded_at IS NULL OR d.responded_at>=c.deadline)
             AND d.status IN ('pending','accepted','awaiting_scores','resolved','expired')))
        ), earned AS (
         SELECT participation.duel_id,
            participation.player_id,
            participation.opponent_id,
            participation.game_name,
            participation.occurred_at,
                CASE
                    WHEN participation.score IS NULL THEN 'ghost'::text
                    WHEN participation.other_score IS NULL OR participation.score > participation.other_score THEN 'gladiator'::text
                    WHEN participation.score < participation.other_score THEN 'warrior'::text
                    ELSE NULL::text
                END AS badge,
            participation.result_detail
           FROM participation
        UNION ALL
         SELECT chickens.duel_id,
            chickens.player_id,
            chickens.opponent_id,
            chickens.game_name,
            chickens.occurred_at,
            chickens.badge,
            chickens.result_detail
           FROM chickens
        )
 SELECT duel_id,
    player_id,
    opponent_id,
    game_name,
    occurred_at,
    badge,
    result_detail,
    (((occurred_at AT TIME ZONE 'America/New_York'::text) + '3 mons'::interval) AT TIME ZONE 'America/New_York'::text) AS expires_at,
    ( SELECT min(p.occurred_at) AS min
           FROM participation p
          WHERE p.player_id = e.player_id AND p.score IS NOT NULL AND (p.duel_id <> e.duel_id OR e.badge = 'chicken'::text) AND p.occurred_at > e.occurred_at) AS cleared_at
   FROM earned e
  WHERE badge IS NOT NULL AND occurred_at <= now();
;
ALTER TABLE arcade_private.duel_countdown_push DROP CONSTRAINT duel_countdown_push_stage_check;
ALTER TABLE arcade_private.duel_countdown_push ADD CONSTRAINT duel_countdown_push_stage_check CHECK (stage IN (1080,360,180,60,30,15,5,2,0,11080,10360,10180,10060,10030,10015,10005,10002,10000) OR stage BETWEEN 20001 AND 20007);
CREATE OR REPLACE FUNCTION arcade_private.duel_thursday_reminder_stage(p_created timestamptz,p_deadline timestamptz,p_now timestamptz)
RETURNS integer LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT CASE
 WHEN (p_now AT TIME ZONE 'America/New_York')::time >= time '23:01' OR (p_now AT TIME ZONE 'America/New_York')::time < time '08:00' THEN NULL
 WHEN p_now>=p_deadline THEN CASE WHEN p_now<p_deadline+interval '24 hours' THEN 10000 END
 WHEN p_deadline-p_now<=interval '24 hours' THEN
  10000+(SELECT min(s) FROM unnest(array[1080,360,180,60,30,15,5,2]) s WHERE p_deadline-p_now<=make_interval(mins=>s))
 WHEN (p_now AT TIME ZONE 'America/New_York')::date>(p_created AT TIME ZONE 'America/New_York')::date
  AND (p_now AT TIME ZONE 'America/New_York')::time >=time '09:00'
  AND (p_now AT TIME ZONE 'America/New_York')::time <time '10:00'
 THEN 20000+((p_deadline AT TIME ZONE 'America/New_York')::date-(p_now AT TIME ZONE 'America/New_York')::date)
 END
$fn$;
REVOKE ALL ON FUNCTION arcade_private.duel_thursday_reminder_stage(timestamptz,timestamptz,timestamptz) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.arcade_duel_claim_countdown()
RETURNS TABLE(duel_id uuid,stage integer,recipient uuid,challenger text,game text,deadline timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $fn$
 WITH due AS (
 SELECT d.id,d.opponent_player_id,d.challenger_name,d.game_name,d.response_deadline,
 arcade_private.duel_thursday_reminder_stage(d.created_at,d.response_deadline,now()) AS stage
 FROM public.arcade_duels d
 WHERE d.status IN ('pending','expired') AND d.responded_at IS NULL
 AND d.response_deadline=(d.target_thursday+time '23:00') AT TIME ZONE 'America/New_York'
 AND d.response_deadline>now()-interval '24 hours'
 ), eligible AS (
 SELECT d.* FROM due d WHERE d.stage IS NOT NULL
 AND (d.stage<>10000 OR EXISTS(SELECT 1 FROM arcade_private.duel_badge_history b
 WHERE b.duel_id=d.id AND b.player_id=d.opponent_player_id AND b.badge='chicken'
 AND NOT EXISTS(SELECT 1 FROM arcade_private.duel_badge_revocations r WHERE r.duel_id=b.duel_id AND r.player_id=b.player_id AND r.badge=b.badge)))
 ), claimed AS (
 INSERT INTO arcade_private.duel_countdown_push(duel_id,stage) SELECT e.id,e.stage FROM eligible e ON CONFLICT DO NOTHING RETURNING duel_id,stage
 ) SELECT e.id,e.stage,e.opponent_player_id,e.challenger_name,e.game_name,e.response_deadline FROM eligible e JOIN claimed c ON c.duel_id=e.id AND c.stage=e.stage
$fn$;
CREATE OR REPLACE FUNCTION public.arcade_duel_countdown_still_due(p_duel uuid,p_stage integer)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
 SELECT exists(SELECT 1 FROM public.arcade_duels d JOIN arcade_private.duel_countdown_push c ON c.duel_id=d.id AND c.stage=p_stage AND c.status='claimed'
 WHERE d.id=p_duel AND d.status IN ('pending','expired') AND d.responded_at IS NULL
 AND d.response_deadline=(d.target_thursday+time '23:00') AT TIME ZONE 'America/New_York'
 AND arcade_private.duel_thursday_reminder_stage(d.created_at,d.response_deadline,now())=p_stage
 AND (p_stage=10000 OR d.status='pending'))
$fn$;
UPDATE public.arcade_duels SET response_deadline=(target_thursday+time '23:00') AT TIME ZONE 'America/New_York' WHERE status='pending' AND responded_at IS NULL AND score_deadline>now();
SELECT cron.alter_job((SELECT jobid FROM cron.job WHERE jobname='arcade-duel-completion-every-minute'),command:=$cron$
 select arcade_private.invoke_duel_completion(false)
 where exists(select 1 from public.arcade_duels where status in ('accepted','awaiting_scores'))
 or exists(select 1 from public.arcade_duels d where d.status in ('pending','expired') and d.responded_at is null and d.response_deadline=(d.target_thursday+time '23:00') at time zone 'America/New_York' and arcade_private.duel_thursday_reminder_stage(d.created_at,d.response_deadline,now()) is not null and not exists(select 1 from arcade_private.duel_countdown_push c where c.duel_id=d.id and c.stage=arcade_private.duel_thursday_reminder_stage(d.created_at,d.response_deadline,now())))
 or exists(select 1 from public.arcade_duel_public_events where event_type='completed' and push_delivered_at is null and (push_claimed_at is null or (push_claimed_at < now()-interval '5 minutes' and occurred_at > now()-interval '24 hours')));
$cron$);