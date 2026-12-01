# Personalized notifications — zero-extra-steps Player Pass plan

Status: DRAFT / NOT DEPLOYED. Operator approved this user experience on 2026-12-01.

## Non-negotiable experience
- Player Pass is activated **once** with the existing operator-issued code.
- Returning players are recognized from their existing Supabase session.
- Enabling general notifications is the only browser permission interaction.
- No second verification code, no confirmation push, no additional account registration.
- Guests continue receiving general arcade broadcasts with no Player Pass.
- Personal achievement pushes require a verified, active Player Pass.
- No welcome push or historical trophy replay on enrollment.

## Current architecture
- Production OneSignal app handles existing broadcasts. Preserve its SDK initialization, bell, worker and app-wide settings.
- Supabase private Player Pass device records establish authenticated player identity.
- OneSignal Web SDK exposes PushSubscription.id to the current browser.
- A future server-side registry can associate that ID with the authenticated active device. Only the backend may derive player_id; client-provided initials are ignored.
- At send time, server checks active device and subscription opt-in/revocation before selecting recipients.
- Never use unverified OneSignal external_id login for personal targeting on the guest-enabled app.

## Security issue to resolve before enabling automatic binding
The OneSignal subscription ID is a bearer-like identifier, **not cryptographic proof of possession**. A malicious authenticated player who learns another subscription ID could submit it. We must not claim the existing Player Pass code alone proves ownership of a OneSignal subscription. Investigate whether OneSignal's API offers a server-verifiable possession signal that needs **no user interaction**, or whether an isolated verified personal-notification app can coexist with the guest broadcast app on iOS/Android PWAs. Until then, draft binder must fail closed and personal sends must remain disabled.

## Automatic binding threat model and required safeguards
- **Client impersonation:** A valid Player Pass session does not attest that a supplied OneSignal subscription ID belongs to that device. Treat the ID as untrusted until provider-backed ownership can be established.
- **Guest protection:** Do not enable OneSignal identity verification globally on the existing broadcast app or call OneSignal.login for security-sensitive targeting without enforcement.
- **Account switching:** Old bindings must be invalidated when the previous Player Pass is revoked or the device changes account; logout alone is not proof of device revocation. No personal pushes may be sent to stale bindings.
- **Opt-out:** PushSubscription.optedIn can change independently of Player Pass. The sender must check current subscription eligibility, not rely on enrollment-time state.
- **Device loss:** Operator revocation must immediately exclude associated subscriptions at send time.
- **Concurrency:** Only a verified server-side binding transaction may assign a subscription. Prevent reassignment between players without explicit ownership evidence.
- **Delivery privacy:** Never send personal achievements to broad OneSignal segments or tags that public clients can modify.
- **SDK behavior:** Verify OneSignal SDK's iOS PWA and Android subscription identity lifecycle before enabling the draft module.

## Rollout checklist
1. Confirm guest broadcast, Medal Club and Arcade News delivery remain unchanged.
2. Verify DON's and POD's existing Player Pass sessions restore normally.
3. Validate subscription ID change and logout/device revocation lifecycle.
4. Implement and test invisible, server-verifiable subscription association without a second code.
5. Verify a second account cannot claim another account's subscription.
6. Test opt-out, account switching, Android and iPhone PWA behavior.
7. Test DON-only personal notification; then POD; then opt-in rollout.
8. Do not send historical trophy events.

## Implementation status
- Private subscription registry: review-only SQL.
- Binding endpoint: intentionally fail-closed (501).
- No second-code schema or identity JWT issuer retained.
- No production schema changes, deployments or pushes.
