-- STAGING ONLY. Rollback-only synthetic device lifecycle integration test.
-- Creates two disposable auth identities and Player Pass records in a single
-- transaction. Never use on production; never call OneSignal.
begin;
do $$
declare
  u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid();
  p1 uuid; p2 uuid; d1 uuid; d2 uuid;
  msg text; n integer;
begin
  insert into auth.users(id,instance_id,aud,role,created_at,updated_at)
  values
    (u1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',now(),now()),
    (u2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',now(),now());
  insert into arcade_private.player_pass_players(iscored_handle)
    values('TESTPUSHQA') returning id into p1;
  insert into arcade_private.player_pass_players(iscored_handle)
    values('TESTPUSHQB') returning id into p2;
  insert into arcade_private.player_pass_devices(player_id,auth_user_id)
    values(p1,u1) returning id into d1;
  insert into arcade_private.player_pass_devices(player_id,auth_user_id)
    values(p2,u2) returning id into d2;

  perform public.arcade_personal_push_bind(u1,'QA-SUB-00000001','bind');
  select count(*) into n from public.arcade_personal_push_targets(p1);
  if n<>1 then raise exception 'FAIL: initial bind'; end if;

  perform public.arcade_personal_push_bind(u1,'QA-SUB-00000002','bind');
  select count(*) into n from public.arcade_personal_push_targets(p1);
  if n<>1 or exists(
    select 1 from public.arcade_personal_push_targets(p1)
    where subscription_id='QA-SUB-00000001'
  ) then raise exception 'FAIL: replacement'; end if;

  begin
    perform public.arcade_personal_push_bind(u2,'QA-SUB-00000002','bind');
    raise exception 'FAIL: cross-player claim accepted';
  exception when others then
    get stacked diagnostics msg=message_text;
    if msg<>'Subscription already associated' then
      raise exception 'FAIL: cross-player denial: %',msg;
    end if;
  end;

  perform public.arcade_personal_push_bind(u1,'QA-SUB-00000002','unbind');
  select count(*) into n from public.arcade_personal_push_targets(p1);
  if n<>0 then raise exception 'FAIL: unbind'; end if;

  perform public.arcade_personal_push_bind(u1,'QA-SUB-00000002','bind');
  update arcade_private.player_pass_devices set revoked_at=now() where id=d1;
  select count(*) into n from public.arcade_personal_push_targets(p1);
  if n<>0 then raise exception 'FAIL: revoked device targeted'; end if;
end $$;
select 'PASS: bind, replacement, ownership denial, unbind, revocation' as result;
rollback;
