# Developer Control Room command authorization audit — 2026-11-29

Scope: focused release candidate PR #99, existing index.html Developer Control Room template and Player Pass shortcut. Read-only review of command markup; no workflows were run.

## Findings
- The legacy robot gesture is disabled in the focused candidate; the Space Invader Test Lab gesture remains.
- The DON shortcut verifies an authenticated session, matching user identity, nonexpired expires_at, and the server RPC role (iscored_handle DON, is_admin true). It rechecks on click and hides on auth changes. These are UI access controls; browser markup can always be inspected by a visitor.
- The Control Room template contains GitHub Actions links for monthly game eligibility/category saving, score refresh, arcade news editing/deleting/publishing, and operator announcements. Each link opens a GitHub page; it does not dispatch the workflow from the arcade client. The actual authorization boundary is GitHub account/repository permissions and the workflow configuration.
- Additional links open Marquee Map Updater, OneSignal dashboard, and Supabase dashboard. These external tools must independently authenticate and authorize the user. Hiding a link cannot protect a tool that is public or misconfigured.
- Copy buttons prepare monthly exclusion/category data for a manually launched GitHub workflow. No direct production write was observed in the template markup. The linked marquee-import.html page was not audited here; treat its own access controls separately.
- No GitHub token or direct api.github.com workflow dispatch appears in the inspected index.html.

## Before approval
1. Independently review linked GitHub workflow permissions, required inputs, and secrets; do not assume link concealment protects a workflow.
2. Review marquee-import.html and its backing APIs independently.
3. Confirm all Supabase privileged mutations enforce immutable DON Auth ID and role server-side; UI-only role checks are insufficient.
4. Test actual session expiry and revocation with safe nonproduction fixtures, plus ordinary-visitor arcade smoke tests.
5. Re-run the focused workflow after the Control Room copy change and obtain operator approval before any production merge.

Status: CONDITIONAL / NOT PRODUCTION APPROVED.