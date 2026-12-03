#!/usr/bin/env python3
"""Review-only trusted-backend attestation *format* validator. NO verification API.

An attestation is NOT proof of device ownership merely because this validator
accepts it. Only an authenticated trusted service may issue records after
independently validating OneSignal ownership, Player Pass and private consent.
"""
from datetime import datetime, timezone, timedelta
import uuid

MAX_AGE = timedelta(minutes=5)

def validate_attestation(*, record, recipient_user_id, subscription_id,
                         now=None):
    """Fail closed on missing, stale, mismatched, or untrusted-format evidence."""
    if not isinstance(record, dict):
        return False
    if not isinstance(recipient_user_id, str) or not recipient_user_id:
        return False
    if not isinstance(subscription_id, str) or not subscription_id:
        return False
    if record.get("recipient_user_id") != recipient_user_id:
        return False
    if record.get("subscription_id") != subscription_id:
        return False
    if record.get("device_kind") != "private":
        return False
    if record.get("provider") != "onesignal":
        return False
    if record.get("player_pass_verified") is not True:
        return False
    if record.get("provider_ownership_verified") is not True:
        return False
    if record.get("consent_active") is not True:
        return False
    if record.get("revoked") is not False:
        return False
    try:
        uuid.UUID(record["evidence_id"])
    except (KeyError, ValueError, TypeError, AttributeError):
        return False
    checked = record.get("verified_at")
    current = datetime.now(timezone.utc) if now is None else now
    if not isinstance(checked, datetime) or checked.tzinfo is None or checked.utcoffset() is None:
        return False
    if not isinstance(current, datetime) or current.tzinfo is None or current.utcoffset() is None:
        return False
    age = current - checked
    return timedelta(0) <= age <= MAX_AGE


if __name__ == "__main__":
    print("Review-only evidence shape validation; does not verify ownership.")
