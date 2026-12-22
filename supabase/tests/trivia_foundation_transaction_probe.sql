begin;
do $verify$
declare
 auth1 uuid; auth2 uuid; player2 uuid; p jsonb; p2 jsonb; ans jsonb; expected integer; d date;
begin
 select auth_user_id into auth1 from arcade_private.player_pass_devices where revoked_at is null limit 1;
 select auth_user_id,player_id into auth2,player2 from arcade_private.player_pass_devices
 where revoked_at is null and player_id<>(select player_id from arcade_private.player_pass_devices where auth_user_id=auth1 and revoked_at is null limit 1) limit 1;
 if auth1 is null or auth2 is null then raise exception 'Need two existing test identities';end if;
 if has_function_privilege('anon','public.arcade_trivia_action(uuid,text,date,integer,boolean)','execute') or has_function_privilege('authenticated','public.arcade_trivia_action(uuid,text,date,integer,boolean)','execute') then raise exception 'Client execute grant';end if;
 if has_table_privilege('authenticated','arcade_private.trivia_questions','select') or has_table_privilege('anon','arcade_private.trivia_questions','select') then raise exception 'Client bank access';end if;
 p:=public.arcade_trivia_action(auth1,'status');
 if p->>'state'<>'disabled' then raise exception 'Disabled gate failed %',p;end if;
 p:=public.arcade_trivia_action(gen_random_uuid(),'start');
 if p->>'state'<>'pass_required' then raise exception 'Pass gate failed';end if;
 update arcade_private.trivia_config set enabled=true;
 p:=public.arcade_trivia_action(auth1,'start');
 if p->>'state'<>'bank_not_ready' then raise exception 'Minimum bank failed';end if;
 insert into arcade_private.trivia_questions(prompt,options,correct_option,explanation,source_url,category,era,reviewed_at)
 select 'Synthetic transaction-only question '||i,array['A','B','C','D'],1,'Synthetic explanation','https://example.invalid','Synthetic',case when i<=310 then 'classic' else 'modern' end,clock_timestamp() from generate_series(1,365)i;
 p:=public.arcade_trivia_action(auth1,'status');
 if p->>'state'<>'ready' or p?'prompt' then raise exception 'Pre-start disclosure';end if;
 p:=public.arcade_trivia_action(auth1,'start');
 if p->>'state'<>'playing' or p?'correct_choice' or p?'explanation' or p?'source' then raise exception 'Start leak or failed %',p;end if;
 d:=(p->>'day')::date;
 if (p->>'deadline')::timestamptz-(select started_at from arcade_private.trivia_attempts where day=d limit 1)<>interval '15 seconds' then raise exception 'Incorrect timer';end if;
 p2:=public.arcade_trivia_action(auth1,'start');
 if p2->>'deadline'<>p->>'deadline' or p2->'choices'<>p->'choices' then raise exception 'Retry resets attempt';end if;
 p2:=public.arcade_trivia_action(auth2,'start');
 if p2->>'prompt'<>p->>'prompt' then raise exception 'Not shared daily question';end if;
 select ord::integer into expected from jsonb_array_elements_text(p->'choices') with ordinality x(value,ord) where value='A';
 ans:=public.arcade_trivia_action(auth1,'answer',d,expected);
 if ans->>'state'<>'finished' or (ans->>'correct')::boolean is not true then raise exception 'Answer failed %',ans;end if;
 p:=public.arcade_trivia_action(auth1,'answer',d,case when expected=1 then 2 else 1 end);
 if p<>ans then raise exception 'Replay changes result';end if;
 update arcade_private.trivia_attempts set started_at=clock_timestamp()-interval '16 seconds', deadline=clock_timestamp()-interval '2 seconds' where day=d and player_id=player2;
 p:=public.arcade_trivia_action(auth2,'answer',d,1);
 if p->>'state'<>'finished' or (p->>'correct')::boolean is not false or p->>'selected' is not null then raise exception 'Timeout failed %',p;end if;
 p:=public.arcade_trivia_action(auth1,'leaderboard');
 if jsonb_array_length(p->'players')<>2 then raise exception 'Leaderboard failed';end if;
end;
$verify$;
rollback;