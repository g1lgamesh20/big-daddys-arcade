# OneSignal authenticated identity integration — review checkpoint (2026-12-03)

## Confirmed direction
OneSignal Web SDK v16 uses `OneSignal.login(externalId, jwt)` when Token Identity Verification is enabled, according to OneSignal's own Website SDK migration guide: https://github.com/OneSignal/OneSignal-Website-SDK/blob/main/MIGRATION_GUIDE.md. JWT must be generated server-side and tied to an authenticated Player Pass, **never** issued for a client-supplied handle. The provider offers a subscription-to-user identity lookup endpoint `GET /apps/{app_id}/subscriptions/{subscription_id}/user/identity`, documented in OneSignal SDK API references (https://github.com/OneSignal/onesignal-node-api/blob/main/DefaultApi.md). Validate the current exact response schema and JWT signing requirements against official docs before deployment.

## Required trust chain (not implemented yet)
1. Browser authenticates with Supabase Player Pass; backend validates the Supabase access token and the active, nonrevoked Player Pass mapping.
2. Backend derives a stable, opaque external ID from the verified Supabase user ID, not a display handle; returns a short-lived OneSignal identity-verification JWT with exact provider-required claims and signature.
3. Private-device owner explicitly opts in, and the operator or an independently trusted enrollment process classifies the device. Shared arcade tablets are excluded even if signed in.
4. OneSignal SDK logs in with signed JWT; a trusted backend queries the OneSignal provider with a server-held credential and confirms the subscription's returned external ID matches the server-derived identity.
5. Backend independently checks subscription status/consent, active Player Pass, private classification, revocation, pending Duel, valid outbox lease, and fresh provider state. Only then can a service-role enrollment approval or private push be considered.
6. On sign-out/revocation, perform local opt-out and appropriate provider-side logout/disable. Verify on real test devices, including shared tablets, before enabling.

## New offline parser
`tools/duel_onesignal_identity_review.py` checks a fixture-shaped provider response's `identity.external_id` against a server-derived expected alias and confirms the authenticated user matches the verified Player Pass user. It does **not** fetch, authenticate, or cryptographically verify anything. Browser-supplied fake responses would pass if treated as trusted. This module must never be called as a standalone authorization gate.

## Blocking questions
- Exact current OneSignal response structure and identity-verification JWT claims/signing configuration.
- Whether token identity verification is enabled in the existing OneSignal app and what it does to existing anonymous push subscribers.
- Real secure server deployment, secret management, signed login and provider API integration.
- Explicit private-device classification, consent and enrollment flow for each player.

**No send path, no credentials, no live app edits, no production database changes.**
