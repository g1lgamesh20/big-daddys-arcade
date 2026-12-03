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
