# Player Pass focused release gate — 2026-11-29

Status: PREPARATION ONLY. This document is not approval to merge, publish, enable developer commands, or alter production.

## Verified
- DON's existing Player Pass remains activated; live read-only administrator page showed DON verified.
- Live sign-out removed administrator status and hid the test shortcut; subsequent GitHub sign-in restored DON status.
- Supabase Site URL corrected from localhost to arcade GitHub Pages URL; the exact administrator test page added to allowed redirects.
- Approved production SQL permission hardening for public.rls_auto_enable() was applied and verified; event trigger remains enabled.
- Operator reported a green private-preview test run for commit cb2ae21. Later commit 75ee6c7 adds legacy robot regression and requires a fresh green run.

## Release blockers / rules
1. Confirm green private-preview workflow for the current branch head, including the legacy robot regression.
2. Session expiry and actual role-revocation behavior remain unverified in live browser. Do not revoke DON's real admin role for testing; use a controlled nonproduction fixture.
3. Keep the legacy robot unlock disabled in the production release; Test Lab demos remain accessible.
4. Current PR #96 is draft, 44 changed files, marked not mergeable. Never merge it wholesale. Compare the production main baseline and extract only reviewed Player Pass files and a minimal bootstrap into a separate focused release candidate.
5. Review all developer commands and GitHub Actions authorization boundaries. The DON-only shortcut is a UI gate, not authorization for direct GitHub workflow calls. No sensitive credentials in browser.
6. Ensure the normal arcade works without a session; do not require Player Pass to view scores, submit through iScored, receive push, or use existing social features unless separately approved.
7. Test sign-out, sign-in, no session, stale async response, user mismatch, RPC failure, role revocation, and legacy robot lock in the release candidate.
8. Retire temporary public admin test pages only after their replacement is verified and the operator approves the cleanup.

## Release and rollback
- Before release, record main SHA, backup files, verify existing live workflows and notifications.
- Use a focused draft PR for review, not PR #96. Deploy only after explicit operator approval.
- After deploy, smoke test arcade home, iScored entry, OneSignal, achievements, Control Panel, DON-only shortcut, and non-DON access denial.
- Roll back to recorded main SHA if core arcade behavior or access gating fails. Do not run real operator announcements as a smoke test.
