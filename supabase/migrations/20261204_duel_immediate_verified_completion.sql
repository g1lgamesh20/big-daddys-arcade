create or replace function public.arcade_duel_finalize_verified(p_duel_id uuid,p_challenger_score bigint,p_opponent_score bigint,p_operator_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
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
 update public.arcade_duels set status='completed' where id=d.id;
 return jsonb_build_object('ok',true,'winner',winner,'detail',detail);
end $function$;