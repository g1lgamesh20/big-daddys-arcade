"""Preview a finalized staging Duel as an outbox notification. Never sends pushes.

This adapter accepts a trusted, already-finalized database row. It deliberately
rejects ghost/no-submission results until an explicit approval-reconciliation gate
is satisfied. Declines and unanswered challenges require separate policy events.
"""
from duel_announcement_copy import announcement


def preview_result(row, *, game_name, approvals_reconciled=False):
    required = ("event_key", "duel_id", "reason", "challenger_handle",
                "opponent_handle", "winner", "challenger_score",
                "opponent_score", "status", "outbox_event_type")
    if not isinstance(row, dict) or any(k not in row for k in required):
        raise ValueError("incomplete finalized outbox row")
    if row["event_key"] != "duel-result:" + str(row["duel_id"]):
        raise ValueError("outbox event key mismatch")
    if row["status"] not in ("completed", "expired"):
        raise ValueError("duel not terminal")
    challenger, opponent = row["challenger_handle"], row["opponent_handle"]
    reason = row["reason"]
    if reason == "both-verified":
        if row["status"] != "completed" or row["outbox_event_type"] != "completed":
            raise ValueError("incorrect terminal event")
        a, b = row["challenger_score"], row["opponent_score"]
        if type(a) is not int or type(b) is not int or min(a, b) < 0:
            raise ValueError("missing verified scores")
        outcome = ("challenger_win" if a > b else
                   "opponent_win" if b > a else "tie")
        expected_winner = challenger if a > b else opponent if b > a else None
        if row["winner"] != expected_winner:
            raise ValueError("winner conflicts with verified scores")
        kwargs = {"challenger_score": a, "opponent_score": b}
    elif reason == "ghost":
        if not approvals_reconciled:
            raise ValueError("late approvals not reconciled: no ghost roast")
        if row["status"] != "completed" or row["outbox_event_type"] != "completed":
            raise ValueError("incorrect ghost event")
        if row["winner"] == challenger and row["challenger_score"] is not None and row["opponent_score"] is None:
            outcome = "opponent_ghost"
        elif row["winner"] == opponent and row["opponent_score"] is not None and row["challenger_score"] is None:
            outcome = "challenger_ghost"
        else:
            raise ValueError("ghost evidence does not match winner")
        kwargs = {}
    elif reason == "no-submissions":
        if not approvals_reconciled:
            raise ValueError("late approvals not reconciled: no no-show roast")
        if (row["status"] != "expired" or row["outbox_event_type"] != "expired"
                or row["winner"] is not None or row["challenger_score"] is not None
                or row["opponent_score"] is not None):
            raise ValueError("invalid no-submissions result")
        outcome, kwargs = "both_no_show", {}
    else:
        raise ValueError("unrecognized finalization reason")
    message = announcement(row["event_key"], outcome, challenger=challenger,
                           opponent=opponent, game=game_name, **kwargs)
    return {"event_key": row["event_key"], "duel_id": str(row["duel_id"]),
            "delivery_mode": "PREVIEW_ONLY", **message}
