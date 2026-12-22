begin;
do $verify$
declare today date:=(statement_timestamp() at time zone 'America/New_York')::date; qid uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); result jsonb;
begin
 if (select enabled from arcade_private.trivia_config) or exists(select 1 from arcade_private.trivia_days) or exists(select 1 from arcade_private.player_pass_players where iscored_handle='TZZ') then raise exception 'Unsafe test'; end if;
 if has_function_privilege('anon','public.arcade_trivia_yesterday()','execute') or has_function_privilege('authenticated','public.arcade_trivia_yesterday()','execute') or not has_function_privilege('service_role','public.arcade_trivia_yesterday()','execute') then raise exception 'Unexpected execute grants';end if;
 if public.arcade_trivia_yesterday()->>'state'<>'empty' then raise exception 'Disabled leak';end if;
 insert into arcade_private.player_pass_players(id,iscored_handle,display_name) values(p,'TZZ','Synthetic reveal probe');
 insert into arcade_private.trivia_questions(id,prompt,options,correct_option,explanation,source_url,category,era,reviewed_at)
 values(qid,'Synthetic yesterday question',array['Wrong','Correct','Wrong 2','Wrong 3'],2,'Synthetic fact','https://example.invalid','Synthetic','classic',clock_timestamp());
 update arcade_private.trivia_config set enabled=true;
 if public.arcade_trivia_yesterday()->>'state'<>'empty' then raise exception 'Reveal without yesterday';end if;
 insert into arcade_private.trivia_days(day,question_id) values(today-1,qid);
 if public.arcade_trivia_yesterday()->>'state'<>'empty' then raise exception 'Reveal without play';end if;
 insert into arcade_private.trivia_attempts(day,player_id,started_at,deadline,choice_order)
 values(today-1,p,(today-1)::timestamp at time zone 'America/New_York',((today-1)::timestamp at time zone 'America/New_York')+interval '15 seconds',array[1,2,3,4]);
 result:=public.arcade_trivia_yesterday();
 if result->>'state'<>'yesterday' or result->>'day'<>(today-1)::text or result->>'answer'<>'Correct' or result->>'fact'<>'Synthetic fact' or (result->>'valid_until')::timestamptz<>((today+1)::timestamp at time zone 'America/New_York') or result?'options' or result?'question_id' then raise exception 'Wrong public projection';end if;
 insert into arcade_private.trivia_days(day,question_id) values(today,qid);
 if public.arcade_trivia_yesterday()->>'state'<>'empty' then raise exception 'Today reuse disclosed';end if;
 update arcade_private.trivia_config set enabled=false;
 if public.arcade_trivia_yesterday()->>'state'<>'empty' then raise exception 'Disabled leak';end if;
end
$verify$;
rollback;
