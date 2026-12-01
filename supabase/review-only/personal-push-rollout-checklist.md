# Player Pass personalized push — pre-release checklist

Status: REVIEW ONLY. Do not deploy, enable identity verification, or send personal pushes.

## Verified OneSignal compatibility finding — 2026-12-01
Official OneSignal docs state that turning on Token Identity Verification prevents anonymous visitors from registering push subscriptions until authenticated. Turning it off leaves External ID login impersonation possible even if the client supplies a signed JWT (the SDK does not transmit the JWT before enforcement is enabled). Therefore **do not use OneSignal.login(externalId, jwt) on the current broadcast app for security-sensitive personalized delivery**.

Approved requirements: keep the existing OneSignal app and guest broadcast subscriptions unchanged. Investigate a server-owned personal subscription registry using an ownership challenge (e.g., one-time push confirmation with short-lived server-side nonce) or a separately isolated OneSignal app whose verification setting cannot affect the broadcast app. Validate iOS PWA and Android subscription behavior before choosing. Do not deploy the draft issuer or binder as currently written.

Source: https://documentation.onesignal.com/docs/en/identity-verification

## Verified design
- OneSignal Web SDK v16 supports login(externalId, jwt) and JWT refresh, but this is NOT secure for personal targeting on the existing guest-enabled app while dashboard enforcement is off.
- JWT must be ES256, iss=OneSignal app ID, exp<=1h, identity.external_id=server-derived immutable player UUID.
- The JWT signing key must live only in Supabase Edge Function secrets, never GitHub or browser code.
- Issuer must verify Supabase user with getUser(token), find exactly one nonrevoked Player Pass device, and derive player_id from private records.
- Draft player-push-bind remains intentionally fail-closed. Do not treat a caller-provided subscription ID as ownership proof.

## Approved notification policy (2026-12-01)
- General broadcasts (daily, monthly, Thursday, Arcade News, medal celebrations) remain available to subscribed guests without Player Pass.
- Personalized trophy, welcome and future personal notifications require a verified Player Pass.
- Do not enable OneSignal app-wide identity verification if it breaks guest subscriptions. Keep legacy broadcast delivery unchanged and design personal targeting as an additive channel.
- Do not call OneSignal.login from the public page until authenticated identity-token integration and logout/revocation tests pass.

## Critical rollout blocker
OneSignal Token Identity Verification may prevent anonymous/non-Player-Pass visitors from receiving existing general push notifications. DO NOT enable the dashboard toggle until guest-notification behavior is explicitly decided and migration tests are complete.

## Tests before deployment
1. No auth, invalid token, unactivated user, revoked device: 401/403, no JWT.
2. Verified DON and POD: different immutable external IDs, ES256 JWT claims correct, expiry under 1 hour.
3. Browser OneSignal login with JWT on opted-in iPhone and Android; JWT renewal.
4. Existing broadcast/medal pushes continue to subscribed guest and signed-in devices.
5. Logout, device revocation, and switching accounts cannot keep receiving another player's personal alerts.
6. Never target by initials supplied from browser; send by server-derived verified identity only.
7. No duplicate first-time welcome push; no historical trophy replay.
8. Key absent/invalid: 503 and no OneSignal login attempted.
9. Confirm OneSignal dashboard keypair setup and app-wide toggle compatibility.
10. Stage a personal test to DON only, then POD, then all players.

Official documentation: https://documentation.onesignal.com/docs/en/identity-verification
