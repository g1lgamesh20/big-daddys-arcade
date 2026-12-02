-- STAGING-ONLY security smoke test. No auth fixtures or real subscriptions.
-- Must be run in a transaction and rolled back; do not use on production.
begin;
do $$
declare v_message text;
begin
  begin
    perform public.arcade_personal_push_bind(gen_random_uuid(),'TEST-SUBSCRIPTION-0001','bind');
    raise exception 'FAIL: unregistered identity accepted';
  exception when others then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'Active Player Pass required' then
      raise exception 'Unexpected bind result: %',v_message;
    end if;
  end;
  begin
    perform public.arcade_personal_push_bind(gen_random_uuid(),'TEST-SUBSCRIPTION-0001','unbind');
    raise exception 'FAIL: unregistered unbind accepted';
  exception when others then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'Active Player Pass required' then
      raise exception 'Unexpected unbind result: %',v_message;
    end if;
  end;
  if has_function_privilege('anon','public.arcade_personal_push_bind(uuid,text,text)','EXECUTE')
    or has_function_privilege('authenticated','public.arcade_personal_push_bind(uuid,text,text)','EXECUTE')
    or not has_function_privilege('service_role','public.arcade_personal_push_bind(uuid,text,text)','EXECUTE')
  then raise exception 'FAIL: binding RPC role grants'; end if;
end $$;
select 'PASS: unregistered identities rejected; browser roles denied' as result;
rollback;
