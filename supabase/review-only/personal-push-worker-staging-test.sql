-- STAGING ONLY: rollback-only outbox delivery safety checks.
-- Synthetic records; never calls OneSignal or sends a push.
begin;
do $$
declare p uuid; a bigint; b bigint; n integer; ok boolean;
begin
  insert into arcade_private.player_pass_players(iscored_handle)
  values('TESTPUSHQA') returning id into p;
  insert into arcade_private.personal_push_outbox(
    event_key,recipient_player_id,kind,title,body,target_url,occurred_at,due_at
  ) values(
    'qa:worker:one',p,'achievement','TEST','TEST',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',now(),now()
  ) returning id into a;
  insert into arcade_private.personal_push_outbox(
    event_key,recipient_player_id,kind,title,body,target_url,occurred_at,due_at
  ) values(
    'qa:worker:two',p,'achievement','TEST','TEST',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',now(),now()
  ) returning id into b;
  select count(*) into n from public.arcade_personal_push_claim(now()+interval '1 hour');
  if n<>0 then raise exception 'FAIL: cutoff'; end if;
  select count(*) into n from public.arcade_personal_push_claim(now()-interval '1 hour');
  if n<>1 then raise exception 'FAIL: first claim'; end if;
  if (select status from arcade_private.personal_push_outbox where id=a)<>'reserved'
    then raise exception 'FAIL: first reservation'; end if;
  select count(*) into n from public.arcade_personal_push_claim(now()-interval '1 hour');
  if n<>1 then raise exception 'FAIL: second claim'; end if;
  if (select status from arcade_private.personal_push_outbox where id=b)<>'reserved'
    then raise exception 'FAIL: second reservation'; end if;
  select count(*) into n from public.arcade_personal_push_claim(now()-interval '1 hour');
  if n<>0 then raise exception 'FAIL: duplicate claim'; end if;
  select public.arcade_personal_push_finish(a,'failed',null,'uncertain provider outcome') into ok;
  if not ok then raise exception 'FAIL: failed terminal state'; end if;
  select public.arcade_personal_push_finish(a,'sent',null,null) into ok;
  if ok then raise exception 'FAIL: duplicate finish'; end if;
  select public.arcade_personal_push_finish(b,'suppressed',null,null) into ok;
  if not ok then raise exception 'FAIL: suppressed terminal state'; end if;
  select count(*) into n from public.arcade_personal_push_claim(now()-interval '1 hour');
  if n<>0 then raise exception 'FAIL: automatic replay'; end if;
end $$;
select 'PASS: cutoff, one claim per event, terminal failure, suppression, no replay' as result;
rollback;
