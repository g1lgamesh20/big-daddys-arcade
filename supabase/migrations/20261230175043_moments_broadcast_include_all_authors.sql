-- Every verified, active subscription receives new Moments broadcasts,
-- including the author, regardless of which player posted.
-- Leave the queue, deletion guard, and service-role-only execution unchanged.
CREATE OR REPLACE FUNCTION public.arcade_moment_broadcast_targets(p_post_id uuid)
RETURNS TABLE(subscription_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
 SELECT DISTINCT s.subscription_id
 FROM arcade_private.moment_posts m
 JOIN arcade_private.moment_broadcast_queue q ON q.post_id=m.id AND q.status='reserved'
 CROSS JOIN arcade_private.player_pass_devices d
 JOIN arcade_private.player_push_subscriptions s ON s.device_id=d.id AND s.revoked_at IS NULL
 WHERE m.id=p_post_id AND m.deleted_at IS NULL
   AND d.auth_user_id IS NOT NULL AND d.revoked_at IS NULL;
$function$;
REVOKE ALL ON FUNCTION public.arcade_moment_broadcast_targets(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_moment_broadcast_targets(uuid) TO service_role;
