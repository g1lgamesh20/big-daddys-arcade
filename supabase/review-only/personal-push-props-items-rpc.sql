-- REVIEW ONLY. Read exactly the reserved events belonging to a claimed Props digest.
-- No private schema exposure, no browser grants, no sends.
create or replace function public.arcade_personal_push_props_items(p_digest_id bigint)
returns table(outbox_id bigint,event_key text,score_id bigint,
              recipient_player_id uuid,occurred_at timestamptz)
language sql security definer set search_path = ''
as $$
 select o.id,o.event_key,o.score_id,o.recipient_player_id,o.occurred_at
 from arcade_private.personal_push_props_digests d
 join arcade_private.personal_push_props_digest_items i on i.digest_id=d.id
 join arcade_private.personal_push_outbox o on o.id=i.outbox_id
 where p_digest_id is not null and p_digest_id>0
   and d.id=p_digest_id and d.status='reserved'
   and o.status='reserved' and o.kind='medal_props'
   and o.recipient_player_id=d.recipient_player_id
 order by o.id;
$$;
revoke all on function public.arcade_personal_push_props_items(bigint)
 from public,anon,authenticated;
grant execute on function public.arcade_personal_push_props_items(bigint)
 to service_role;
-- Caller must require exact item count == claimed digest props_count.
-- Caller must recheck each source reaction and current medal ownership.
