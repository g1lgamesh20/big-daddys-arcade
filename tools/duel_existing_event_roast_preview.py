"""Roast Roulette copy for the EXISTING production Duel completed-event shape.

Pure preview. Uses existing duel-public:<uuid>:completed event key, not the
parallel staging duel-result key. Does not query iScored, finalize or send push.
"""
import re
from duel_announcement_copy import announcement

UUID = re.compile(r"^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$", re.I)


def preview_completed_public_event(event):
    if not isinstance(event, dict):
        raise ValueError("event must be a dict")
    duel_id = event.get("duel_id")
    if not isinstance(duel_id, str) or not UUID.fullmatch(duel_id):
        raise ValueError("invalid duel ID")
    expected_key = f"duel-public:{duel_id}:completed"
    if event.get("event_key") != expected_key or event.get("event_type") != "completed":
        raise ValueError("not a completed production Duel event")
    if event.get("push_delivered_at") is not None:
        raise ValueError("event already announced; never replace delivered copy")
    challenger = event.get("challenger_name")
    opponent = event.get("opponent_name")
    game = event.get("game_name")
    a, b = event.get("challenger_score"), event.get("opponent_score")
    if type(a) is not int or type(b) is not int or a < 0 or b < 0:
        raise ValueError("two verified nonnegative scores required")
    expected_winner = challenger if a > b else opponent if b > a else None
    if event.get("winner_name") != expected_winner:
        raise ValueError("winner contradicts scores")
    outcome = "challenger_win" if a > b else "opponent_win" if b > a else "tie"
    copy = announcement(expected_key, outcome, challenger=challenger,
                        opponent=opponent, game=game,
                        challenger_score=a, opponent_score=b)
    return {"mode": "PREVIEW_ONLY", "event_key": expected_key,
            "source": "existing_arcade_duel_public_events", **copy}
