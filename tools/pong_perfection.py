#!/usr/bin/env python3
"""Verified Pong match standings and lifetime secret achievement.

Only explicit wins/losses from the approved snapshot count; never infer them
from the legacy numeric score. Preserve observed personal bests, including
earliest equal results, because iScored overwrites win/loss records.
"""
import copy
import json
import os
from datetime import datetime, timezone
from fractions import Fraction
from pathlib import Path
from iscored_timestamp import parse_iscored_time

ROOT = Path(__file__).resolve().parents[1]
GAME = "112573"
KIND = "secret_pong_perfection"
STATE = ROOT / "pong-standings.json"
LEDGER = ROOT / "verified-challenge-awards.json"
CUTOFF = datetime.fromisoformat("2026-12-15T00:00:00-05:00")


def integer(value):
    if type(value) is int:
        return value
    if isinstance(value, str) and value.isascii() and value.isdecimal():
        return int(value)
    return None


def match(row, now):
    if not isinstance(row, dict) or str(row.get("game")) != GAME:
        return None
    wins, losses = integer(row.get("wins")), integer(row.get("losses"))
    # One completed match to 15, not a cumulative win/loss tally.
    if wins is None or losses is None or min(wins, losses) < 0 or max(wins, losses) != 15 or wins == losses:
        return None
    dt = parse_iscored_time(row.get("date"))
    sid = str(row.get("id") or "").strip()
    player = str(row.get("name") or "").strip().upper()
    if not sid or not player or len(player) > 48 or dt is None or not CUTOFF <= dt <= now:
        return None
    return {"player": player, "score_id": sid, "wins": wins, "losses": losses,
            "submitted_at_et": dt.isoformat()}


def rank_key(row):
    return (-Fraction(row["wins"], row["wins"] + row["losses"]),
            datetime.fromisoformat(row["submitted_at_et"]), row["score_id"], row["player"])


def evaluate(rows, previous, ledger, now, *, trusted=False):
    if not trusted:
        raise ValueError("Approved server snapshot required")
    if previous.get("schema_version") != 1 or not isinstance(previous.get("standings"), list):
        raise ValueError("Invalid Pong standings; refusing reset")
    if ledger.get("schema_version") != 1 or not isinstance(ledger.get("awards"), list):
        raise ValueError("Invalid award ledger")
    best = {r["player"]: {k: v for k, v in r.items() if k not in ("rank", "display_score")} for r in previous["standings"]}
    valid = [r for row in rows if (r := match(row, now)) is not None]
    result = copy.deepcopy(ledger)
    seen = {a["id"] for a in result["awards"]}
    added = []
    for row in sorted(valid, key=rank_key):
        player = row["player"]
        if player not in best or rank_key(row) < rank_key(best[player]):
            best[player] = row
        award_id = KIND + ":" + player
        if (row["wins"], row["losses"]) == (15, 0) and award_id not in seen:
            award = {"id": award_id, "type": KIND, "name": "PONG PERFECTION",
                     "player": player, "date": row["submitted_at_et"][:10],
                     "game": "Pong", "game_id": GAME, "score_id": row["score_id"],
                     "original_submitted_at_et": row["submitted_at_et"],
                     "verified_at": now.isoformat(),
                     "verification_method": "approved_iscored_explicit_pong_match",
                     "wins": 15, "losses": 0}
            result["awards"].append(award)
            seen.add(award_id)
            added.append(award)
    ordered = sorted(best.values(), key=rank_key)
    standings = [{**r, "rank": i, "display_score": f"{r['wins']}–{r['losses']}"}
                 for i, r in enumerate(ordered, 1)]
    return {"schema_version": 1, "game_id": GAME, "standings": standings}, result, added


def write(path, value):
    data = json.dumps(value, indent=2, ensure_ascii=False) + "\n"
    if not path.exists() or path.read_text(encoding="utf-8") != data:
        temp = path.with_suffix(".pong.tmp")
        temp.write_text(data, encoding="utf-8")
        os.replace(temp, path)


def main():
    snapshot = os.environ.get("ARCADE_APPROVED_SCORE_SNAPSHOT")
    if not snapshot:
        raise ValueError("No approved score snapshot; no Pong awards")
    raw = json.loads(Path(snapshot).read_text(encoding="utf-8"))
    if not isinstance(raw, dict) or not isinstance(raw.get("scores"), list):
        raise ValueError("Invalid approved score snapshot")
    rules = json.loads((ROOT / "iscored-game-scoring.json").read_text(encoding="utf-8"))
    if rules.get("games", {}).get(GAME, {}).get("score_type") != "winslosses":
        raise ValueError("Pong is not configured as a win-loss game")
    now = datetime.now(timezone.utc)
    rows = [r for r in raw["scores"] if isinstance(r, dict) and str(r.get("game")) == GAME]
    if any("wins" not in r or "losses" not in r for r in rows):
        print("::warning::Pong approved feed lacks explicit wins/losses; no ranking or award from those rows.")
    prior = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {"schema_version": 1, "standings": []}
    ledger = json.loads(LEDGER.read_text(encoding="utf-8"))
    standings, result, added = evaluate(rows, prior, ledger, now, trusted=True)
    write(STATE, standings)
    if added:
        write(LEDGER, result)
    print(f"Pong: {len(rows)} approved rows; {len(standings['standings'])} verified best results; {len(added)} new lifetime awards.")


def self_test():
    now = datetime.fromisoformat("2026-12-16T15:00:00-05:00")
    def row(player, wins, losses, hour, sid):
        return {"name": player, "game": GAME, "id": sid, "wins": wins, "losses": losses,
                "date": f"2026-12-16T{hour:02d}:00:00-05:00", "score": 999}
    entries = [row("FO", 15, 0, 11, "2"), row("DON", 15, 0, 10, "1"),
               row("RDG", 15, 5, 9, "3"), row("VJG", 12, 15, 9, "4"),
               row("SPC", 15, 2, 12, "5"), row("BAD", 1, 0, 9, "6"),
               row("TIE", 15, 15, 9, "7"), row("CUM", 30, 0, 9, "8"),
               {"name":"FAKE", "game":GAME, "id":"9", "score":15,"date":"2026-12-16T10:00:00-05:00"}]
    base = {"schema_version": 1, "standings": []}
    ledger = {"schema_version": 1, "awards": [], "verified_plays": []}
    state, updated, awards = evaluate(entries, base, ledger, now, trusted=True)
    assert [r["player"] for r in state["standings"]] == ["DON", "FO", "SPC", "RDG", "VJG"]
    assert {a["player"] for a in awards} == {"DON", "FO"}
    assert state["standings"][0]["display_score"] == "15–0"
    state2, ledger2, awards2 = evaluate([row("DON", 15, 8, 13, "10")], state, updated, now, trusted=True)
    assert state2 == state and ledger2 == updated and not awards2
    assert not ledger["awards"] and not base["standings"]
    assert match({**entries[0], "game": "other"}, now) is None
    assert match({**entries[0], "date": "2026-12-14T10:00:00-05:00"}, now) is None
    try:
        evaluate(entries, base, ledger, now)
    except ValueError:
        pass
    else:
        raise AssertionError("Untrusted evidence accepted")
    print("Pong ranking and secret award tests passed.")


if __name__ == "__main__":
    import sys
    if "--self-test" in sys.argv:
        self_test()
    else:
        main()
