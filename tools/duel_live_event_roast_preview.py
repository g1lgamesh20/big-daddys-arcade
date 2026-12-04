"""Read-only Roast Roulette preview for EXISTING live Duel completed-event shape.

No Supabase client, OneSignal call, or database write. Scores in the event
must ALREADY have been independently verified by an authorized operator.
This does not establish original iScored submission timestamps.
"""
from duel_announcement_copy import announcement


def preview_live_completed_event(event, *, evidence_confirmed=False):
    if not evidence_confirmed:
        raise ValueError("independent verified-score evidence required")
    if not isinstance(event, dict):
        raise ValueError("invalid event")
    duel_id = event.get("duel_id")
    expected = "duel-public:" + str(duel_id) + ":completed"
    if not duel_id or event.get("event_key") != expected or event.get("event_type") != "completed":
        raise ValueError("not a canonical completed Duel event")
    if event.get("push_delivered_at") is not None or event.get("push_claimed_at") is not None:
        raise ValueError("event already delivered or claimed; never rewrite push copy")
    challenger = event.get("challenger_name")
    opponent = event.get("opponent_name")
    game = event.get("game_name")
    a = event.get("challenger_score")
    b = event.get("opponent_score")
    if type(a) is not int or type(b) is not int or min(a, b) < 0:
        raise ValueError("both verified scores required")
    outcome = "challenger_win" if a > b else "opponent_win" if b > a else "tie"
    winner = challenger if a > b else opponent if b > a else None
    if event.get("winner_name") != winner:
        raise ValueError("winner mismatch")
    message = announcement(expected, outcome, challenger=challenger,
                           opponent=opponent, game=game,
                           challenger_score=a, opponent_score=b)
    return {"event_key": expected, "duel_id": str(duel_id),
            "delivery_mode": "PREVIEW_ONLY", **message}
