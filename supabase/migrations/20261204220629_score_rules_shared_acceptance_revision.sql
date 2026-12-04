create table public.arcade_score_rules_state (
 singleton boolean primary key default true check (singleton),
 revision uuid not null default gen_random_uuid(),
 reset_at timestamptz not null default now()
);
alter table public.arcade_score_rules_state enable row level security;
revoke all on public.arcade_score_rules_state from public, anon, authenticated;
grant select on public.arcade_score_rules_state to anon, authenticated;
grant update (revision) on public.arcade_score_rules_state to authenticated;
create policy score_rules_read on public.arcade_score_rules_state for select to anon, authenticated using (true);
create policy score_rules_don_reset on public.arcade_score_rules_state for update to authenticated
 using ((select exists(select 1 from public.arcade_my_player_pass_role() where iscored_handle='DON' and is_admin=true)))
 with check ((select exists(select 1 from public.arcade_my_player_pass_role() where iscored_handle='DON' and is_admin=true)));
create function arcade_private.rotate_score_rules_revision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 new.revision := pg_catalog.gen_random_uuid();
 new.reset_at := pg_catalog.clock_timestamp();
 return new;
end;
$$;
revoke all on function arcade_private.rotate_score_rules_revision() from public, anon, authenticated;
create trigger score_rules_rotate before update on public.arcade_score_rules_state
for each row execute function arcade_private.rotate_score_rules_revision();
insert into public.arcade_score_rules_state(singleton) values (true);
comment on table public.arcade_score_rules_state is 'Public non-personal shared acceptance revision. Only verified active DON GitHub operator may rotate it; no push or other side effect.';
