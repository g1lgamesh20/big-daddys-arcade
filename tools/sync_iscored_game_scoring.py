#!/usr/bin/env python3
"""Read iScored's game settings, not player information.

Game IDs are the stable identifiers. Only whitelisted game-level fields are
published; scores (including wins/losses), player names and emails are omitted.
This is a metadata-only stage: it does not alter medals, trophies or Duels.
"""
import argparse
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

URL = "https://www.iscored.info/roomCommands.php?c=getAllGamesAndScores&roomID=1118"
OUTPUT = Path(__file__).resolve().parents[1] / "iscored-game-scoring.json"


def normalize(raw):
    if not isinstance(raw, list) or not raw:
        raise ValueError("Expected a nonempty game list")
    games = {}
    for row in raw:
        if not isinstance(row, dict) or not {"gameID", "gameName", "ScoreType", "SortAscending"} <= row.keys():
            raise ValueError("Missing required game metadata")
        game_id = str(row["gameID"])
        name = row["gameName"]
        if not game_id.isdecimal() or not isinstance(name, str) or not name.strip() or game_id in games:
            raise ValueError("Invalid or duplicate game identity")
        kind, direction = row["ScoreType"], row["SortAscending"]
        if kind not in (None, "", "time", "winslosses") or direction not in (None, "", "ascending"):
            raise ValueError("Unrecognized iScored scoring setting; review required")
        games[game_id] = {
            "name": name.strip(),
            "score_type": kind or "points",
            "sort_ascending": direction == "ascending",
        }
    return {"schema_version": 1, "games": games}


def time_display(milliseconds):
    if type(milliseconds) is not int or milliseconds < 0:
        raise ValueError("Expected nonnegative integer milliseconds")
    seconds, ms = divmod(milliseconds, 1000)
    minutes, seconds = divmod(seconds, 60)
    return f"{minutes}:{seconds:02d}.{ms:03d}"


def numeric_rank_key(score, rule):
    """Smaller key is better; never guess a formula for win/loss games."""
    if rule["score_type"] == "winslosses":
        raise ValueError("Win-loss comparisons require verified iScored ranking semantics")
    return score if rule["sort_ascending"] else -score


def sync(output=OUTPUT):
    request = Request(URL, headers={"User-Agent": "BigDaddysArcadeLegends/1.7", "Accept": "application/json"})
    with urlopen(request, timeout=45) as response:
        data = normalize(json.load(response))
    # A truncated or suspiciously small response must not replace a valid catalog.
    prior = json.loads(output.read_text()) if output.exists() else None
    if len(data["games"]) < 300 or (prior and len(data["games"]) < len(prior["games"]) * 0.95):
        raise ValueError("Game inventory unexpectedly small; preserving prior settings")
    content = json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    if not output.exists() or output.read_text(encoding="utf-8") != content:
        temp = output.with_suffix(".tmp")
        temp.write_text(content, encoding="utf-8")
        os.replace(temp, output)
    special = [g for g in data["games"].values() if g["score_type"] != "points" or g["sort_ascending"]]
    print(f"Verified metadata for {len(data['games'])} games; {len(special)} nonstandard scoring rules.")
    print("Metadata only; no game results, player records or awards changed.")


def self_test():
    raw = [
        {"gameID": 50255, "gameName": "VIRTUA RACING", "ScoreType": "time", "SortAscending": "ascending", "scores": [{"email": "private@example.test"}]},
        {"gameID": 50333, "gameName": "Dragster", "ScoreType": "time", "SortAscending": "ascending"},
        {"gameID": 84683, "gameName": "Barnstorming (Atari2600)", "ScoreType": "time", "SortAscending": "ascending"},
        {"gameID": 73335, "gameName": "Golden Tee Fore!", "ScoreType": None, "SortAscending": "ascending"},
        {"gameID": 112573, "gameName": "Pong ", "ScoreType": "winslosses", "SortAscending": None, "scores": []},
        {"gameID": 1, "gameName": "Ordinary game", "ScoreType": None, "SortAscending": ""},
    ]
    data = normalize(raw)
    games = data["games"]
    assert "private@example.test" not in json.dumps(data)
    assert time_display(168460) == "2:48.460"
    assert time_display(6010) == "0:06.010"
    assert min([6012, 6011, 6010], key=lambda x: numeric_rank_key(x, games["50333"])) == 6010
    assert min([57890, 40440, 37710], key=lambda x: numeric_rank_key(x, games["84683"])) == 37710
    assert min([79, 80], key=lambda x: numeric_rank_key(x, games["73335"])) == 79
    assert min([100, 80], key=lambda x: numeric_rank_key(x, games["1"])) == 100
    assert games["112573"]["score_type"] == "winslosses"
    for bad in ([], raw + [raw[0]], [{**raw[0], "ScoreType": "unknown"}], [{"gameID": 3}]):
        try:
            normalize(bad)
        except ValueError:
            pass
        else:
            raise AssertionError("Unsafe metadata accepted")
    try:
        numeric_rank_key(42, games["112573"])
    except ValueError:
        pass
    else:
        raise AssertionError("Win-loss game treated as ordinary points")
    print("Scoring metadata tests passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        sync()
