-- STAGING ONLY. Run as one transaction. All synthetic rows roll back.
-- Regression: one immutable trophy event key must belong to one player only.
begin;
do $$
declare a uuid; b uuid; first_result text; replay_result text; wrong_player_result text; n int;
begin
  insert into arcade_private.player_pass_players(iscored_handle)
    values ('TESTTROPHYQA') returning id into a;
  insert into arcade_private.player_pass_players(iscored_handle)
    values ('TESTTROPHYQB') returning id into b;
  select public.arcade_personal_push_enqueue_v2(
    'achievement:qa:cross-player','TESTTROPHYQA','achievement',null,
    'Trophy','Trophy for A',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',
    '2026-12-02T15:00:00Z','2026-12-02T15:00:00Z','2026-12-01T00:00:00Z'
  ) into first_result;
  select public.arcade_personal_push_enqueue_v2(
    'achievement:qa:cross-player','TESTTROPHYQA','achievement',null,
    'Trophy','Trophy for A',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',
    '2026-12-02T15:00:00Z','2026-12-02T15:00:00Z','2026-12-01T00:00:00Z'
  ) into replay_result;
  select public.arcade_personal_push_enqueue_v2(
    'achievement:qa:cross-player','TESTTROPHYQB','achievement',null,
    'Trophy','Trophy for A',
    'https://g1lgamesh20.github.io/big-daddys-arcade/#achievements',
    '2026-12-02T15:00:00Z','2026-12-02T15:00:00Z','2026-12-01T00:00:00Z'
  ) into wrong_player_result;
  select count(*) into n from arcade_private.personal_push_outbox
    where event_key='achievement:qa:cross-player';
  if first_result <> 'inserted' or replay_result <> 'duplicate'
    or wrong_player_result <> 'rejected' or n <> 1 then
    raise exception 'Cross-recipient trophy regression failed';
  end if;
end $$;
rollback;
