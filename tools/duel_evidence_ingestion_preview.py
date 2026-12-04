"""Validate approved iScored journal for staging ingestion. No DB/network writes.

The journal is keyed by score ID and includes operator corrections. Corrections
must be reviewed before ingesting; never overwrite an immutable evidence row.
"""
import json
from datetime import datetime
from pathlib import Path


def aware(value):
    if not isinstance(value, str):
        raise ValueError("timestamp is not text")
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.utcoffset() is None:
        raise ValueError("timestamp lacks UTC offset")
    return parsed


def validate_journal(journal):
    if journal.get("policy") != "post_2026_11_19_approved_iscored_scores":
        raise ValueError("unexpected evidence policy")
    scores = journal.get("scores")
    corrections = journal.get("corrections", {})
    if not isinstance(scores, dict) or not isinstance(corrections, dict):
        raise ValueError("journal records must be dictionaries")
    result = []
    for key, score in scores.items():
        if not isinstance(score, dict) or str(score.get("score_id")) != str(key):
            raise ValueError("mismatched score ID")
        if key in corrections:
            # Operator corrections are not silently applied to immutable records.
            continue
        sid = str(score["score_id"])
        player = score["name"]
        game = str(score["game"])
        value = score["score"]
        if not sid.isdigit() or not isinstance(player, str) or not player.strip():
            raise ValueError("invalid score identity")
        if not game.isdigit() or isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise ValueError("invalid game or score")
        submitted = aware(score["date"])
        observed = aware(score["first_observed_at"])
        if observed < submitted:
            raise ValueError("observation precedes submission")
        result.append({"score_id": sid, "player_handle": player.upper(),
                       "game_id": int(game), "score": value,
                       "submitted_at": submitted.isoformat(),
                       "observed_at": observed.isoformat()})
    unknown_corrections = set(corrections) - set(scores)
    if unknown_corrections:
        raise ValueError("correction without active score")
    return {"validated": result, "quarantined_corrections": sorted(corrections)}


if __name__ == "__main__":
    import sys
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("secret-score-evidence.json")
    report = validate_journal(json.loads(path.read_text(encoding="utf-8")))
    print(json.dumps({"validated_count": len(report["validated"]),
                      "quarantined_corrections": report["quarantined_corrections"]},
                     indent=2))
