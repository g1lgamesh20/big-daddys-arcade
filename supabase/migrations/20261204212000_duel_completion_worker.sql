-- Production configuration deployed and verified 2026-12-04.
-- Apply to an environment with the existing Duel schema and Vault.
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;
do $$ begin
 if not exists(select 1 from vault.secrets where name='arcade_duel_completion_worker') then
   perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'arcade_duel_completion_worker','Dedicated private Duel completion scheduler credential');
 end if;
end $$;

revoke all on table net.http_request_queue from public,anon,authenticated;
revoke all on table net._http_response from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.arcade_duel_operator_evidence_identity(p_duel_id uuid, p_operator_id uuid)
 RETURNS TABLE(challenger_name text, opponent_handle text, game_id bigint, created_at timestamp with time zone, score_deadline timestamp with time zone, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_operator_id is null
    or not public.arcade_operator_is_active_admin(p_operator_id) then
    raise exception 'Operator required' using errcode = '42501';
  end if;
  return query
    select d.challenger_name::text, p.iscored_handle::text,
           d.game_id::bigint, d.created_at, d.score_deadline, d.status::text
    from public.arcade_duels d
    join arcade_private.player_pass_players p on p.id = d.opponent_player_id
    where d.id = p_duel_id;
end;
$function$
;
revoke all on function public.arcade_duel_operator_evidence_identity(uuid,uuid) from public,anon,authenticated;
grant execute on function public.arcade_duel_operator_evidence_identity(uuid,uuid) to service_role;
CREATE OR REPLACE FUNCTION public.arcade_duel_finalize_verified(p_duel_id uuid, p_challenger_score bigint, p_opponent_score bigint, p_operator_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d public.arcade_duels%rowtype;opp text;winner text;detail text;
begin
 if p_operator_id is null or not public.arcade_operator_is_active_admin(p_operator_id) then raise exception 'Operator required' using errcode='42501';end if;
 if p_challenger_score is null or p_opponent_score is null or p_challenger_score<0 or p_opponent_score<0 then return jsonb_build_object('ok',false,'reason','invalid-scores');end if;
 select * into d from public.arcade_duels where id=p_duel_id for update;
 if not found or d.status<>'accepted' then return jsonb_build_object('ok',false,'reason','not-accepted');end if;
 -- The deadline limits submissions; both verified scores can end the Duel early.
 select iscored_handle into opp from arcade_private.player_pass_players where id=d.opponent_player_id;
 if opp is null then return jsonb_build_object('ok',false,'reason','missing-player');end if;
 winner:=case when p_challenger_score>p_opponent_score then d.challenger_name when p_opponent_score>p_challenger_score then opp else null end;
 detail:=case when winner is null then 'IT IS A TIE!' else winner||' WINS THE DUEL!' end||' '||d.challenger_name||' '||to_char(p_challenger_score,'FM999,999,999,999,999')||' — '||opp||' '||to_char(p_opponent_score,'FM999,999,999,999,999')||' • '||d.game_name;
 insert into public.arcade_duel_public_events(event_key,duel_id,event_type,challenger_name,opponent_name,game_name,winner_name,result_detail,challenger_score,opponent_score)
 values('duel-public:'||d.id::text||':completed',d.id,'completed',d.challenger_name,opp,d.game_name,winner,detail,p_challenger_score,p_opponent_score)
 on conflict(duel_id,event_type) do nothing;
 update public.arcade_duels set status='resolved' where id=d.id;
 return jsonb_build_object('ok',true,'winner',winner,'detail',detail);
end $function$
;
revoke all on function public.arcade_duel_finalize_verified(uuid,bigint,bigint,uuid) from public,anon,authenticated;
grant execute on function public.arcade_duel_finalize_verified(uuid,bigint,bigint,uuid) to service_role;
grant select(id,status,challenger_name,game_id,game_name,created_at,score_deadline,opponent_player_id) on public.arcade_duels to service_role;
grant select(event_key,event_type,duel_id,challenger_name,opponent_name,game_name,challenger_score,opponent_score,winner_name,push_delivered_at,push_claimed_at,occurred_at,push_provider_id) on public.arcade_duel_public_events to service_role;
grant update(push_delivered_at,push_claimed_at,push_provider_id) on public.arcade_duel_public_events to service_role;
-- The long-lived Vault signing key never enters the HTTP queue.
create or replace function public.arcade_duel_worker_authorize(p_token text)
returns boolean language plpgsql security definer set search_path='' as $$
declare payload text; stamp bigint; secret text;
begin
 if p_token is null or p_token !~ '^[0-9]{10}:[0-9a-f]{32}:[01]:[0-9a-f]{64}$' then return false; end if;
 stamp:=split_part(p_token,':',1)::bigint;
 if abs(extract(epoch from clock_timestamp())-stamp)>120 then return false; end if;
 payload:=split_part(p_token,':',1)||':'||split_part(p_token,':',2)||':'||split_part(p_token,':',3);
 select decrypted_secret into secret from vault.decrypted_secrets where name='arcade_duel_completion_worker';
 return coalesce(encode(extensions.hmac(convert_to(payload,'UTF8'),convert_to(secret,'UTF8'),'sha256'),'hex')=split_part(p_token,':',4),false);
end $$;
revoke all on function public.arcade_duel_worker_authorize(text) from public,anon,authenticated;
grant execute on function public.arcade_duel_worker_authorize(text) to service_role;
create or replace function arcade_private.invoke_duel_completion(p_dry_run boolean default true)
returns bigint language plpgsql security invoker set search_path='' as $$
declare request_id bigint; payload text; token text; secret text;
begin
 select decrypted_secret into secret from vault.decrypted_secrets where name='arcade_duel_completion_worker';
 if secret is null then raise exception 'Duel scheduler signing key missing'; end if;
 payload:=floor(extract(epoch from clock_timestamp()))::bigint::text||':'||encode(extensions.gen_random_bytes(16),'hex')||':'||case when p_dry_run then '1' else '0' end;
 token:=payload||':'||encode(extensions.hmac(convert_to(payload,'UTF8'),convert_to(secret,'UTF8'),'sha256'),'hex');
 select net.http_post(url:='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/duel-completion-worker',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),
 body:=jsonb_build_object('dry_run',p_dry_run),timeout_milliseconds:=60000) into request_id;
 return request_id;
end $$;
revoke all on function arcade_private.invoke_duel_completion(boolean) from public,anon,authenticated,service_role;
-- Enable after deploying duel-completion-worker and validating the dry run.
select cron.schedule('arcade-duel-completion-every-minute','* * * * *',$job$
 select arcade_private.invoke_duel_completion(false)
 where exists(select 1 from public.arcade_duels where status='accepted')
 or exists(select 1 from public.arcade_duel_public_events where event_type='completed' and push_delivered_at is null and (push_claimed_at is null or (push_claimed_at < now()-interval '5 minutes' and occurred_at > now()-interval '24 hours')));
$job$);
