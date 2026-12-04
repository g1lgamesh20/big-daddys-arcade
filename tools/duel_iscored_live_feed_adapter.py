"""Adapt approved iScored public rows to the existing Duel decision policy.

Pure offline adapter. Reuses Dan-confirmed Central->Eastern parser from main.
No database writes, no push sends, no claim that missing approved rows prove
non-submission. Never use with pre-fix historical timestamps without review.
"""
from iscored_timestamp import parse_iscored_time
from duel_verified_policy import decide_result


def approved_feed_evidence(rows):
    if not isinstance(rows, list):
        raise ValueError("approved iScored scores must be a list")
    evidence = []
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("invalid approved iScored row")
        stamp = parse_iscored_time(row.get("date"))
        if stamp is None:
            raise ValueError("approved score has unparseable date")
        sid = row.get("id")
        name = row.get("name")
        game = row.get("game")
        points = row.get("score")
        if sid is None or not str(sid).strip() or not isinstance(name, str) or not name.strip():
            raise ValueError("approved score missing identity")
        if game is None or not str(game).isdigit():
            raise ValueError("approved score missing game ID")
        if isinstance(points, bool):
            raise ValueError("invalid score")
        try:
            score = int(points)
        except (ValueError, TypeError):
            raise ValueError("invalid score") from None
        if score < 0:
            raise ValueError("negative score")
        evidence.append({"score_id": str(sid), "name": name.strip().upper(),
                         "game": str(game), "score": score,
                         "date": stamp.isoformat()})
    return evidence


def preview_existing_duel(duel, approved_rows, *, now, approvals_reconciled=False):
    """Existing live arcade_duels row + opponent's verified Player Pass handle.

    Caller must supply a server-authenticated Duel and verified opponent handle.
    A missing approved score remains pending until trusted reconciliation.
    """
    if not isinstance(duel, dict) or duel.get("status") != "accepted":
        raise ValueError("accepted Duel required")
    for key in ("challenger_name", "opponent_handle", "game_id", "created_at", "score_deadline"):
        if not duel.get(key):
            raise ValueError("missing Duel field: " + key)
    result = decide_result(
        challenger=duel["challenger_name"], opponent=duel["opponent_handle"],
        game_id=str(duel["game_id"]), issued_at=duel["created_at"],
        deadline=duel["score_deadline"], now=now,
        approved_scores=approved_feed_evidence(approved_rows),
        approvals_reconciled=approvals_reconciled)
    return {"mode": "PREVIEW_ONLY", "duel_id": str(duel["id"]),
            "event_key": "duel-public:" + str(duel["id"]) + ":completed",
            **result}
