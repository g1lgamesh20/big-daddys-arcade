# Player Pass — Developer Control Room security audit (2026-11-29)

Scope: `index.html` on `feature/player-pass-foundation-20261127`, `player-pass-admin-shortcut.js`, and the successful same-origin read-only DON tests. This is a source review, not a penetration test or a claim that backend endpoints were audited.

## Confirmed
- The Control Room template contains GitHub Actions workflow links for score refresh, monthly pool/category save, bulletin publish/edit/delete, and operator announcements; external OneSignal and Supabase dashboard links; and a marquee importer link.
- Monthly game pool/category UI edits are prepared in-browser and copied for manual submission to GitHub workflows. The browser shortcut alone does not save those changes.
- The development admin shortcut checks Supabase session, user identity and `arcade_my_player_pass_role`, requires DON plus `is_admin === true`, rechecks on click, and hides on revocation.
- Same-origin read-only tests verified DON's role and a gated shortcut in the arcade interface. The real privileged controls have **not** been exercised through Player Pass.
- The existing robot gesture is disabled in the development branch; this is a UI measure, not backend authorization.

## Security boundary and remaining work
1. **High — independently verify backend authorization.** Inspect each workflow's GitHub permission model, actor/branch restrictions and required approvals. A GitHub login in a separate tab is not equivalent to a DON-specific server authorization policy. Likewise inspect Supabase endpoints used by operator actions. Do not claim that hiding the Control Room protects a direct URL.
2. **High — check public routes.** `marquee-import.html` is a direct URL. Decide whether it must be DON-only; if so, enforce access on any write API/server operation. UI-only hiding cannot secure a public static page.
3. **Medium — avoid exposing live privileged controls in a public test page.** Keep full integration tests read-only until backend checks are confirmed. Do not move the full template into the temporary public preview.
4. **Medium — test session transitions.** Sign out, expired session, alternate GitHub user, RPC errors and role revocation must conceal the shortcut and close the room. Automated mock coverage exists; live revocation and other-user testing remain unverified.
5. **Medium — review operator data paths.** Verify that copy/export operations do not leak credentials, and that operator-only backend requests reject non-admin identities even when called outside the UI.
6. **Low — retire temporary pages.** Remove `player-pass-admin-integration-test.html` and `player-pass-arcade-preview.html` after tests. Review earlier `player-pass-test.html` for retirement once rollout is complete.

## Release gate
Do not merge the Player Pass development branch or enable real Control Room commands until the backend authorization review is complete and documented. Keep the existing arcade homepage unchanged. 


## Phase 2 — live GitHub workflow source review (2026-11-29)

Reviewed the `main` versions of:
`.github/workflows/monthly-game-categories-save.yml`,
`monthly-game-pool-save.yml`,
`arcade-label-game.yml`,
`arcade-bulletin.yml`,
`arcade-bulletin-manage.yml`,
`operator-announcement.yml`,
`update-legends.yml`, and `marquee-import.html`.

- All seven operator-triggerable workflows expose `workflow_dispatch`. GitHub Actions permission to dispatch and repository access remain the authorization boundary; none of these workflow definitions checks a Supabase DON Player Pass JWT or `arcade_my_player_pass_role`. Do not claim they are DON-only. GitHub repository permissions must be separately reviewed with the owner.
- Category save has `confirm_save` at job level; pool save uses a `confirm_replace` input consumed by the Python validator; bulletin management passes `confirm_delete` to its Python handler. These are confirmation controls, **not authentication**. Python validation logic has not yet been audited.
- The publish bulletin workflow writes `arcade-news.json` to main and can send OneSignal push using `secrets.ONESIGNAL_REST_API_KEY`. The separate operator-announcement workflow sends push with the same secret but has only `contents: read`. Secrets are referenced via GitHub Actions, not embedded in the browser markup inspected.
- Monthly game category/pool/label workflows have `contents: write` and commit to main. Refresh scores runs both on schedule and by manual dispatch, with `contents: write`. Changes should not be made to these live workflows solely for Player Pass testing.
- `marquee-import.html` is directly reachable as a static page; it fetches published game data and creates a local JSON download. Source inspected contains no write API or GitHub credential. It is a convenience utility, **not a DON-secured page**. Publishing a package still requires a separate privileged action.
- The current DON-only shortcut therefore protects **discovery of UI controls**, not GitHub workflow execution. This is acceptable only if repository access itself is appropriately restricted, and must be explained accurately in rollout documentation.

**Open review gates:** verify GitHub collaborator/team and Actions permissions, inspect Python command handlers and any Supabase operator endpoints, review branch protections and secret exposure, and test sign-out/revocation in the integrated UI. No production workflows or homepage changed during this audit.


## Phase 3 — command handlers and live Supabase source review (2026-11-29)

Reviewed `tools/save_arcade_bulletin.py`, `manage_arcade_bulletin.py`, `send_operator_announcement.py`, `save_monthly_game_pool.py`, `batch_label_arcade_games.py`, `label_arcade_game.py` from `main`; deployed Edge Functions `player-pass-operator` v4 and `player-pass-redeem` v4; live `public.arcade_my_player_pass_role()` and `public.rls_auto_enable()` definitions; and live Supabase security advisors. **No production writes performed.**

- Bulletin create/edit/delete enforce title/message lengths and valid IDs; delete requires explicit confirmation. The Python handlers rely on authenticated GitHub workflow dispatch, not a DON-specific check.
- Monthly exclusions validate catalog IDs, duplicates and explicit confirmation; category handlers validate IDs and category allowlists. None independently authenticate DON when run outside the GitHub Actions trust boundary.
- Push sender uses the GitHub secret `ONESIGNAL_REST_API_KEY`, validates message sizes, sends to the `All` OneSignal segment, and does not expose the secret in output. Any repository collaborator permitted to dispatch the workflow may be able to send push: verify repository permissions.
- Deployed `player-pass-operator` v4 has `verify_jwt=true`; validates bearer token via `auth.getUser`, immutable operator user ID, GitHub provider and active server-side admin role RPC before issuing. The code comments say “DRAFT ONLY; not deployed” despite the function being ACTIVE: **stale comments**.
- Deployed `player-pass-redeem` v4 has `verify_jwt=true`, validates authenticated identity, requires the configured operator UUID for DON, performs server-side Turnstile Siteverify with expected hostname, then uses limited database redemption RPC. Its “NOT DEPLOYED” source comment is also stale.
- The role lookup `public.arcade_my_player_pass_role()` is SECURITY DEFINER with `search_path=''`, limited to `authenticated` EXECUTE; filters on `auth.uid()`, non-revoked binding and server-side DON admin record. Supabase warns because authenticated users can execute it; this is intentional for self-service role discovery, though its implementation still deserves least-privilege review.
- **Action required:** Supabase security advisor flags `public.rls_auto_enable()` as an exposed SECURITY DEFINER function executable by both `anon` and `authenticated` (default `PUBLIC` EXECUTE). Definition is an event-trigger helper using `pg_event_trigger_ddl_commands()`; no legitimate client-side RPC caller identified. Recommend a reviewed, least-privilege migration to revoke EXECUTE from `PUBLIC`, `anon`, `authenticated`, retaining necessary database owner access; test that event-trigger operation remains intact. **Do not make this production permission change without explicit approval and verification.**
- Security advisor also reports 16 `rls_enabled_no_policy` informational findings, mostly intentionally private/service-managed tables, and leaked-password protection disabled; these are separate from Player Pass rollout and should be triaged without blindly granting public policies.
- **Unresolved:** GitHub collaborator/Actions permissions, operator endpoint anti-automation gate for four-character issuance codes, SQL RPC permissions for issuance/redemption, and live sign-out/revocation behavior. Source review alone is not a full security certification.

## Phase 4 — current permission verification and session-race hardening (2026-11-29)

- GitHub repository metadata confirms `g1lgamesh20` has administrator permissions. Operator reports they are the sole person with repository access. The connector cannot independently enumerate all collaborators, installed GitHub Apps, deploy keys, or other credentials; do not present the owner permission check as a full collaborator audit.
- Read-only SQL confirmed `arcade_issue_player_pass` and `arcade_redeem_player_pass_limited` deny `anon` and `authenticated` EXECUTE, and allow `service_role`. `arcade_my_player_pass_role` allows `authenticated` only; this is intentional for role discovery. `public.rls_auto_enable()` allows `anon`, `authenticated`, and `service_role` EXECUTE and is installed as the enabled `ensure_rls` `ddl_command_end` event-trigger handler.
- Proposed permission hardening, **NOT YET APPLIED**: review `REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;` with the operator before executing on production. Check trigger behavior and permissions afterward; preserve database owner/event trigger execution. No DDL or GRANT/REVOKE executed in this audit.
- Development shortcut now rejects superseded session/user/RPC responses and prevents superseded click authorization from reopening the room. Added a sign-out race regression and corrected its newline formatting. New test execution is still pending: no completed GitHub workflow was returned for commit `1e27782`; the subsequent test correction is `93ba346`.
- Remaining release blockers: run offline test suite, verify live sign-out/session expiry/revocation, review actual GitHub collaborators/Apps/keys in GitHub Settings, and obtain explicit production change approval before modifying database permissions or enabling the Control Room.

## Approved production permission hardening (2026-11-29)

Operator explicitly approved revoking public and authenticated execution on `public.rls_auto_enable()`. Applied `REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;` to live Supabase project `jrqzwlowxofnyqpmjgkg`. Independent follow-up SQL verified `anon=false`, `authenticated=false`, `service_role=false`, `postgres=true` for function EXECUTE. The `ensure_rls` `ddl_command_end` event trigger remains enabled (`evtenabled='O'`) and points to `rls_auto_enable()`. No test DDL was performed, so runtime event-trigger behavior is not yet independently exercised. No other production database permissions were changed.
