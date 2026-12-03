#!/usr/bin/env python3
"""Offline-only Duel delivery preview. No HTTP, SDK, credentials or sending."""
from datetime import datetime, timezone
import hashlib

def preview_delivery(*, event_key, recipient_user_id, duel_opponent_user_id,
                     duel_status, response_deadline, lease_valid,
                     candidate_subscription_ids, trusted_private_subscription_ids,
                     identity_verified, provider_ownership_verified, consent_active):
    """Redacted decision. Inputs must come from a trusted server, not browser."""
    def denied(reason):
        return {"decision": "SKIP", "reason": reason, "recipient_count": 0}
    if not isinstance(event_key, str) or not event_key.startswith("duel-invitation:"):
        return denied("invalid-event")
    if not lease_valid:
        return denied("invalid-lease")
    if not recipient_user_id or recipient_user_id != duel_opponent_user_id:
        return denied("recipient-mismatch")
    if duel_status != "pending":
        return denied("duel-not-pending")
    if not isinstance(response_deadline, datetime) or response_deadline.tzinfo is None:
        return denied("invalid-deadline")
    if response_deadline <= datetime.now(timezone.utc):
        return denied("expired")
    if not identity_verified or not provider_ownership_verified or not consent_active:
        return denied("verification-or-consent-missing")
    if not isinstance(candidate_subscription_ids, (list, tuple)) or not isinstance(
        trusted_private_subscription_ids, (list, tuple, set, frozenset)
    ):
        return denied("invalid-targets")
    if not candidate_subscription_ids or len(candidate_subscription_ids) > 20:
        return denied("invalid-targets")
    if len(set(candidate_subscription_ids)) != len(candidate_subscription_ids):
        return denied("duplicate-targets")
    if not set(candidate_subscription_ids).issubset(set(trusted_private_subscription_ids)):
        return denied("untrusted-target")
    return {
        "decision": "PREVIEW_ONLY",
        "reason": "trusted-input-contract-satisfied-not-provider-verified-by-this-script",
        "recipient_count": len(candidate_subscription_ids),
        "event_fingerprint": hashlib.sha256(event_key.encode()).hexdigest()[:12],
    }

if __name__ == "__main__":
    print("Duel private delivery preview: offline only; no provider requests.")
