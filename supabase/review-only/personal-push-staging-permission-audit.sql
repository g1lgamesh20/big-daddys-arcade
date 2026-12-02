-- READ-ONLY: run on staging before enabling any browser binding.
-- All six values must be true. Never print auth tokens or subscription IDs.
with functions as (
 select p.proname,p.oid from pg_catalog.pg_proc p
 join pg_catalog.pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in
 ('arcade_personal_push_bind','arcade_personal_push_targets')
), rights as (
 select count(*)=2 as both_rpcs_exist,
        coalesce(bool_and(not pg_catalog.has_function_privilege('anon',oid,'EXECUTE')),false) as anon_denied,
        coalesce(bool_and(not pg_catalog.has_function_privilege('authenticated',oid,'EXECUTE')),false) as authenticated_denied,
        coalesce(bool_and(pg_catalog.has_function_privilege('service_role',oid,'EXECUTE')),false) as service_role_allowed
 from functions
)
select both_rpcs_exist,anon_denied,authenticated_denied,service_role_allowed,
 not pg_catalog.has_table_privilege('anon','arcade_private.player_push_subscriptions','SELECT') as anon_registry_denied,
 not pg_catalog.has_table_privilege('authenticated','arcade_private.player_push_subscriptions','SELECT') as authenticated_registry_denied
from rights;
