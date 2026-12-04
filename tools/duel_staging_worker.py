"""Staging-only Duel outbox orchestrator using an injected, trusted adapter.

No network/database clients are imported here. An actual Supabase adapter is NOT
implemented: integration requires service-role credentials, provider review, and
trusted evidence/catalog reads. No OneSignal calls are possible from this module.
"""
from uuid import uuid4

from duel_outbox_preview import preview_result
from duel_no_send_worker import NoSendWorker


class StagingOnlyDuelWorker:
    def __init__(self, adapter, *, provider=None):
        self.adapter = adapter
        self.provider = provider if provider is not None else NoSendWorker()

    def run_once(self, *, game_name, provider_outcome="accepted"):
        # Adapter contract: fetch_unfrozen_result() must return a trusted,
        # independently verified finalized outbox row or None. It must never
        # return unapproved score evidence.
        row = self.adapter.fetch_unfrozen_result()
        if row is None:
            return {"state": "NO_ELIGIBLE_EVENT"}
        if row.get("reason") != "both-verified":
            # Ghosts and no-shows require a separate approval-grace gate.
            return {"state": "WAIT_FOR_APPROVAL_RECONCILIATION"}
        if any(row.get(k) is not None for k in
               ("frozen_title", "frozen_body", "claimed_at",
                "delivered_at", "delivery_hold_reason")):
            return {"state": "NOT_ELIGIBLE_FOR_FREEZE"}
        message = preview_result(row, game_name=game_name)
        event_key = message["event_key"]
        # Freeze is a compare-and-set operation: if another worker froze first,
        # do not overwrite it or proceed with an unverified local copy.
        if not self.adapter.freeze(event_key, message["title"], message["body"]):
            return {"state": "FREEZE_LOST_RACE", "event_key": event_key}
        token = str(uuid4())  # never use a reused/static worker token
        claim = self.adapter.claim(event_key, token)
        if claim is None:
            return {"state": "CLAIM_LOST_RACE", "event_key": event_key}
        if claim.get("event_key") != event_key:
            # Targeted claim returned another event; do not send its copy with this
            # Duel's message. Hold it for operator investigation.
            self.adapter.hold(claim["event_key"], token, "claimed different event")
            return {"state": "WRONG_EVENT_HELD", "event_key": claim["event_key"]}
        # Read back the actual immutable frozen copy and provider key.
        frozen = self.adapter.read_claimed(event_key, token)
        if (not isinstance(frozen, dict) or
                frozen.get("frozen_title") != message["title"] or
                frozen.get("frozen_body") != message["body"] or
                frozen.get("provider_idempotency_key") !=
                "duel-notification:" + event_key):
            self.adapter.hold(event_key, token, "frozen copy or provider key mismatch")
            return {"state": "COPY_MISMATCH_HELD", "event_key": event_key}
        action = self.provider.preview(
            {**frozen, "event_key": event_key, "claim_token": token,
             "attempt_count": claim["attempt_count"]},
            claim_token=token, provider_outcome=provider_outcome)
        if action["action"] == "SIMULATED_ACK":
            ok = self.adapter.ack(event_key, token, action["provider_id"])
            return {"state": "SIMULATED_ACK" if ok else "ACK_REJECTED",
                    "event_key": event_key}
        if action["action"] == "SIMULATED_FAIL":
            ok = self.adapter.fail(event_key, token, "simulated explicit rejection")
            return {"state": "SIMULATED_FAIL" if ok else "FAIL_REJECTED",
                    "event_key": event_key}
        ok = self.adapter.hold(event_key, token, "ambiguous simulated provider timeout")
        return {"state": "HELD_FOR_RECONCILIATION" if ok else "HOLD_REJECTED",
                "event_key": event_key}
