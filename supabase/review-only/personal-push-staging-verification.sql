-- READ-ONLY verification checklist. Run after installing the staged SQL in STAGING.
-- Do not run writes or create test pushes in production.
select
  to_regclass('arcade_private.player_push_subscriptions') is not null as registry_present,
  to_regclass('arcade_private.personal_push_outbox') is not null as outbox_present,
  to_regclass('arcade_private.personal_push_ingestion_cursors') is not null as cursors_present,
  to_regprocedure('public.arcade_personal_push_bind(uuid,text,text)') is not null as bind_present,
  to_regprocedure('public.arcade_personal_push_targets(uuid)') is not null as targets_present,
  to_regprocedure('public.arcade_personal_push_claim(timestamptz)') is not null as claim_present,
  to_regprocedure('public.arcade_personal_push_finish(bigint,text,text,text)') is not null as finish_present, 
  to_regprocedure('public.arcade_personal_push_enqueue_v2(text,text,text,bigint,text,text,text,timestamptz,timestamptz,timestamptz)') is not null as enqueue_present,
  to_regprocedure('public.arcade_personal_push_advance_cursor(text,bigint,bigint)') is not null as advance_cursor_present;
-- Check that browser roles cannot call privileged functions.
select p.proname,
  has_function_privilege('anon',p.oid,'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_can_execute,
  has_function_privilege('service_role',p.oid,'EXECUTE') as service_can_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public'
  and p.proname in ('arcade_personal_push_bind','arcade_personal_push_targets',
                   'arcade_personal_push_claim','arcade_personal_push_finish','arcade_personal_push_enqueue_v2','arcade_personal_push_advance_cursor')
order by p.proname;
-- All rows must show false/false/true.
-- Verify RLS and schema privilege boundaries.
select n.nspname,c.relname,c.relrowsecurity,
  has_table_privilege('anon',c.oid,'SELECT') as anon_can_select,
  has_table_privilege('authenticated',c.oid,'SELECT') as authenticated_can_select
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='arcade_private'
  and c.relname in ('player_push_subscriptions','personal_push_outbox','personal_push_ingestion_cursors')
order by c.relname;
-- Expect RLS=true and both SELECT flags=false.
