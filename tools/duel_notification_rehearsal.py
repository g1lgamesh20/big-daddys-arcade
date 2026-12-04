"""Offline end-to-end Duel notification rehearsal.

Input: trusted, finalized Duel/outbox snapshot plus resolved game name.
Output: proposed one-time freeze, claim simulation, no-send provider decision.
No Supabase connection, no OneSignal request, no database writes.
"""
from duel_outbox_preview import preview_result
from duel_no_send_worker import NoSendWorker


def rehearse(row, *, game_name, claim_token="offline-worker-1",
             provider_outcome="accepted", approvals_reconciled=False):
    if not isinstance(row, dict):
        raise ValueError("row must be a dictionary")
    if row.get("delivered_at") is not None or row.get("delivery_hold_reason") is not None:
        raise ValueError("event already delivered or held")
    if row.get("claimed_at") is not None:
        raise ValueError("event already claimed; no new freeze")
    if row.get("frozen_title") is not None or row.get("frozen_body") is not None:
        raise ValueError("event already frozen; do not replace copy")
    if not isinstance(claim_token, str) or not claim_token.strip():
        raise ValueError("missing simulated claim token")
    message = preview_result(row, game_name=game_name,
                             approvals_reconciled=approvals_reconciled)
    key = "duel-notification:" + message["event_key"]
    # Mirror the DB freeze preconditions and stable provider key without writing.
    frozen = {"event_key": message["event_key"],
              "frozen_title": message["title"],
              "frozen_body": message["body"],
              "provider_idempotency_key": key,
              "claim_token": claim_token, "attempt_count": 1}
    action = NoSendWorker().preview(frozen, claim_token=claim_token,
                                    provider_outcome=provider_outcome)
    return {"mode": "NO_SEND_REHEARSAL", "outcome": message["outcome"],
            "frozen": frozen, "simulated_delivery": action}
