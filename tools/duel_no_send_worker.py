"""No-send Duel outbox delivery simulator.

Does not import network libraries, call Supabase, call OneSignal, or persist data.
Models claim fencing and provider ambiguity for offline test development.
"""
from dataclasses import dataclass


@dataclass
class NoSendWorker:
    """Simulated worker: never calls a real push provider."""
    provider_calls: int = 0

    def preview(self, event, *, claim_token, provider_outcome="accepted"):
        if not isinstance(event, dict):
            raise ValueError("event must be a dictionary")
        for key in ("event_key", "frozen_title", "frozen_body",
                    "claim_token", "attempt_count"):
            if not event.get(key):
                raise ValueError("unfrozen or unclaimed event")
        if claim_token != event["claim_token"]:
            raise ValueError("stale claim token")
        if provider_outcome not in ("accepted", "rejected", "timeout_unknown"):
            raise ValueError("unknown provider outcome")
        self.provider_calls += 1
        if provider_outcome == "accepted":
            return {"action": "SIMULATED_ACK", "event_key": event["event_key"],
                    "claim_token": claim_token,
                    "provider_id": "NO-SEND:" + event["event_key"]}
        if provider_outcome == "rejected":
            return {"action": "SIMULATED_FAIL", "event_key": event["event_key"],
                    "claim_token": claim_token}
        # A timeout does NOT prove the provider rejected the request.
        # Blind retry could duplicate a real push; hold for reconciliation.
        return {"action": "HOLD_FOR_RECONCILIATION",
                "event_key": event["event_key"], "claim_token": claim_token}
