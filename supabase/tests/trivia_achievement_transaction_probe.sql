-- Run as database owner in a transaction, never commit. Synthetic player and
-- question/attempts are isolated and rolled back, including all award projections.
begin;
do $verify$
declare pid uuid:=gen_random_uuid(); qid uuid:=gen_random_uuid(); test_handle text:='TZZ'; d date; i int; day_base date:='2020-01-01'; k int;
begin
 if (select enabled from arcade_private.trivia_config) or exists(select 1 from arcade_private.trivia_attempts) or exists(select 1 from arcade_private.player_pass_players where iscored_handle=test_handle) then
    raise exception 'Probe requires disabled unused trivia and a free synthetic handle';
 end if;
 if has_table_privilege('anon','arcade_private.trivia_achievement_awards','select') or has_table_privilege('authenticated','arcade_private.trivia_achievement_awards','select')
 or has_table_privilege('anon','public.arcade_trivia_awards','insert') or has_table_privilege('authenticated','public.arcade_trivia_awards','insert')
 or has_table_privilege('authenticated','public.arcade_trivia_awards','update') or has_table_privilege('authenticated','public.arcade_trivia_awards','delete')
 or not has_table_privilege('anon','public.arcade_trivia_awards','select') then raise exception 'Award grants invalid'; end if;
 insert into arcade_private.player_pass_players(id,iscored_handle,display_name) values(pid,test_handle,'Synthetic probe');
 insert into arcade_private.trivia_questions(id,prompt,options,correct_option,explanation,source_url,category,era,reviewed_at)
 values(qid,'Synthetic award transaction only',array['A','B','C','D'],1,'Synthetic explanation','https://example.invalid','Synthetic','classic',clock_timestamp());
 insert into arcade_private.trivia_days(day,question_id) select day_base+j,qid from generate_series(0,504)j;
 update arcade_private.trivia_config set enabled=true;
 -- 6 correct, then incorrect, then 365 correct, then absent day, then 129
 -- correct days. Final 500 lifetime, 365 consecutive, all milestones.
 for i in 0..501 loop
   if i=372 then continue;end if; -- skipped day following 365 consecutive
   d:=day_base+i;
   insert into arcade_private.trivia_attempts(day,player_id,started_at,deadline,choice_order)
      values(d,pid,d::timestamp at time zone 'America/New_York',(d::timestamp at time zone 'America/New_York')+interval '15 seconds',array[1,2,3,4]);
   update arcade_private.trivia_attempts set correct=(i<>6),selected=case when i=6 then 2 else 1 end,answered_at=started_at+interval '1 second' where day=d and player_id=pid;
   if i=5 and exists(select 1 from arcade_private.trivia_achievement_awards where player_id=pid and kind='trivia_streak_7') then raise exception 'Premature streak';end if;
   if i=6 and (select count(*) from arcade_private.trivia_achievement_awards where player_id=pid)<>1 then raise exception 'Incorrect answer awarded';end if;
   if i=12 and exists(select 1 from arcade_private.trivia_achievement_awards where player_id=pid and kind='trivia_streak_7') then raise exception 'Wrong answer failed to break streak';end if;
 end loop;
 select count(*) into k from arcade_private.trivia_achievement_awards where player_id=pid;
 if k<>12 then raise exception 'Expected 12 distinct milestones, got %',k;end if;
 if (select earned_day from arcade_private.trivia_achievement_awards where player_id=pid and kind='trivia_streak_365')<>day_base+371 then raise exception '365-day award date incorrect';end if;
 if (select earned_day from arcade_private.trivia_achievement_awards where player_id=pid and kind='trivia_correct_500')<>day_base+501 then raise exception '500-correct award date incorrect';end if;
 if (select earned_day from arcade_private.trivia_achievement_awards where player_id=pid and kind='trivia_streak_7')<>day_base+13 then raise exception '7-day award date incorrect';end if;
 if (select count(*) from public.arcade_trivia_awards where player=test_handle)<>12 then raise exception 'Projection mismatch';end if;
 update arcade_private.trivia_attempts set correct=true where player_id=pid and day=day_base+501;
 if (select count(*) from public.arcade_trivia_awards where player=test_handle)<>12 then raise exception 'Replay duplicates';end if;
 -- Timeout does not award.
 d:=day_base+502;
 insert into arcade_private.trivia_attempts(day,player_id,started_at,deadline,choice_order) values(d,pid,d::timestamp at time zone 'America/New_York',(d::timestamp at time zone 'America/New_York')+interval '15 seconds',array[1,2,3,4]);
 update arcade_private.trivia_attempts set correct=false,answered_at=deadline,selected=null where player_id=pid and day=d;
 if (select count(*) from public.arcade_trivia_awards where player=test_handle)<>12 then raise exception 'Timeout awarded';end if;
end
$verify$;
rollback;
