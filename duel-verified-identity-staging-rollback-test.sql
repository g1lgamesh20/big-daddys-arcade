-- STAGING REVIEW TEST ONLY. Always rolls back. Never run against production.
-- Tests the dedicated Duel Player Pass RPC without persisting a revocation.
begin;
set local statement_timeout='5000ms';
create or replace function public.arcade_duel_my_verified_identity()
returns boolean language sql stable security invoker set search_path=''
as $$
 select exists (
  select 1 from public.arcade_test_player_pass_devices d
  where d.user_id=(select auth.uid()) and d.active is true
    and d.revoked_at is null and nullif(btrim(d.iscored_handle),'') is not null
 );
$$;
revoke all on function public.arcade_duel_my_verified_identity() from public,anon,authenticated;
grant execute on function public.arcade_duel_my_verified_identity() to authenticated;

-- A request without a user identity must fail closed.
do $$
begin
 if public.arcade_duel_my_verified_identity() is distinct from false then
  raise exception 'missing identity must fail closed';
 end if;
end $$;

-- Test with one real staging fixture without displaying its identity.
select set_config('request.jwt.claim.sub',
 (select user_id::text from public.arcade_test_player_pass_devices
  where active and revoked_at is null and nullif(btrim(iscored_handle),'') is not null
  limit 1),true);
do $$
begin
 if auth.uid() is null then raise exception 'no eligible staging fixture'; end if;
end $$;
set local role authenticated;
do $$
begin
 if public.arcade_duel_my_verified_identity() is distinct from true then
  raise exception 'active verified player should be eligible';
 end if;
end $$;
reset role;

-- Modify only inside this rollback transaction.
update public.arcade_test_player_pass_devices
set revoked_at=now() where user_id=auth.uid();
set local role authenticated;
do $$
begin
 if public.arcade_duel_my_verified_identity() is distinct from false then
  raise exception 'revoked player must be denied';
 end if;
end $$;
reset role;
select 'PASS: missing identity denied, active player allowed, revoked player denied; rollback follows' as result;
rollback;
