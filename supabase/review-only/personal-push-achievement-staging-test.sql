-- STAGING ONLY, REVIEW ONLY. Synthetic verified trophy outbox integration test.
-- Execute as one transaction; all inserts are rolled back. Never sends OneSignal.
begin;
do $$
declare
  p uuid;
  first_result text;
  second_result text;
  rejected_result text;
  count_rows integer;
begin
  insert into arcade_private.player_pass_players(iscored_handle)
  values('TESTTROPHYQA') returning id into p;

  select public.arcade_personal_push_enqueue_v2(
    'achievement:qa:20261202:one','TESTTROPHYQA','achievement',null,
    'ACHIEVEMENT UNLOCKED','You earned Daily Champion in the Hall of Legends!',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',
    '2026-12-02T15:00:00Z','2026-12-02T15:00:00Z','2026-12-01T00:00:00Z'
  ) into first_result;
  select public.arcade_personal_push_enqueue_v2(
    'achievement:qa:20261202:one','TESTTROPHYQA','achievement',null,
    'ACHIEVEMENT UNLOCKED','You earned Daily Champion in the Hall of Legends!',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',
    '2026-12-02T15:00:00Z','2026-12-02T15:00:00Z','2026-12-01T00:00:00Z'
  ) into second_result;
  select public.arcade_personal_push_enqueue_v2(
    'achievement:qa:20261202:old','TESTTROPHYQA','achievement',null,
    'ACHIEVEMENT UNLOCKED','Old trophy',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',
    '2026-11-20T15:00:00Z','2026-11-20T15:00:00Z','2026-12-01T00:00:00Z'
  ) into rejected_result;

  select count(*) into count_rows
  from arcade_private.personal_push_outbox
  where recipient_player_id=p and event_key like 'achievement:qa:20261202:%';

  if first_result <> 'inserted' or second_result <> 'duplicate'
     or rejected_result <> 'rejected' or count_rows <> 1 then
    raise exception 'FAIL trophy outbox staging integration';
  end if;
end $$;
select 'PASS: trophy inserted once; duplicate suppressed; historical rejected; rollback follows' as result;
rollback;
