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
