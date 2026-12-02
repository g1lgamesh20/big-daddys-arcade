#!/usr/bin/env python3
"""Read-only, fail-closed preview of prospective verified achievement pushes.

Compares the committed GitHub ledger (HEAD) with the current working-tree
ledger after award issuance. Never calls Supabase or OneSignal, and never
prints player identifiers. This is NOT a sender or an activation mechanism.
"""
import json
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEDGER = "verified-challenge-awards.json"
SAFE_ID = re.compile(r"^[A-Za-z0-9:_-]{1,145}$")
SAFE_HANDLE = re.compile(r"^[A-Z0-9 ]{1,24}$")


def timestamp(value):
    if not isinstance(value, str):
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo is not None else None


def index_ledger(data):
    if not isinstance(data, dict) or data.get("schema_version") != 1 or not isinstance(data.get("awards"), list):
        raise ValueError("Invalid award ledger")
    indexed = {}
    for row in data["awards"]:
        if not isinstance(row, dict) or not isinstance(row.get("id"), str) or row["id"] in indexed:
            raise ValueError("Invalid or duplicate award ID")
        indexed[row["id"]] = row
    return indexed


def preview(previous, current, cutoff):
    activated = timestamp(cutoff)
    if activated is None:
        raise ValueError("Timezone-aware activation cutoff required")
    before, after = index_ledger(previous), index_ledger(current)
    if not before.keys() <= after.keys():
        raise ValueError("Award ledger history was removed")
    if any(before[key] != after[key] for key in before):
        raise ValueError("Previously committed award changed")
    eligible = 0
    suppressed = 0
    for key in after.keys() - before.keys():
        row = after[key]
        verified = timestamp(row.get("verified_at"))
        method = row.get("verification_method")
        if (not SAFE_ID.fullmatch(key) or not SAFE_HANDLE.fullmatch(str(row.get("player", "")))
            or not isinstance(row.get("name"), str) or not row["name"].strip()
            or not isinstance(method, str) or not method.strip()
            or re.search(r"self.entered|unverified|preview|prospective", method, re.I)
            or verified is None or verified < activated):
            suppressed += 1
        else:
            eligible += 1
    return {"new_awards": len(after) - len(before), "eligible": eligible, "suppressed": suppressed}


def main():
    import os
    cutoff = os.environ.get("PERSONAL_PUSH_ACTIVATED_AT")
    if not cutoff:
        print("Personal push preview OFF: activation cutoff not configured")
        return
    baseline = subprocess.run(
        ["git", "show", "HEAD:" + LEDGER], cwd=ROOT,
        check=True, capture_output=True, text=True
    ).stdout
    current = (ROOT / LEDGER).read_text(encoding="utf-8")
    result = preview(json.loads(baseline), json.loads(current), cutoff)
    print("Personal push read-only award delta:", json.dumps(result, sort_keys=True))
    print("No queue writes or notification sends")


if __name__ == "__main__":
    main()
