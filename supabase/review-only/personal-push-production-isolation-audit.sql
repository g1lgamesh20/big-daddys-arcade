-- READ ONLY: production recipient isolation preflight.
-- Run after the private subscription registry and RPCs have been installed,
-- before enabling the frontend binder or notification worker.
-- Never display raw subscription IDs or auth user IDs in logs or reports.
with active_devices as (
  select p.iscored_handle, d.id as device_id
  from arcade_private.player_pass_devices d
  join arcade_private.player_pass_players p on p.id=d.player_id
  where d.revoked_at is null
), active_subscriptions as (
  select a.iscored_handle, s.subscription_id
  from active_devices a
  join arcade_private.player_push_subscriptions s on s.device_id=a.device_id
  where s.revoked_at is null
), duplicate_subscriptions as (
  select subscription_id
  from active_subscriptions
  group by subscription_id having count(distinct iscored_handle)>1
)
select a.iscored_handle,
       count(distinct a.device_id) as active_player_pass_devices,
       count(distinct s.subscription_id) as active_push_subscriptions,
       (select count(*) from duplicate_subscriptions) as cross_player_subscription_conflicts
from active_devices a
left join active_subscriptions s on s.iscored_handle=a.iscored_handle
group by a.iscored_handle
order by a.iscored_handle;
-- Expected after opt-in/binding: DON, POD and VJG only; zero conflicts.
-- A zero subscription count means NOT YET READY, not a successful recipient test.
-- Also compare arcade_personal_push_targets(player_id) against the same counts
-- using service_role, and verify revoked LEY devices return zero targets.
