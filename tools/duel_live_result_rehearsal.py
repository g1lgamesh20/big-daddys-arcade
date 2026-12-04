"""Offline rehearsal of the EXISTING Duel result event and Friday announcement.

Uses the live arcade_duels shape, approved iScored rows and canonical
arcade_duel_public_events event key. Never writes to Supabase or sends push.
Operator confirmation is NOT inferred from this preview.
"""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from duel_iscored_live_feed_adapter import preview_existing_duel
from duel_announcement_copy import announcement
from duel_verified_policy import instant

EASTERN = ZoneInfo("America/New_York")


def friday_announcement_at(score_deadline):
    """Score deadline is Friday 00:00 Eastern; announce Friday 09:00 Eastern."""
    close = instant(score_deadline).astimezone(EASTERN)
    if close.weekday() != 4 or (close.hour, close.minute, close.second, close.microsecond) != (0, 0, 0, 0):
        raise ValueError("Duel score deadline must be Friday midnight Eastern")
    return close.replace(hour=9).isoformat()


def rehearse_live_duel(duel, approved_rows, *, now,
                      approvals_reconciled=False):
    """Return a no-send announcement or explicit hold with reason."""
    result = preview_existing_duel(duel, approved_rows, now=now,
                                   approvals_reconciled=approvals_reconciled)
    announce_at = friday_announcement_at(duel["score_deadline"])
    current = instant(now)
    if result["status"] == "pending":
        return {"mode": "NO_SEND", "decision": "HOLD", "reason": result["reason"],
                "announce_at": announce_at, "duel_id": result["duel_id"]}
    if current < instant(announce_at):
        return {"mode": "NO_SEND", "decision": "HOLD", "reason": "before-friday-announcement",
                "announce_at": announce_at, "duel_id": result["duel_id"]}
    if result["reason"] != "both-verified":
        # Missing evidence cannot be represented by the deployed two-score finalizer.
        return {"mode": "NO_SEND", "decision": "HOLD",
                "reason": "requires-operator-and-server-outcome-extension",
                "announce_at": announce_at, "duel_id": result["duel_id"]}
    a, b = result["challenger_score"], result["opponent_score"]
    outcome = "challenger_win" if a > b else "opponent_win" if b > a else "tie"
    event_key = result["event_key"]
    copy = announcement(event_key, outcome,
                        challenger=duel["challenger_name"],
                        opponent=duel["opponent_handle"],
                        game=duel["game_name"],
                        challenger_score=a, opponent_score=b)
    return {"mode": "NO_SEND", "decision": "READY_FOR_OPERATOR_REVIEW",
            "event_key": event_key, "duel_id": result["duel_id"],
            "announce_at": announce_at, "score_ids": [
                result["challenger_score_id"], result["opponent_score_id"]],
            "winner": result["winner"], **copy}
