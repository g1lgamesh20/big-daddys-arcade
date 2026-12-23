"""Import the verified Guy Night rankings, points, levels, and reward flags."""
import argparse
import datetime
import io
import json
import os
import pathlib
import sys
import urllib.request
import urllib.error
import urllib.parse
from html.parser import HTMLParser
from zoneinfo import ZoneInfo

from openpyxl import load_workbook

PLAYERS = {
    "don": "DON", "steve": "SPC", "rich": "RDG", "dugong": "DAY",
    "fast o": "FO", "kevin": "KAK", "p pod": "POD", "vito": "VJG",
    "brad": "BGR", "helmet": "MAB", "pierogi": "GPS",
}
MOVEMENTS = {"": "", "↑": "up", "↓": "down"}
TARGET = pathlib.Path("guy-night-rankings.json")
MAX_BYTES = 30 * 1024 * 1024

def cell_text(value):
    return " ".join(str(value or "").strip().split())

def whole_number(value, minimum, label):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not float(value).is_integer() or value < minimum:
        raise ValueError(f"Invalid {label} cell")
    return int(value)


def read_rows(source):
    workbook = load_workbook(source, read_only=True, data_only=True)
    try:
        sheet = workbook["Achievements"]
        # Names in row 2 identify the player columns; never infer from rank order.
        header = next(sheet.iter_rows(min_row=2, max_row=2, min_col=1, max_col=14, values_only=True))
        columns = {}
        for index, value in enumerate(header):
            player = PLAYERS.get(cell_text(value).casefold())
            if player:
                if player in columns:
                    raise ValueError("Duplicate player header")
                columns[player] = index
        if set(columns) != set(PLAYERS.values()):
            raise ValueError("Player header changed")

        # Read the saved formula values and the operator's reward flags together.
        totals, levels, _, flags = tuple(sheet.iter_rows(min_row=2379, max_row=2382, min_col=1, max_col=14, values_only=True))
        details = {}
        for player, index in columns.items():
            points = whole_number(totals[index], 0, "points")
            level = whole_number(levels[index], 1, "level")
            flag = cell_text(flags[index])
            if flag not in ("", "!"):
                raise ValueError("Unexpected reward flag")
            details[player] = {"points": points, "level": level, "rewardPending": flag == "!"}

        if cell_text(sheet["M2384"].value).casefold() != "rank":
            raise ValueError("Rank header moved")
        rows = []
        for move, rank, name in sheet.iter_rows(min_row=2385, max_row=2395, min_col=12, max_col=14, values_only=True):
            if isinstance(rank, bool) or rank != len(rows) + 1 or cell_text(name).casefold() not in PLAYERS or cell_text(move) not in MOVEMENTS:
                raise ValueError("Unexpected rank, player or arrow")
            player = PLAYERS[cell_text(name).casefold()]
            rows.append({"rank": int(rank), "player": player, "movement": MOVEMENTS[cell_text(move)], **details[player]})
        if len(rows) != len(details) or set(r["player"] for r in rows) != set(details):
            raise ValueError("Incomplete or duplicate rankings")
        if any(a["points"] < b["points"] for a, b in zip(rows, rows[1:])):
            raise ValueError("Rankings do not match cached points")
        return rows
    finally:
        workbook.close()


def build_snapshot(rows, previous, updated):
    # The existing level legend was verified from the workbook by the operator.
    # Reject inconsistent levels instead of publishing incomplete or incorrect colors.
    levels = previous.get("levels")
    above = previous.get("levelsAbove20")
    colors = {"red", "orange", "black", "green", "blue", "purple", "pink", "grey", "brown", "white"}
    if not isinstance(levels, list) or [entry.get("level") for entry in levels] != list(range(2, 21)):
        raise ValueError("Missing or invalid level legend")
    thresholds = [whole_number(entry.get("points"), 1, "level threshold") for entry in levels]
    if thresholds != sorted(set(thresholds)) or any(entry.get("color") not in colors for entry in levels):
        raise ValueError("Invalid level legend")
    if not isinstance(above, dict) or above.get("color") != "white":
        raise ValueError("Missing high-level rule")
    increment = whole_number(above.get("pointsPerLevel"), 1, "level increment")
    for row in rows:
        expected = 1 + sum(row["points"] >= threshold for threshold in thresholds)
        if expected == 20:
            expected += (row["points"] - thresholds[-1]) // increment
        if row["level"] != expected:
            raise ValueError("Cached level does not match verified level thresholds")
    return {**previous, "updated": updated, "rows": rows}

class WorkbookLink(HTMLParser):
    """Read the same view-only link published in the ranking popup."""
    url = ""
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("id") == "guy-night-workbook-link":
            self.url = attrs.get("href", "")

def workbook_download_url():
    override = os.environ.get("GUY_NIGHT_WORKBOOK_DOWNLOAD_URL", "")
    if override:
        return override
    link = WorkbookLink()
    link.feed(pathlib.Path("index.html").read_text(encoding="utf-8"))
    parsed = urllib.parse.urlsplit(link.url)
    if parsed.scheme != "https" or parsed.hostname != "1drv.ms":
        raise ValueError("Missing OneDrive link")
    query = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    query = [(key, value) for key, value in query if key != "download"]
    query.append(("download", "1"))
    return urllib.parse.urlunsplit(parsed._replace(query=urllib.parse.urlencode(query)))

def fetch_workbook():
    url = workbook_download_url()
    if not url.startswith("https://"):
        raise ValueError("An HTTPS workbook download URL is required")
    def download(candidate):
        request = urllib.request.Request(candidate, headers={"User-Agent": "GuyNightRankings/1.0"})
        with urllib.request.urlopen(request, timeout=45) as response:
            final_url = response.geturl()
            if not final_url.startswith("https://"):
                raise ValueError("Insecure download redirect")
            return response.read(MAX_BYTES + 1), final_url
    data, final_url = download(url)
    # A short OneDrive link can redirect to the viewer and lose its query.
    # Only try the download parameter on the actual OneDrive viewer redirect.
    if not data.startswith(b"PK") and not os.environ.get("GUY_NIGHT_WORKBOOK_DOWNLOAD_URL"):
        parsed = urllib.parse.urlsplit(final_url)
        if parsed.hostname == "onedrive.live.com":
            query = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
            if not any(key == "download" and value == "1" for key, value in query):
                query = [(key, value) for key, value in query if key != "download"]
                query.append(("download", "1"))
                data, _ = download(urllib.parse.urlunsplit(parsed._replace(query=urllib.parse.urlencode(query))))
    if len(data) > MAX_BYTES or not data.startswith(b"PK"):
        print("Download did not return an Excel workbook.", file=sys.stderr)
        raise ValueError("Response was not an Excel workbook")
    print("Excel workbook downloaded; validating rank cells.")
    return io.BytesIO(data)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", type=pathlib.Path, help="Test/import a saved workbook instead of downloading")
    parser.add_argument("--check", action="store_true", help="Validate only; never write or publish a snapshot")
    args = parser.parse_args()
    try:
        rows = read_rows(args.file if args.file else fetch_workbook())
        previous = json.loads(TARGET.read_text(encoding="utf-8")) if TARGET.exists() else {}
        updated = datetime.datetime.now(ZoneInfo("America/New_York")).date().isoformat()
        snapshot = build_snapshot(rows, previous, updated)
        if args.check:
            print("Validated full Guy Night snapshot (no publication)")
            return 0
        if previous == snapshot:
            print("Rankings already verified today")
            return 0
        temporary = TARGET.with_suffix(".tmp")
        temporary.write_text(json.dumps(snapshot, indent=2) + "\n", encoding="utf-8")
        temporary.replace(TARGET)
        print("Rankings imported")
        return 0
    except urllib.error.HTTPError as exc:
        print(f'OneDrive HTTP status: {exc.code}', file=sys.stderr)
        return 1
    except Exception as exc:
        print(f'Import error category: {type(exc).__name__}', file=sys.stderr)
        # Do not expose the private download URL or workbook contents in public Actions logs.
        print("Guy Night import failed. Check the download link, cached workbook values, and ranking cell layout.", file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
