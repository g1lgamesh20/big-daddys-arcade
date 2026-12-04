"""Offline release gate for the EXISTING production Duel result function.

Pure validation of a proposed operator-reviewed finalization. Never calls
Supabase, iScored or OneSignal. Intended for server integration before RPC.
"""
from duel_live_result_rehearsal import rehearse_live_duel


def gate_operator_result(duel, approved_rows, *, now, operator_confirmed,
                         supplied_challenger_score, supplied_opponent_score):
    if operator_confirmed is not True:
        return {"allow": False, "reason": "operator-confirmation-required"}
    preview = rehearse_live_duel(duel, approved_rows, now=now)
    if preview["decision"] != "READY_FOR_OPERATOR_REVIEW":
        return {"allow": False, "reason": preview["reason"]}
    if type(supplied_challenger_score) is not int or type(supplied_opponent_score) is not int:
        return {"allow": False, "reason": "invalid-operator-scores"}
    # Compare against the authoritative, earliest approved in-window attempts,
    # not a manually typed high score or a player's later improvement.
    from duel_iscored_live_feed_adapter import approved_feed_evidence
    from duel_verified_policy import first_approved_score
    scores = approved_feed_evidence(approved_rows)
    params = {"game_id": str(duel["game_id"]), "issued_at": duel["created_at"],
              "deadline": duel["score_deadline"]}
    a = first_approved_score(scores, player=duel["challenger_name"], **params)
    b = first_approved_score(scores, player=duel["opponent_handle"], **params)
    if a is None or b is None or (a["score"], b["score"]) != (
            supplied_challenger_score, supplied_opponent_score):
        return {"allow": False, "reason": "operator-scores-do-not-match-approved-feed"}
    return {"allow": True, "reason": "verified-and-operator-confirmed",
            "event_key": preview["event_key"], "announcement": {
                "title": preview["title"], "body": preview["body"],
                "outcome": preview["outcome"]},
            "score_ids": preview["score_ids"]}
