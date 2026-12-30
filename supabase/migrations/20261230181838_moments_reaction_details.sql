-- Read current reaction identities without changing a reaction or returning
-- private account identifiers. Only verified Player Pass members may view
-- reactions on an existing, non-deleted Moment or one of its actual photos.
CREATE OR REPLACE FUNCTION public.arcade_moment_reaction_details(p_target text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR arcade_private.moment_player() IS NULL THEN
   RAISE EXCEPTION 'Verified Player Pass required' USING ERRCODE='42501';
 END IF;
 IF p_target IS NULL OR p_target !~ '^moment(_photo)?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(:[0-4])?$'
    OR (p_target LIKE 'moment:%' AND split_part(p_target,':',3)<>'')
    OR (p_target LIKE 'moment_photo:%' AND split_part(p_target,':',3)='')
    OR NOT arcade_private.moment_target_available(p_target) THEN
   RAISE EXCEPTION 'Moment unavailable' USING ERRCODE='42501';
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('player',p.iscored_handle,'reaction',r.reaction)
         ORDER BY r.reaction,p.iscored_handle),'[]'::jsonb) INTO result
 FROM arcade_private.activity_reactions r
 JOIN arcade_private.player_pass_players p ON p.id=r.player_id
 WHERE r.target_key=p_target;
 RETURN jsonb_build_object('ok',true,'reactors',result);
END;
$function$;
REVOKE ALL ON FUNCTION public.arcade_moment_reaction_details(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_moment_reaction_details(text) TO authenticated;
