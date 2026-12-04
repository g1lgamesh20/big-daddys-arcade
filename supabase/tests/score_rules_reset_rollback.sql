begin;
do $test$
declare original uuid; changed uuid; cnt int; donor uuid; anon_denied boolean := false;
begin
 select revision into original from public.arcade_score_rules_state where singleton;
 select d.auth_user_id into donor from arcade_private.player_pass_devices d
 join arcade_private.player_pass_players p on p.id=d.player_id
 where p.iscored_handle='DON' and d.revoked_at is null and public.arcade_operator_is_active_admin(d.auth_user_id) limit 1;
 if donor is null then raise exception 'No verified operator fixture'; end if;
 execute 'set local role anon';
 if (select revision from public.arcade_score_rules_state where singleton) is distinct from original then raise exception 'anon read failed'; end if;
 begin
 update public.arcade_score_rules_state set revision=gen_random_uuid() where singleton;
 exception when insufficient_privilege then anon_denied:=true; end;
 if not anon_denied then raise exception 'anon write permitted'; end if;
 execute 'reset role';
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 update public.arcade_score_rules_state set revision=original where singleton;
 get diagnostics cnt=row_count;
 if cnt<>0 then raise exception 'non-DON write permitted'; end if;
 perform set_config('request.jwt.claim.sub',donor::text,true);
 update public.arcade_score_rules_state set revision=original where singleton returning revision into changed;
 if changed is null or changed=original then raise exception 'DON reset did not rotate revision'; end if;
 update public.arcade_score_rules_state set revision=original where singleton returning revision into original;
 if original=changed then raise exception 'second reset did not rotate revision'; end if;
 execute 'reset role';
end;
$test$;
rollback;
select 'PASS: public read, anon denied, non-DON denied, verified DON reset twice; transaction rolled back' as result;