-- QA only: all synthetic records roll back; never apply as migration.
do $test$
declare d public.arcade_duels%rowtype; admin_id uuid; id1 uuid; r jsonb; k text; a bigint; b bigint; ai text; bi text; expected_winner text; opp text; got record;
begin
 select * into d from public.arcade_duels where status='accepted' and score_deadline>now() limit 1;
 if not found then raise exception 'No live future Duel for rejection-only QA'; end if;
 select x.auth_user_id into admin_id from arcade_private.player_pass_devices x where public.arcade_operator_is_active_admin(x.auth_user_id) limit 1;
 if admin_id is null then raise exception 'No configured operator'; end if;
 select iscored_handle into opp from arcade_private.player_pass_players where id=d.opponent_player_id;
 r:=public.arcade_duel_finalize_no_show(d.id,null,null,null,null,admin_id,true);
 if r->>'reason'<>'before-cutoff' then raise exception 'Before-cutoff rejection failed'; end if;
 if public.arcade_duel_mark_awaiting_scores(d.id,admin_id) then raise exception 'Early transition succeeded'; end if;
 begin
  foreach k in array array['opponent_no_show','challenger_no_show','double_no_show','played'] loop
   id1:=gen_random_uuid();
   insert into public.arcade_duels(id,challenger_player_id,opponent_player_id,challenger_name,game_id,game_name,target_thursday,response_deadline,score_deadline,status,request_key,created_at,responded_at)
    values(id1,d.challenger_player_id,d.opponent_player_id,d.challenger_name,d.game_id,d.game_name,d.target_thursday,now()-interval '2 hours',now()-interval '1 hour','accepted',gen_random_uuid(),now()-interval '3 hours',now()-interval '2 hours');
   if public.arcade_duel_mark_awaiting_scores(id1,admin_id) is distinct from true then raise exception 'Due marker failed'; end if;
   if k='played' then
    r:=public.arcade_duel_finalize_verified(id1,100,200,admin_id); expected_winner:=opp;
   else
    a:=case when k='opponent_no_show' then 0 else null end;
    b:=case when k='challenger_no_show' then 200 else null end;
    ai:=case when a is not null then '1' else null end;bi:=case when b is not null then '2' else null end;
    expected_winner:=case when a is not null then d.challenger_name when b is not null then opp else null end;
    r:=public.arcade_duel_finalize_no_show(id1,a,b,ai,bi,admin_id,false);
    if r->>'reason'<>'queue-review-required' then raise exception 'Queue check failed'; end if;
    r:=public.arcade_duel_finalize_no_show(id1,a,b,ai,bi,admin_id,true);
   end if;
   if r->>'ok'<>'true' then raise exception 'Finalization rejected %: %',k,r; end if;
   select e.resolution_type,e.winner_name,x.status into got from public.arcade_duels x join public.arcade_duel_public_events e on e.duel_id=x.id and e.event_type='completed' where x.id=id1;
   if got.resolution_type is distinct from k or got.winner_name is distinct from expected_winner or got.status<>'resolved' then raise exception 'Outcome mismatch for %',k; end if;
   if k<>'played' then
    if not exists(select 1 from arcade_private.duel_cutoff_reviews where duel_id=id1 and resolution_type=k) then raise exception 'Audit missing';end if;
    r:=public.arcade_duel_finalize_no_show(id1,a,b,ai,bi,admin_id,true);
    if r->>'reason'<>'not-open' then raise exception 'Replay should fail'; end if;
   end if;
  end loop;
  -- Catch this deliberate exception outside the subtransaction: every fixture and event rolls back.
  raise exception 'DUEL_QA_ROLLBACK';
 exception when raise_exception then
  if sqlerrm<>'DUEL_QA_ROLLBACK' then raise; end if;
 end;
end $test$;