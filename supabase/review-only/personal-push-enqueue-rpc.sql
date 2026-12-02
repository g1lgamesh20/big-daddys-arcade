-- REVIEW ONLY: server-side, idempotent insertion of verified personal events.
-- This is not callable by anon or authenticated roles.
-- The trusted backend MUST derive payloads from iScored and the award pipeline,
-- never accept client-generated event content.
-- Immutable achievement IDs must never be assigned to two different players.\ncreate unique index if not exists personal_push_outbox_event_key_unique\n  on arcade_private.personal_push_outbox(event_key);\n\ncreate or replace function public.arcade_personal_push_enqueue_v2(
  p_event_key text,
  p_recipient_handle text,
  p_kind text,
  p_score_id bigint,
  p_title text,
  p_body text,
  p_target_url text,
  p_occurred_at timestamptz,
  p_due_at timestamptz,
  p_activation_cutoff timestamptz
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_player_id uuid;
  v_matches bigint;
  v_inserted bigint;
  v_same boolean;
begin
  if p_event_key !~ '^[a-zA-Z0-9:_-]{1,160}$'
     or p_kind not in ('achievement','medal_trash_talk','medal_props')
     or p_recipient_handle is null
     or length(trim(p_recipient_handle)) not between 1 and 24
     or p_title is null or length(p_title) not between 1 and 120
     or p_body is null or length(p_body) not between 1 and 250
     or p_target_url is null
     or p_target_url not like 'https://g1lgamesh20.github.io/big-daddys-arcade/%'
     or p_occurred_at is null or p_due_at is null
     or p_activation_cutoff is null or p_occurred_at < p_activation_cutoff
     or p_due_at < p_occurred_at
     or (p_kind <> 'achievement' and (p_score_id is null or p_score_id <= 0))
  then
    return 'rejected';
  end if;
  select count(*), (array_agg(id))[1]
    into v_matches,v_player_id
  from arcade_private.player_pass_players
  where upper(trim(iscored_handle))=upper(trim(p_recipient_handle));
  if v_matches <> 1 then return 'rejected'; end if;
  -- Reject an event key already assigned to any other player.\n  if exists (select 1 from arcade_private.personal_push_outbox\n             where event_key=p_event_key and recipient_player_id<>v_player_id) then\n    return 'rejected';\n  end if;\n  insert into arcade_private.personal_push_outbox(
    event_key,recipient_player_id,kind,score_id,title,body,
    target_url,occurred_at,due_at
  ) values (
    p_event_key,v_player_id,p_kind,p_score_id,p_title,p_body,
    p_target_url,p_occurred_at,p_due_at
  ) on conflict do nothing;
  get diagnostics v_inserted=row_count;
  if v_inserted=1 then return 'inserted'; end if;
  -- A retry is safe ONLY when its immutable source payload matches exactly.
  select (kind=p_kind and score_id is not distinct from p_score_id and
          title=p_title and body=p_body and target_url=p_target_url and
          occurred_at=p_occurred_at and due_at=p_due_at)
    into v_same
  from arcade_private.personal_push_outbox
  where event_key=p_event_key and recipient_player_id=v_player_id;
  if coalesce(v_same,false) then return 'duplicate'; end if;
  return 'rejected';
end;
$$;
revoke all on function public.arcade_personal_push_enqueue_v2(
  text,text,text,bigint,text,text,text,timestamptz,timestamptz,timestamptz
) from public,anon,authenticated;
grant execute on function public.arcade_personal_push_enqueue_v2(
  text,text,text,bigint,text,text,text,timestamptz,timestamptz,timestamptz
) to service_role;
