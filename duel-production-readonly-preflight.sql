-- READ ONLY / NO SEND / NO DDL. Production Duel deployment preflight.
-- Returns booleans and counts only: no Player Pass identifiers or push tokens.
-- All checks must be true before any production Duel migration is applied.
with required_columns(schema_name,table_name,column_name) as (
 values
 ('arcade_private','player_pass_players','id'),
 ('arcade_private','player_pass_players','iscored_handle'),
 ('arcade_private','player_pass_devices','id'),
 ('arcade_private','player_pass_devices','player_id'),
 ('arcade_private','player_pass_devices','auth_user_id'),
 ('arcade_private','player_pass_devices','revoked_at'),
 ('arcade_private','player_push_subscriptions','device_id'),
 ('arcade_private','player_push_subscriptions','subscription_id'),
 ('arcade_private','player_push_subscriptions','revoked_at')
), column_checks as (
 select count(*) as expected,
 count(c.column_name) as present
 from required_columns r
 left join information_schema.columns c
 on c.table_schema=r.schema_name
 and c.table_name=r.table_name
 and c.column_name=r.column_name
)
select
 (select expected=present from column_checks) as player_pass_schema_matches,
 to_regprocedure('public.arcade_my_player_pass_role()') is not null as verified_role_rpc_exists,
 (select count(*) from information_schema.tables
   where table_schema='public' and table_name in
    ('arcade_duels','arcade_duel_game_catalog','arcade_duel_player_roster',
     'arcade_duel_issuance_config','arcade_duel_notification_outbox')) as existing_duel_table_count,
 (select count(*) from arcade_private.player_pass_devices
   where revoked_at is null) as active_player_pass_device_count,
 (select count(distinct d.player_id)
   from arcade_private.player_pass_devices d
   where d.revoked_at is null) as active_player_pass_player_count,
 (select count(*) from arcade_private.player_push_subscriptions s
   join arcade_private.player_pass_devices d on d.id=s.device_id
   where s.revoked_at is null and d.revoked_at is null
   and nullif(btrim(s.subscription_id),'') is not null) as active_push_subscription_count;
