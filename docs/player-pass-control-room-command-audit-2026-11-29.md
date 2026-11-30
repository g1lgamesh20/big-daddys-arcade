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
## Follow-up source audit (main branch, 2026-11-29)
- Inspected: arcade-bulletin.yml, arcade-bulletin-manage.yml, operator-announcement.yml, monthly-game-pool-save.yml, monthly-game-categories-save.yml, arcade-label-game.yml, update-legends.yml, marquee-import.html.
- The workflow files expose manual workflow_dispatch entry points. GitHub Actions authorization, not the Player Pass menu, determines who can dispatch. Several workflows explicitly grant contents: write and commit to main; push workflows receive OneSignal REST API key from GitHub Secrets. No anonymous arcade-page dispatch endpoint was found in these inspected workflows.
- Monthly category save has a job-level confirm_save gate; monthly pool save passes confirm_replace to its Python validator; bulletin manage passes confirm_delete to its Python validator. Python validation implementations were not audited in this pass.
- Marquee Map Updater presents a browser-local JSON import and download workflow, not an automatic GitHub publishing path. It has two fetch calls; review their exact targets and all generated package data before calling it fully cleared.
- Important distinction: GitHub repo collaborators with workflow dispatch permission may be able to perform these actions independently of DON Player Pass. Enforcing DON as the *sole* operator requires GitHub repository access control and possibly additional workflow-level policy; hiding the arcade menu cannot provide that guarantee.
- Next review: GitHub collaborator permissions and workflow dispatch policy (requires operator confirmation), Python input validators, marquee fetch targets, and nonproduction end-to-end revocation tests.
