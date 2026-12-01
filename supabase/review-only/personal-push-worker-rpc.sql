-- REVIEW ONLY. Outbox worker RPCs are service_role-only.
-- Claim a due row atomically; no historical replay before p_cutoff.
create or replace function public.arcade_personal_push_claim(p_cutoff timestamptz)
returns table(id bigint, recipient_player_id uuid, kind text, title text,
              body text, target_url text, event_key text, score_id bigint, status text)
language plpgsql security definer set search_path = ''
as $$
begin
  if p_cutoff is null then
    raise exception 'Activation cutoff required';
  end if;
  return query
  with picked as (
    select o.id from arcade_private.personal_push_outbox o
    where o.status='pending' and o.kind in ('achievement','medal_trash_talk') and o.due_at<=now()
      and o.occurred_at>=p_cutoff
    order by o.due_at,o.id
    for update skip locked limit 1
  ), changed as (
    update arcade_private.personal_push_outbox o
    set status='reserved',reserved_at=now(),attempt_count=o.attempt_count+1
    from picked where o.id=picked.id
    returning o.*
  )
  select c.id,c.recipient_player_id,c.kind,c.title,c.body,c.target_url,c.event_key,c.score_id,c.status
  from changed c;
end;
$$;
create or replace function public.arcade_personal_push_finish(
  p_id bigint, p_status text, p_provider_id text default null, p_error text default null
) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_status is null or p_status not in ('sent','failed','suppressed') then
    raise exception 'Invalid status';
  end if;
  update arcade_private.personal_push_outbox
  set status=p_status,provider_notification_id=p_provider_id,
      last_error=left(p_error,500),
      sent_at=case when p_status='sent' then now() else null end
  where id=p_id and status='reserved';
  return found;
end;
$$;
revoke all on function public.arcade_personal_push_claim(timestamptz) from public,anon,authenticated;
revoke all on function public.arcade_personal_push_finish(bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.arcade_personal_push_claim(timestamptz) to service_role;
grant execute on function public.arcade_personal_push_finish(bigint,text,text,text) to service_role;
-- The sender must fail closed when cutoff is absent and must not
-- automatically retry uncertain provider results (duplicate risk).

-- medal_props is deliberately excluded until the two-hour digest sender is implemented.
