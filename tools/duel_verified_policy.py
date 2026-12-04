"""Pure Duel result decision policy. PREVIEW ONLY: no writes, awards, or pushes.

Caller must provide approved iScored evidence from the immutable journal,
a server-authenticated Duel row, and an offset-aware current timestamp.
The earliest qualifying submitted score is the sole attempt per player.
"""
from datetime import datetime
from typing import Any


def instant(value: str) -> datetime:
    if not isinstance(value, str):
        raise ValueError("timestamp must be a string")
    result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if result.tzinfo is None or result.utcoffset() is None:
        raise ValueError("timestamp must include an explicit UTC offset")
    return result


def first_approved_score(scores: list[dict[str, Any]], *, player: str,
                         game_id: str, issued_at: str,
                         deadline: str) -> dict[str, Any] | None:
    """Return earliest approved score submitted within [issue, deadline).

    Scores must originate from the trusted approved-score evidence journal.
    A later improved score never replaces the first eligible submission.
    """
    start, end = instant(issued_at), instant(deadline)
    if end <= start:
        raise ValueError("invalid Duel window")
    matches = []
    for score in scores:
        if str(score.get("name", "")).upper() != player.upper():
            continue
        if str(score.get("game", "")) != str(game_id):
            continue
        at = instant(score["date"])
        if start <= at < end:
            value = score.get("score")
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                raise ValueError("invalid approved score")
            matches.append((at, str(score["score_id"]), score))
    matches.sort(key=lambda x: (x[0], x[1]))
    return matches[0][2] if matches else None


def decide_result(*, challenger: str, opponent: str, game_id: str,
                  issued_at: str, deadline: str, now: str,
                  approved_scores: list[dict[str, Any]],
                  approvals_reconciled: bool = False) -> dict[str, Any]:
    """Return pending/completed/expired decision; never mutate live state.

    After deadline, missing scores remain pending until an external, trusted
    approval-reconciliation process explicitly confirms the grace period is
    complete. The boolean is NOT proof by itself; callers must enforce it.
    """
    current, close = instant(now), instant(deadline)
    a = first_approved_score(approved_scores, player=challenger,
                             game_id=game_id, issued_at=issued_at,
                             deadline=deadline)
    b = first_approved_score(approved_scores, player=opponent,
                             game_id=game_id, issued_at=issued_at,
                             deadline=deadline)
    # A submission must also have been observed/approved by the current run.
    # The caller only supplies currently verified evidence.
    if a is not None and b is not None:
        winner = challenger if a["score"] > b["score"] else (
            opponent if b["score"] > a["score"] else None)
        return {"status": "completed", "reason": "both-verified",
                "winner": winner, "challenger_score": a["score"],
                "opponent_score": b["score"],
                "challenger_score_id": a["score_id"],
                "opponent_score_id": b["score_id"]}
    if current < close:
        return {"status": "pending", "reason": "awaiting-scores",
                "challenger_score_id": a["score_id"] if a else None,
                "opponent_score_id": b["score_id"] if b else None}
    if approvals_reconciled is not True:
        return {"status": "pending", "reason": "awaiting-approval-reconciliation",
                "challenger_score_id": a["score_id"] if a else None,
                "opponent_score_id": b["score_id"] if b else None}
    if a or b:
        return {"status": "completed", "reason": "ghost",
                "winner": challenger if a else opponent,
                "challenger_score": a["score"] if a else None,
                "opponent_score": b["score"] if b else None,
                "challenger_score_id": a["score_id"] if a else None,
                "opponent_score_id": b["score_id"] if b else None}
    return {"status": "expired", "reason": "no-submissions", "winner": None,
            "challenger_score": None, "opponent_score": None}
