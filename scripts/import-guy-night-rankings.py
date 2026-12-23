"""Read only the Guy Night rank block from a saved Excel workbook."""
import argparse
import datetime
import io
import json
import os
import pathlib
import sys
import urllib.request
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

def read_rows(source):
    workbook = load_workbook(source, read_only=True, data_only=True)
    try:
        sheet = workbook["Achievements"]
        if cell_text(sheet["M2384"].value).casefold() != "rank":
            raise ValueError("Rank header moved")
        rows = []
        for move, rank, name in sheet.iter_rows(min_row=2385, max_row=2395, min_col=12, max_col=14, values_only=True):
            if isinstance(rank, bool) or rank != len(rows) + 1 or cell_text(name).casefold() not in PLAYERS or cell_text(move) not in MOVEMENTS:
                raise ValueError("Unexpected rank, player or arrow")
            rows.append({"rank": int(rank), "player": PLAYERS[cell_text(name).casefold()], "movement": MOVEMENTS[cell_text(move)]})
        if len(rows) != 11 or len({r["player"] for r in rows}) != 11:
            raise ValueError("Incomplete or duplicate rankings")
        return rows
    finally:
        workbook.close()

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
    request = urllib.request.Request(url, headers={"User-Agent": "GuyNightRankings/1.0"})
    with urllib.request.urlopen(request, timeout=45) as response:
        if not response.geturl().startswith("https://"):
            raise ValueError("Insecure download redirect")
        data = response.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES or not data.startswith(b"PK"):
        raise ValueError("Response was not an Excel workbook")
    return io.BytesIO(data)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", type=pathlib.Path, help="Test/import a saved workbook instead of downloading")
    args = parser.parse_args()
    try:
        rows = read_rows(args.file if args.file else fetch_workbook())
        previous = json.loads(TARGET.read_text(encoding="utf-8")) if TARGET.exists() else {}
        if previous.get("rows") == rows:
            print("Rankings unchanged")
            return 0
        updated = datetime.datetime.now(ZoneInfo("America/New_York")).date().isoformat()
        temporary = TARGET.with_suffix(".tmp")
        temporary.write_text(json.dumps({"updated": updated, "rows": rows}, indent=2) + "\n", encoding="utf-8")
        temporary.replace(TARGET)
        print("Rankings imported")
        return 0
    except Exception:
        # Do not expose the private download URL or workbook contents in public Actions logs.
        print("Guy Night import failed. Check the download link, cached workbook values, and ranking cell layout.", file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
