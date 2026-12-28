# Social trophy rules (updated December 28, 2026)

The active server-side audit records prospective activity from November 25, 2026
(19:45:59 UTC). Social initials are self-entered, not authenticated identity;
browser events cannot write a permanent trophy directly. No changes to social
posting permissions or personal push notifications.

- Separate Give Props and Trash Talk tracks, each capped at **three qualifying
  credits per player per America/New_York calendar day**.
- Milestones remain 1, 5, 10, 25, 50 and 100 cumulative credits; no consecutive-day
  requirement. Existing trophy IDs, values, dates and awards are permanent.
- Give Props accepts all eight supported reactions: heart, invader, joystick,
  gamepad, quarter, trophy, poop and angry. The approved score owner must be
  known and different from the reacting player. One score per player per day
  counts once even when an emoji is changed or removed and re-added.
  Props Machine continues to require three distinct recipients on the same day;
  positive or negative reactions qualify.
- Trash Talk includes score-specific and community-wide posts. Distinct
  server-recorded posts qualify; duplicates do not.
- After the app update, the server evaluates the retained audit history under
  the expanded rules. Previously excluded negative reactions since audit
  launch are copied idempotently from the reaction journal (see
  `docs/social-trophy-audit-2026-12-28.sql`). No pre-launch events are imported.
- The public read-only award feed remains schema version 1 with the
  `prospective_only` marker. `tools/social_trophy_sync.py` appends only missing
  IDs, never overwrites existing trophies. No pushes are initiated by this sync.

## Deployment and tests

The active Supabase Edge Function is versioned in
`supabase/functions/arcade-social-awards/`. It reads the restricted audit with
its server-side service role, resolves score ownership using the existing
approved-score feed, and returns public award rows only. The SQL file preserves
the existing trigger security context/privileges.

Run `node tools/test_social_edge_awards.mjs` for the actual Edge evaluator and
mocked endpoint; `python tools/test_social_trophy_sync.py` for safe ledger
merging; and `python tools/test_social_achievement_rules.py` for the separate
fail-closed authenticated-audit preview. The preview is not a live award job;
it requires server-verified actor and score identity, and never trusts browser
assertions.
