# CHALLENGE YOUR RIVAL!!! — Phase 1 checkpoint (DRAFT ONLY)

Source of truth: November 27 Project Bible v12 and the user's December 1 title/icon/SFX decisions. This branch starts from main, not personal-push PR #107. No deployment, live UI changes, database migrations, push sends or actual audio assets.

## Confirmed design
- Main-page challenge entry below Trash Talk All. Challenger chooses a verified Player Pass opponent and an existing iScored game; reviews honor oath; issues public callout.
- Thursday Duel Night; one actual attempt, one credit, no continues or retries; remote play permitted. Challenges issued Monday–Wednesday are due at the upcoming Thursday midnight Eastern; Thursday–Sunday challenges are due the following Thursday midnight Eastern. Play may occur any time after acceptance, including remotely. Qualifying scores must be submitted before the Friday 00:00:00 Eastern boundary (the end of Thursday); approvals after the cutoff retain original submission time. Friday 9:00 AM Eastern is results announcement only, delayed if on-time scores await approval.
- Response restricted to authenticated challenged player; never trust browser-selected identity. Approved fresh Duel scores and photo proof required. Old personal bests are not Duel attempts.
- Accept: shield 🛡️ and steel-on-steel clang after confirmed acceptance. Win: crossed swords ⚔️. Decline: chicken 🐔, clucking SFX and “YOU TALKED THE TALK… THEN BAWKED THE BAWK!”. Accepted but no qualifying score: ghost 👻. Nonresponse alone is never Ghost.
- Fair-notice safeguard: no automatic Chicken for unanswered Thursday-issued challenges; a push alone does not prove notice. Operator may reverse unfair badges.
- Temporary reputation icons expire after three calendar months or clear on qualifying later completed Duel; preserve permanent historical results and earned achievements.
- Approved Duel achievements include YOU PICKED THE WRONG GUY!, WHO YA GONNA CALL?! and seven named awards in Bible v10. No PAPA scoring changes.

## Implemented in this branch
- `duel-mode-policy.js`: pure proposal validation, server-identity response gate, and reaction metadata. No side effects.
- `tests/duel-mode-policy.test.mjs`: five offline tests. Tests are **not** database or browser tests.

## Still to design/test before release
- Acceptance window, response deadline, ties, unusual game score direction, operator reversal and fair notice.
- Secure Supabase schema, service-role and Player Pass RLS boundaries, atomic challenge state transitions, idempotent OneSignal callouts, score assignment and historical snapshot.
- Actual interface, sounds, badges, score authority, moderation, test deployments and device tests.
- No default deadline is authorized for production; policy requires a caller-provided explicit deadline pending operator decision.

## Progress checks
At each phase report: committed code, offline CI status, staging status, production status and remaining decisions. Never label a draft as live.
