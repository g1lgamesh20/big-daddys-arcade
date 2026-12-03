-- REVIEW ONLY. Not deployed. Dedicated Duel identity eligibility RPC.
-- Do not alter the existing Player Pass RPC or production behavior.
begin;
create or replace function public.arcade_duel_my_verified_identity()
returns boolean language sql stable security invoker set search_path=''
as $$
 select exists (
   select 1 from public.arcade_test_player_pass_devices d
   where d.user_id=(select auth.uid())
     and d.active is true
     and d.revoked_at is null
     and nullif(btrim(d.iscored_handle),'') is not null
 );
$$;
revoke all on function public.arcade_duel_my_verified_identity()
 from public, anon, authenticated;
grant execute on function public.arcade_duel_my_verified_identity()
 to authenticated;
commit;
