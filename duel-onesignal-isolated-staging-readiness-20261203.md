# Duel Mode — isolated OneSignal staging readiness gate (2026-12-03)

**Status:** DOCUMENTATION / REVIEW ONLY. No staging OneSignal app has been confirmed, no token-identity verification has been enabled, no Edge Function deployed, no secrets installed, no push sent.

## Hard isolation boundary
- Existing production OneSignal app ID: `6aca5b1a-5845-489a-a739-4d979d7f7cb4`. **Never** enable app-wide Token Identity Verification on this app as a staging experiment; existing anonymous arcade subscribers, welcome push and broadcasts may be affected.
- Existing production Supabase project: `jrqzwlowxofnyqpmjgkg`. **Never** deploy the Duel issuer here.
- Allowed staging Supabase origin in code: `https://ndpqwuqphxezbrvqboyw.supabase.co`. This is an allowlist, not evidence of deployment.
- Dedicated staging OneSignal app ID **must differ** from production. It is **not yet supplied or verified**.
- GitHub development branch: `duel-mode-phase1-20261201`; do not merge its stale `index.html` into production.

## Before any provider interaction
1. Operator creates or identifies a **separate** OneSignal staging app, isolated from live subscribers and from the live arcade site. Record only its non-secret app ID in the review notes.
2. Confirm OneSignal's current official identity verification JWT schema, ES256 key configuration, SDK v16 `login(externalId, jwt)` behavior and provider subscription-identity REST response shape. The offline JOSE tests prove our signature mechanics, **not provider acceptance**.
3. Use synthetic test Player Pass identities and explicit private test devices only; exclude the shared arcade tablet and production subscribers.
4. Plan how the staging site uses the staging OneSignal app. The production GitHub Pages origin is currently the Edge Function's sole accepted origin: **do not use the live site as a staging integration harness**. A separate staging origin needs a reviewed code change and tests before deployment.
5. Require documented operator approval before creating external staging resources, configuring secrets, enabling provider identity verification, deploying an Edge Function, enrolling devices, or sending test push.
6. Never place OneSignal API credentials, private signing keys, Supabase secret/service keys, JWTs or player identifiers in GitHub files, CI logs, screenshots, or chat output.

## Current code gates
- `DUEL_IDENTITY_ISSUANCE_ENABLED` defaults OFF.
- `SUPABASE_URL` must match the staging project exactly.
- `DUEL_STAGING_ONESIGNAL_APP_ID` must be nonempty and not equal the production app ID.
- `DUEL_STAGING_PROVIDER_VERIFICATION_CONFIRMED` is an operator-controlled configuration switch, **not evidence of provider identity verification**.
- `ONESIGNAL_IDENTITY_VERIFICATION_PRIVATE_KEY` must be server-side and suitable for ES256.
- `arcade_duel_my_verified_identity` must be deployed and independently checked for revoked/anonymous Player Pass behavior in staging before issuance.
- No actual provider REST lookup, subscription owner attestation, enrollment approval, private push send, or token identity verification is implemented in this Edge Function.

## Evidence required before lifting each gate
| Gate | Required evidence | Current state |
|---|---|---|
| Actual issuer compiles | GitHub Actions Deno check | Passed, run #29 |
| Actual signer verifies and rejects tampering | Deno ephemeral-key tests | Passed, run #29 |
| HTTP guards reject unauthorized requests | Deno no-network handler tests | Passed, run #29 |
| Dedicated staging OneSignal app | Operator confirms app ID, separate subscribers | **Blocked** |
| Staging browser origin and SDK isolation | Reviewed test origin, separate app, device matrix | **Blocked** |
| Provider accepts signed identity | Staging-only SDK login with signed JWT and provider verification | **Blocked** |
| Subscription identity matches Player Pass | Server-held REST credential and fresh provider lookup | **Blocked** |
| Private-device consent and shared-tablet exclusion | Independent evidence and revoke tests | **Blocked** |
| Staging push delivery | Explicitly authorized synthetic test device only | **Blocked** |

## First safe next step
Ask operator whether a **separate OneSignal staging app already exists**. If not, provide exact setup guidance and request approval before interacting with the provider. Independently review the current OneSignal docs and update the expected token/lookup contracts. Do not turn on production app-wide identity verification.

**No production changes or notifications authorized by this document.**
