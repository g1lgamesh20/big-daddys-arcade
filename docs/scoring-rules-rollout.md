# iScored comparison rules — stage 1, December 21 2026

The public metadata sync contains 335 games: 330 descending numeric points,
three ascending times, one ascending numeric score, one win/loss game.
The source is the approved iScored metadata, keyed by game ID. Elapsed times
are integer milliseconds; comparisons use raw integers and UI/push displays
use minutes:seconds.milliseconds.

## Prepared numeric stage
- One comparator for standings/PAPA, medals and records, Daily/Thursday
  numeric results, personal bests and Gold-derived/score-comparison secrets.
- Normal-point tie and PAPA rules are unchanged. No score/award/alert data
  was modified in this patch. Previously known score IDs cannot alert again.
- A previous Gold baseline marked with a different scoring rule (or unmarked
  for a lower-is-better game) is silently rebaselined rather than interpreted
  as an achievement. Old Gold transitions are retained but not accepted as
  new evidence for a different rule. Existing permanent awards remain intact.
- Previously locked lower-is-better Daily targets without the correct rule
  are held for review; no historical championship awards are created from
  corrected scoring before December 22 ET. Personal best improvements for
  corrected games count prospectively from December 22 ET, with old approved
  observations still usable as comparison baselines.
- The scoreboard refresh checks that the metadata covers every score game ID;
  if needed it runs the validated full inventory sync before publication.
- Pong is held out of generic numeric ranking and new Daily/Thursday selection
  until explicit win/loss evidence and its end-to-end ranking semantics are
  verified. Existing Pong Perfection code is untouched.

## Live read-only comparison
715 approved score rows, 298 scored games, 15 players, zero unknown game IDs.
Dragster: FO first, MAB second, SPC third, all measured 6.01 seconds. The stored 6010/6011/6012 suffix preserves the operator-approved earliest-achieved ordering; it is not a measured millisecond. Barnstorming: VJG 37.710
seconds rather than VJG 57.890. VIRTUA RACING: VJG 2:48.460. Golden Tee Fore:
VJG 79. Corrected PAPA estimate FO +15, SPC -15; other players unchanged.

## Remaining integrations
- Duel Mode: server-side DB winner/roast/reputation/permanent achievement
  paths, first-credit evidence (retain first-credit rule), best-at-issue,
  underdog/Fatality and formatted push/display. Requires coordinated
  Supabase migration/Edge Function verification. No schema or worker changes
  in this stage.
- Paused Monthly Challenge: lower-is-better benchmark policy must be agreed;
  average, ranking, podium and release controls need review before resume.
- Pong: explicit first match evidence and verified iScored ordering; wire
  that ranking into PAPA/medals/challenges where appropriate without guessing.
- Fight Club: current five nonstandard games are all unassigned, so the
  upcoming December 17 event pool is unaffected.
- Historical awards/alerts remain permanent; reclassification/backfill is a
  separate operator-reviewed decision. The live VJG score correction must
  not mutate the immutable evidence journal without exact approved old/new
  evidence.

## Tests
Offline regression plus read-only current-feed ranking comparison. The
pre-existing monthly snapshot retry tests fail when Monthly is paused;
confirmed on clean main before this patch. No notification, fake score,
or live trophy issuance was performed during testing.
