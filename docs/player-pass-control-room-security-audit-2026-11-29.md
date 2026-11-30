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
