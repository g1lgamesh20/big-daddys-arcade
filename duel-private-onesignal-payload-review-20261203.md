# Duel private OneSignal payload — review checkpoint (2026-12-03)

Added:
- `tools/duel_private_push_payload_review.py`: **no-network, no-send** private-target-only payload constructor using `include_subscription_ids`, stable UUIDv5 event idempotency, generic lock-screen text, and strict fail-closed validation. Never uses `included_segments` or broadcast aliases.
- `tests/test_duel_private_push_payload.py`: five offline unittest cases for exact recipient targeting, no broadcast fallback, shared tablet exclusion, duplicate and malformed ID rejection, and stable idempotency.

**Validation status:** Source and tests committed. The Python tests have **not been executed** in this checkpoint because the GitHub branch source could not be downloaded into the isolated test container (network DNS unavailable). Do not report these tests as passing yet.

## Launch blockers
- The `verified_private_ids` argument is a trusted-backend contract, not proof: caller must fetch lease-validated service-role targets and independently verify ownership, consent, and private device status. A caller that passes untrusted client IDs as the verified set defeats this check.
- Verify the OneSignal API's exact recipient schema and provider idempotency semantics against current documentation before any live use.
- No actual provider verification, notification send, opt-out sync, or production deployment.
- Never copy the broadcast `included_segments:['All']` pattern from holiday announcements.
