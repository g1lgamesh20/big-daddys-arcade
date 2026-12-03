#!/usr/bin/env python3
"""Duel no-send integration rehearsal. Never calls OneSignal or Supabase.

All inputs are synthetic/trusted-server fixtures. The preview does not establish
real ownership, consent, lease validity, or verified Player Pass itself.
"""
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent


def _load(filename, name):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


preview = _load("duel_private_delivery_preview.py", "duel_delivery_preview")
payload = _load("duel_private_push_payload_review.py", "duel_payload")
attestation = _load("duel_private_attestation_review.py", "duel_attestation")


def rehearse_private_duel_delivery(**snapshot):
    """Redacted dry-run; never returns actual subscription IDs or payload."""
    result = preview.preview_delivery(**snapshot)
    if result["decision"] != "PREVIEW_ONLY":
        return result
    # Construct an in-memory candidate payload to validate the real builder's
    # strict recipient contract. Never return or transmit that payload.
    candidate = payload.private_duel_payload(
        event_key=snapshot["event_key"],
        subscription_ids=snapshot["candidate_subscription_ids"],
        verified_private_ids=snapshot["trusted_private_subscription_ids"],
    )
    if ("included_segments" in candidate or "include_aliases" in candidate
            or candidate.get("include_subscription_ids") != snapshot["candidate_subscription_ids"]):
        raise ValueError("Unsafe private targeting payload")
    return {
        "decision": "DRY_RUN_ONLY",
        "reason": "synthetic-contract-check-not-provider-ownership-proof",
        "recipient_count": result["recipient_count"],
        "event_fingerprint": result["event_fingerprint"],
    }


def rehearse_with_attestations(*, attestations, **snapshot):
    """Fail closed unless every target has a fresh matching evidence-shaped record.

    This is a fixture-only contract, not cryptographic authentication. Caller
    supplied evidence can be forged. There is intentionally NO send path.
    """
    def skip(reason):
        return {"decision": "SKIP", "reason": reason, "recipient_count": 0}
    if not isinstance(attestations, (list, tuple)):
        return skip("invalid-evidence")
    targets = snapshot.get("candidate_subscription_ids")
    if not isinstance(targets, (list, tuple)) or not targets or len(attestations) != len(targets):
        return skip("evidence-target-count-mismatch")
    if any(not isinstance(record, dict) for record in attestations):
        return skip("invalid-evidence")
    # Require exact one-to-one target coverage; never silently drop targets or
    # fall back to broadcast if a single device lacks fresh evidence.
    ids = [record.get("subscription_id") for record in attestations]
    if any(not isinstance(item, str) for item in ids + list(targets)):\n        return skip("evidence-target-mismatch")\n    if len(set(ids)) != len(ids) or set(ids) != set(targets):
        return skip("evidence-target-mismatch")
    for record in attestations:
        if not attestation.validate_attestation(
            record=record,
            recipient_user_id=snapshot.get("recipient_user_id"),
            subscription_id=record["subscription_id"],
        ):
            return skip("invalid-or-expired-evidence")
    return rehearse_private_duel_delivery(**snapshot)


if __name__ == "__main__":
    print("No-send rehearsal only. Cannot dispatch OneSignal notifications.")
