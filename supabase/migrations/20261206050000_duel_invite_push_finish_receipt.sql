create or replace function public.arcade_duel_finish_push(p_event_key text,p_provider_id text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_provider_id is null or length(trim(p_provider_id))=0 or length(p_provider_id)>200 then return false; end if;
 update public.arcade_duel_notification_outbox set delivered_at=now(),provider_id=p_provider_id where event_key=p_event_key and event_type='duel-invitation' and claimed_at is not null and delivered_at is null;
 return found;
end; $$;
revoke all on function public.arcade_duel_finish_push(text,text) from public,anon,authenticated;
grant execute on function public.arcade_duel_finish_push(text,text) to service_role;