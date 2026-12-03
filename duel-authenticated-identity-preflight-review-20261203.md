# Duel authenticated identity preflight — review checkpoint (2026-12-03)

Added **nondeployed** `supabase/functions/duel-onesignal-identity-preflight/index.ts`.

This is a fail-closed authentication **preflight**, NOT a OneSignal JWT issuer or ownership verifier. It:
- allows only POST and the arcade's known origin (origin check is defense-in-depth, **not** authentication);
- requires a bearer token and validates it with Supabase Auth `getUser(token)`;
- rejects anonymous users;
- calls `arcade_my_player_pass_role` using the **user-scoped** client, not service-role privileges;
- rejects missing/blank verified Player Pass handles;
- returns only `eligible: true`, `identity_token_issued: false`, and a disabled status. No identity alias, subscription, token, player handle or credentials are returned;
- returns no-store responses and generic errors.

**Deployment blockers**: Verify actual staging RPC role contract and revoked-pass behavior; verify current OneSignal identity JWT claim/signature requirements and settings; choose secure server-side external-ID derivation and binding; implement provider-side subscription identity lookup and permission checks; classify private/shared devices with consent; add rate limiting and integration tests; verify staging before deployment. Existing OneSignal subscriptions must not be silently migrated or broken.

**No deployment, database changes, OneSignal requests, secrets, or notifications.**

## 2026-12-03 ES256 signing draft
The dormant Edge Function now contains a server-only ES256 signing path using pinned `jose@5.10.0`. It issues a 5-minute JWT with `iss=ONESIGNAL_APP_ID`, `exp` in Unix seconds, and `identity.external_id=arcade-pass:<verified Supabase Auth user UUID>`. The secret `ONESIGNAL_IDENTITY_VERIFICATION_PRIVATE_KEY` must remain in the server's secret store; never place it in GitHub, public pages, or logs. `DUEL_IDENTITY_ISSUANCE_ENABLED` defaults to OFF; nothing is deployed.

**Critical compatibility warning from official OneSignal docs:** Enabling the **app-wide Token Identity Verification toggle** prevents anonymous web push subscriptions and can disable existing welcome/broadcast notifications for players who never sign in. **Do not enable this toggle on the live OneSignal app.** First validate a separate staging OneSignal app or a fully migrated login flow with explicit operator approval. Merely issuing signed JWTs while the toggle is OFF does not prove device ownership.

Official source: https://documentation.onesignal.com/docs/en/identity-verification

No backend live invocation, TypeScript compile, signed-token integration test, or provider API ownership verification has been completed yet. Do not mark this feature production ready.
