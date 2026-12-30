-- Include the operator on his own Moments announcements for delivery monitoring.
-- Retain the existing author exclusion for every other player, all verified
-- active device/subscription checks, reserved queue status, and deleted guard.
CREATE OR REPLACE FUNCTION public.arcade_moment_broadcast_targets(p_post_id uuid)
RETURNS TABLE(subscription_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
 SELECT DISTINCT s.subscription_id
 FROM arcade_private.moment_posts m
 JOIN arcade_private.player_pass_players author ON author.id=m.player_id
 JOIN arcade_private.moment_broadcast_queue q ON q.post_id=m.id AND q.status='reserved'
 JOIN arcade_private.player_pass_devices d ON (author.iscored_handle='DON' OR d.player_id<>m.player_id)
   AND d.auth_user_id IS NOT NULL AND d.revoked_at IS NULL
 JOIN arcade_private.player_push_subscriptions s ON s.device_id=d.id AND s.revoked_at IS NULL
 WHERE m.id=p_post_id AND m.deleted_at IS NULL
 AND (author.iscored_handle='DON' OR NOT EXISTS(
   SELECT 1 FROM arcade_private.player_pass_devices own
   JOIN arcade_private.player_push_subscriptions os ON os.device_id=own.id
   WHERE own.player_id=m.player_id AND os.subscription_id=s.subscription_id
   AND own.revoked_at IS NULL AND os.revoked_at IS NULL
 ));
$function$;
REVOKE ALL ON FUNCTION public.arcade_moment_broadcast_targets(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_moment_broadcast_targets(uuid) TO service_role;
