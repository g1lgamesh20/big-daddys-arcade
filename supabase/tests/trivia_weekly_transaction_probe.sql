
begin;
do $probe$
declare
 p1 uuid; p2 uuid; p3 uuid; q uuid; d date; i integer; k integer; p uuid;
 base date:=date '2027-01-05'; fake_start timestamptz; r jsonb; a jsonb;
begin
 select id into q from arcade_private.trivia_questions order by id limit 1;
 select id into p1 from arcade_private.player_pass_players order by id limit 1;
 select id into p2 from arcade_private.player_pass_players order by id offset 1 limit 1;
 select id into p3 from arcade_private.player_pass_players order by id offset 2 limit 1;
 if p3 is null then raise exception 'Need three test identities';end if;
 if exists(select 1 from arcade_private.trivia_days where day between base-2 and base+6) then raise exception 'Test dates already assigned';end if;
 for i in -2..6 loop
  d:=base+i; fake_start:=(d::timestamp at time zone 'America/New_York')+interval '12 hours';
  insert into arcade_private.trivia_days(day,question_id) values(d,q);
  for k in 1..3 loop
   if i<0 and k<>1 then continue;end if;
   p:=case k when 1 then p1 when 2 then p2 else p3 end;
   insert into arcade_private.trivia_attempts(day,player_id,started_at,deadline,choice_order)
   values(d,p,fake_start,fake_start+interval '25 seconds',array[1,2,3,4]);
   if k=3 and i=6 then
      update arcade_private.trivia_attempts set correct=false,answered_at=fake_start+interval '25 seconds'
      where player_id=p and day=d;
   else
      update arcade_private.trivia_attempts set correct=(k=1 or i<5),selected=1,answered_at=fake_start+interval '1 second'
      where player_id=p and day=d;
   end if;
  end loop;
 end loop;
 if arcade_private.trivia_weekly_summary(base,base+6) is not null then raise exception 'Open week exposed';end if;
 r:=arcade_private.trivia_weekly_summary(base,base+7);
 if jsonb_array_length(r->'players')<>3 then raise exception 'bad row count';end if;
 select j into a from jsonb_array_elements(r->'players') j where j->>'player'=(select iscored_handle from arcade_private.player_pass_players where id=p1);
 if (a->>'rank')::int<>1 or (a->>'correct')::int<>7 or (a->>'participation')::int<>7 or (a->>'active_streak')::int<>9 then raise exception 'perfect week or carried streak failed';end if;
 select j into a from jsonb_array_elements(r->'players') j where j->>'player'=(select iscored_handle from arcade_private.player_pass_players where id=p2);
 if (a->>'rank')::int<>2 or (a->>'correct')::int<>5 or (a->>'participation')::int<>7 or (a->>'active_streak')::int<>0 then raise exception 'wrong answer attendance or tie failed';end if;
 select j into a from jsonb_array_elements(r->'players') j where j->>'player'=(select iscored_handle from arcade_private.player_pass_players where id=p3);
 if (a->>'rank')::int<>2 or (a->>'correct')::int<>5 or (a->>'participation')::int<>6 then raise exception 'timeout or tie failed';end if;
 if not exists(select 1 from arcade_private.trivia_achievement_awards where player_id=p1 and kind='trivia_attendance_7') or
    not exists(select 1 from arcade_private.trivia_achievement_awards where player_id=p2 and kind='trivia_attendance_7') or
    exists(select 1 from arcade_private.trivia_achievement_awards where player_id=p3 and kind='trivia_attendance_7') then raise exception 'attendance awards failed';end if;
 if not exists(select 1 from public.arcade_trivia_awards where type='trivia_attendance_7' and player=(select iscored_handle from arcade_private.player_pass_players where id=p2)) then raise exception 'public projection failed';end if;
 insert into arcade_private.trivia_weekly_recaps(week_start,recap,status,token_hash,token_expires_at)
 values(base,r,'dispatching',encode(extensions.digest(repeat('a',64),'sha256'),'hex'),now()+interval '5 minutes');
end $probe$;
set local role service_role;
do $probe$
declare c jsonb;
begin
 if public.arcade_trivia_weekly_claim(repeat('b',64)) is not null then raise exception 'invalid token accepted';end if;
 c:=public.arcade_trivia_weekly_claim(repeat('a',64));
 if c is null or jsonb_array_length(c->'targets')<1 or (c->>'attempt')::int<>1 then raise exception 'service claim failed';end if;
 if public.arcade_trivia_weekly_claim(repeat('a',64)) is not null then raise exception 'token reused';end if;
 if not public.arcade_trivia_weekly_finish((c->>'id')::uuid,1,'sent','synthetic-provider-probe') then raise exception 'finish failed';end if;
 if public.arcade_trivia_weekly_finish((c->>'id')::uuid,1,'sent','synthetic-provider-probe') then raise exception 'duplicate finish';end if;
 if public.arcade_trivia_latest_weekly_recap() is null then raise exception 'recap projection failed';end if;
end $probe$;
rollback;
