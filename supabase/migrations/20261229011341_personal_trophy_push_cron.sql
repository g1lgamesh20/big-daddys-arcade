-- Independent five-minute personal trophy recovery/delivery; secrets are never placed in cron SQL.
create table arcade_private.personal_push_cron_nonce (
 nonce_hash text primary key,
 expires_at timestamptz not null,
 consumed_at timestamptz
);
alter table arcade_private.personal_push_cron_nonce enable row level security;
revoke all on arcade_private.personal_push_cron_nonce from public, anon, authenticated;
create function public.arcade_personal_push_cron_claim(p_nonce text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_nonce is null or p_nonce !~ '^[a-f0-9]{64}$' then return false; end if;
 update arcade_private.personal_push_cron_nonce
 set consumed_at=pg_catalog.now()
 where nonce_hash=pg_catalog.encode(extensions.digest(p_nonce,'sha256'),'hex')
 and consumed_at is null and expires_at>pg_catalog.now();
 return found;
end;
$$;
revoke all on function public.arcade_personal_push_cron_claim(text) from public,anon,authenticated;
grant execute on function public.arcade_personal_push_cron_claim(text) to service_role;

create function public.arcade_personal_push_scan_state(p_floor timestamptz)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'keys',coalesce((select jsonb_agg(o.event_key) from arcade_private.personal_push_outbox o where o.kind='achievement'),'[]'::jsonb),
  'players',coalesce((select jsonb_agg(p.iscored_handle) from arcade_private.player_pass_players p),'[]'::jsonb),
  'trivia',coalesce((select jsonb_agg(to_jsonb(a)) from (
    select t.type,t.player,t.date,t.verified_at,t.event_year
    from public.arcade_trivia_awards t
    where t.verified_at>=greatest(p_floor,'2026-12-27T00:00:00Z'::timestamptz)
    and not exists (
      select 1 from arcade_private.personal_push_outbox o
      where o.event_key='achievement:'||t.type||':'||t.player||
        case when t.type='trivia_year_360' then ':'||t.event_year::text else '' end
    )
    order by t.verified_at,t.type,t.player limit 500
   ) a),'[]'::jsonb),
  'hero',coalesce((select jsonb_agg(to_jsonb(a)) from public.arcade_guy_night_permanent_awards() a
    where a.verified_at>=greatest(p_floor,'2026-12-27T00:00:00Z'::timestamptz)
      and not exists(select 1 from arcade_private.personal_push_outbox o where o.event_key='achievement:'||a.id)),'[]'::jsonb)
 );
$$;
revoke all on function public.arcade_personal_push_scan_state(timestamptz) from public,anon,authenticated;
grant execute on function public.arcade_personal_push_scan_state(timestamptz) to service_role;

create function arcade_private.personal_push_cron_request()
returns bigint language plpgsql security definer set search_path='' as $$
declare n text:=pg_catalog.replace(pg_catalog.gen_random_uuid()::text,'-','')||pg_catalog.replace(pg_catalog.gen_random_uuid()::text,'-','');
        request_id bigint;
begin
 delete from arcade_private.personal_push_cron_nonce where expires_at<pg_catalog.now()-interval '10 minutes';
 insert into arcade_private.personal_push_cron_nonce(nonce_hash,expires_at)
 values(pg_catalog.encode(extensions.digest(n,'sha256'),'hex'),pg_catalog.now()+interval '2 minutes');
 select net.http_post(
  url:='https://jrqzwlowxofnyqpmjgkg.supabase.co/functions/v1/personal-push-worker',
  headers:=jsonb_build_object('Content-Type','application/json','x-arcade-cron-nonce',n),
  body:='{}'::jsonb,timeout_milliseconds:=60000
 ) into request_id;
 return request_id;
end;
$$;
revoke all on function arcade_private.personal_push_cron_request() from public,anon,authenticated,service_role;
select cron.schedule('arcade-personal-trophy-push-every-five-minutes','*/5 * * * *','select arcade_private.personal_push_cron_request()');
