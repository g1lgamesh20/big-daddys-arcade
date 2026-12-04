#!/usr/bin/env python3
"""No-network April Fools event regression tests."""
import datetime as dt
from send_april_fools_push import event_for, select_game, CLOWN_GAME_IDS

for year in range(2027, 2037):
    game_id, name = select_game(year)
    assert game_id in CLOWN_GAME_IDS and name
    invitation = event_for(dt.date(year, 4, 1))
    assert invitation and invitation[0] == "invitation" and name in invitation[2]
    assert "FOOL ME THREE" not in invitation[2]
    reveal = event_for(dt.date(year, 4, 2))
    assert reveal and reveal[0] == "reveal" and "trophy" in reveal[2].lower()
    assert event_for(dt.date(year, 3, 31)) is None
    assert event_for(dt.date(year, 4, 3)) is None
assert event_for(dt.date(2026, 4, 1)) is None
assert select_game(2029) == select_game(2029)
# Easter coincides on April 1, 2029; this separate event must still be generated.
assert event_for(dt.date(2029, 4, 1))[0] == "invitation"
print("April Fools calendar and game pool tests passed.")
