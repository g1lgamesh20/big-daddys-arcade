-- Update the existing audit trigger without changing its security context or
-- privileges. Keep the original prospective audit start (2026-11-25 19:45:59 UTC).
CREATE OR REPLACE FUNCTION public.arcade_record_social_trophy_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_table_name = 'arcade_comments' then
    insert into public.arcade_social_trophy_events(source_type,source_id,kind,player_initials,score_id)
      values('score_comment',new.id,'trash_talk',new.player_initials,new.score_id) on conflict do nothing;
  elsif tg_table_name = 'arcade_community_comments' then
    insert into public.arcade_social_trophy_events(source_type,source_id,kind,player_initials)
      values('community_comment',new.id,'trash_talk',new.player_initials) on conflict do nothing;
  elsif tg_table_name = 'arcade_reaction_events' and new.event_action in ('added','changed')
        and new.new_reaction in ('heart','invader','joystick','gamepad','quarter','trophy','poop','angry') then
    insert into public.arcade_social_trophy_events(source_type,source_id,kind,player_initials,score_id,reaction,occurred_at)
      values('reaction',new.id,'give_props',new.player_initials,new.score_id,new.new_reaction,new.occurred_at) on conflict do nothing;
  end if;
  return new;
end $function$;
-- Restore only previously excluded negative reactions from the existing
-- immutable reaction journal, not from before trophy auditing was activated.
INSERT INTO public.arcade_social_trophy_events(source_type,source_id,kind,player_initials,score_id,reaction,occurred_at)
SELECT 'reaction',id,'give_props',player_initials,score_id,new_reaction,occurred_at
FROM public.arcade_reaction_events
WHERE event_action IN ('added','changed')
  AND new_reaction IN ('poop','angry')
  AND occurred_at >= TIMESTAMPTZ '2026-11-25 19:45:59+00'
  AND player_initials ~ '^[A-Z0-9 ]{1,3}$' AND btrim(player_initials) <> ''
ON CONFLICT (source_type,source_id) DO NOTHING;
