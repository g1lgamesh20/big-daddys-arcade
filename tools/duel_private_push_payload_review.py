#!/usr/bin/env python3
"""Review-only private Duel OneSignal payload builder. NEVER sends network requests.

Input IDs must come from a service-role lease-validated private-target RPC.
The caller must revalidate current recipient, consent and device classification.
"""
import re
import uuid

APP_ID = "6aca5b1a-5845-489a-a739-4d979d7f7cb4"
ARCADE_URL = "https://g1lgamesh20.github.io/big-daddys-arcade/"
SUBSCRIPTION = re.compile(r"^[A-Za-z0-9_-]{8,200}$")
EVENT_PREFIX = "duel-invitation:"


def private_duel_payload(*, event_key, subscription_ids, verified_private_ids):
    """Fail closed. No player identity or score in lock-screen text."""
    if not isinstance(event_key, str) or not event_key.startswith(EVENT_PREFIX):
        raise ValueError("Invalid event key")
    try:
        duel_id = event_key[len(EVENT_PREFIX):]
        if str(uuid.UUID(duel_id)) != duel_id.lower():
            raise ValueError("Noncanonical Duel UUID")
    except (ValueError, AttributeError, TypeError) as exc:
        raise ValueError("Invalid event key") from exc
    if not isinstance(subscription_ids, (list, tuple)) or not subscription_ids:
        raise ValueError("No private recipients; do not broadcast")
    if not isinstance(verified_private_ids, (list, tuple, set, frozenset)):
        raise ValueError("Trusted private target set required")
    if len(subscription_ids) > 20 or len(set(subscription_ids)) != len(subscription_ids):
        raise ValueError("Duplicate or excessive recipients")
    if any(not isinstance(s, str) or not SUBSCRIPTION.fullmatch(s) for s in subscription_ids):
        raise ValueError("Invalid subscription ID")
    if not set(subscription_ids).issubset(set(verified_private_ids)):
        raise ValueError("Unverified or shared-tablet subscription")
    # Generic lock-screen text only: no player names, games, scores, or
    # caller-controlled notification text until privacy review is complete.
    return {
        "app_id": APP_ID,
        "include_subscription_ids": list(subscription_ids),
        "headings": {"en": "⚔️ YOU HAVE BEEN CHALLENGED!"},
        "contents": {"en": "A rival awaits. Open Hall of Legends to respond."},
        "url": ARCADE_URL,
        "idempotency_key": str(uuid.uuid5(uuid.NAMESPACE_URL, "big-daddys-arcade:duel:" + event_key)),
        "data": {"kind": "private_duel_invitation"},
    }


if __name__ == "__main__":
    print("Review-only payload builder; no sending implemented.")
