# Fight Club multiplayer rollout — release candidate
Pinned live baseline: f7b0a3f38fa1d0abf8aabd9cd2ec4caa3fa2e8b5.
Rollback/savestate: savestate-2026-12-20-pre-multiplayer. This is a source checkpoint, not a database restore.

## Release boundaries
- No deployment or live data changes from this candidate branch. The candidate catalog has state development_only and production_enabled=false, and every profile is production-disabled.
- Preserve existing seven event formats, historical results, existing Thursday schedule, awards and push dedupe.
- No separate personal trophy push pipeline or per-bonus announcement.
- Candidate CI runs only isolated fixtures, with no production credentials or provider requests.
- A profile marked dry_run has a reviewed software test path, not universal evidence of successful physical cabinet play.
- Do not turn on a format merely by merging. Review exact profile rules and initial bonus-only mix with DON. Select individual profiles explicitly. Keep all other profiles disabled. No approved percentage for the official mix.

## Preflight / deployment order
1. Run release candidate tests including the real browser test. Inspect mobile layout in the full PWA before enabling formats. Confirm current main remains compatible; refresh the candidate against any new code changes without reverting auto-generated score files.
2. Capture current deployed edge source and metadata for rollback, verify config/credentials/flags from the authorized environment. Do not create or modify event rows as a test. Verify legacy tests with both feature flags off.
3. Deploy compatible edge handler first with bonus and official gates off. Static catalog unavailable or invalid must fail closed for new formats. Verify GET and authenticated eligibility on a suitable test/staging week; do not force an official production Thursday for this check.
4. Publish only the reviewed Fight Club code changes (including index cache URL). Preserve all live score/award/notification data. Verify old formats, existing weekly schedule and public / operator display on the actual app.
5. After operator approval, release catalog (state=release, production_enabled=true) and explicitly enable approved profiles only. Set FIGHT_CLUB_MM_BONUS=true and keep FIGHT_CLUB_MM_OFFICIAL off. Test on actual Fight Club night, including replay and correction; no extra Thursday event.
6. Official selection remains off pending DON's explicit percentage approval and bonus rollout results.

## Rollback
First turn off both multiplayer flags. Keep all confirmed official and bonus records intact, including any snapshot metadata. If a code regression occurs, restore impacted code files from savestate via a reviewed forward commit and restore the predeployment edge function if necessary. Never force-reset main or revert dynamic score, award, notification state or database history. If there already are multiplayer records, preserve a compatible renderer for their immutable snapshots.
