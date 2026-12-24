"""Import the verified Guy Night rankings, points, levels, and reward flags."""
import argparse
import datetime
import io
import json
import pathlib
import re
import sys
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


class SourceValidationError(ValueError):
    """Known safe diagnostic: does not contain workbook values or URLs."""

def cell_text(value):
    return " ".join(str(value or "").strip().split())

def whole_number(value, minimum, label):
    if isinstance(value, str) and re.fullmatch(r"[+-]?\d+", value.strip()):
        value = int(value.strip())
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not float(value).is_integer() or (minimum is not None and value < minimum) or abs(value) > 9007199254740991:
        raise SourceValidationError(f"Invalid {label} cell")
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
                    raise SourceValidationError("Duplicate player header")
                columns[player] = index
        if set(columns) != set(PLAYERS.values()):
            raise SourceValidationError("Player header changed")

        # Read the saved formula values and the operator's reward flags together.
        totals, levels, _, flags = tuple(sheet.iter_rows(min_row=2379, max_row=2382, min_col=1, max_col=14, values_only=True))
        details = {}
        for player, index in columns.items():
            points = whole_number(totals[index], None, "points")
            level = whole_number(levels[index], 1, "level")
            flag = cell_text(flags[index])
            if flag not in ("", "!"):
                raise SourceValidationError("Unexpected reward flag")
            details[player] = {"points": points, "level": level, "rewardPending": flag == "!"}

        if cell_text(sheet["M2384"].value).casefold() != "rank":
            raise SourceValidationError("Rank header moved")
        rows = []
        for move, rank, name in sheet.iter_rows(min_row=2385, max_row=2395, min_col=12, max_col=14, values_only=True):
            if isinstance(rank, bool) or rank != len(rows) + 1 or cell_text(name).casefold() not in PLAYERS or cell_text(move) not in MOVEMENTS:
                raise SourceValidationError("Unexpected rank, player or arrow")
            player = PLAYERS[cell_text(name).casefold()]
            rows.append({"rank": int(rank), "player": player, "movement": MOVEMENTS[cell_text(move)], **details[player]})
        if len(rows) != len(details) or set(r["player"] for r in rows) != set(details):
            raise SourceValidationError("Incomplete or duplicate rankings")
        # The worksheet owns every level and its color. Read the legend itself,
        # rather than recreating Excel's rules or evaluating any formulas.
        legend = tuple(sheet.iter_rows(min_row=2390, max_row=2409, min_col=1, max_col=3, values_only=True))
        if cell_text(legend[0][0]).casefold() != "levels":
            raise SourceValidationError("Level legend moved")
        valid_colors = {"red", "orange", "black", "green", "blue", "purple", "pink", "grey", "brown", "white"}
        level_data = []
        for index, (level, points, color) in enumerate(legend[1:-1], 2):
            row_number = 2389 + index
            color = cell_text(color).casefold().replace("gray", "grey")
            stored_level = whole_number(level, 2, f"legend level A{row_number}")
            if stored_level != index:
                raise SourceValidationError(f"Unexpected level at A{row_number}")
            if color not in valid_colors:
                raise SourceValidationError(f"Unsupported color at C{row_number}")
            level_data.append({"level": stored_level, "points": whole_number(points, None, f"legend points B{row_number}"), "color": color})
        top_level, top_rule, top_color = legend[-1]
        top_color = cell_text(top_color).casefold().replace("gray", "grey")
        if cell_text(top_level) not in {"20+", "20", "20.0"} or top_color not in valid_colors or not cell_text(top_rule):
            raise SourceValidationError("Invalid final level legend row")
        high_level_rule = {"color": top_color, "pointsRule": cell_text(top_rule)}
        level_data.append({"level": 20, **high_level_rule})
        return rows, level_data, high_level_rule
    finally:
        workbook.close()

class WorkbookLink(HTMLParser):
    """Read the same view-only link published in the ranking popup."""
    url = ""
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("id") == "guy-night-workbook-link":
            self.url = attrs.get("href", "")

def workbook_view_url():
    """Use only the same read-only sharing link visitors see in the app."""
    link = WorkbookLink()
    link.feed(pathlib.Path("index.html").read_text(encoding="utf-8"))
    parsed = urllib.parse.urlsplit(link.url)
    if parsed.scheme != "https" or parsed.hostname != "1drv.ms" or parsed.username or parsed.password:
        raise SourceValidationError("Missing OneDrive sharing link")
    return link.url


def fetch_workbook():
    """Download a temporary copy through Excel's ordinary guest-view interface."""
    from playwright.sync_api import sync_playwright, TimeoutError as BrowserTimeout

    # Fresh guest session, no account login, cookies from other runs, or credentials.
    # Do not use a hidden file API or try to get past download restrictions.
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        context = browser.new_context(accept_downloads=True, locale="en-US")
        try:
            page = context.new_page()
            page.set_default_timeout(30_000)
            response = page.goto(workbook_view_url(), wait_until="domcontentloaded", timeout=60_000)
            if response is not None and response.status >= 400:
                print(f"OneDrive viewer HTTP status: {response.status}", file=sys.stderr)
                raise SourceValidationError("OneDrive viewer unavailable")
            print("Opened public OneDrive viewer; awaiting Excel.")
            excel = page.frame_locator("iframe#WacFrame_Excel_0")
            mode = excel.locator("#ModeSwitcher")
            try:
                mode.wait_for(state="visible", timeout=60_000)
            except BrowserTimeout:
                raise SourceValidationError("Excel mode control did not appear")
            print("Excel mode control reached.")
            # Accept the visible Viewing label or its accessible name, not a hidden
            # state or an editing session. No sign-in or permissions changes.
            viewing = excel.locator('#ModeSwitcher[aria-label*="Viewing"], #ModeSwitcher:has-text("Viewing")')
            try:
                viewing.wait_for(state="visible", timeout=30_000)
            except BrowserTimeout:
                label = (mode.get_attribute("aria-label") or "") + " " + (mode.inner_text() or "")
                if "Editing" in label:
                    raise SourceValidationError("Excel opened Editing mode; import cancelled")
                raise SourceValidationError("Excel Viewing mode could not be confirmed")
            print("Confirmed Excel Viewing mode.")
            excel.locator("#FileMenuFlyoutLauncher").click()
            excel.get_by_text("Create a Copy", exact=True).click()
            print("Opening the authorized Download a Copy command.")
            with page.expect_download(timeout=60_000) as download_event:
                excel.get_by_text("Download a Copy", exact=True).click()
            download = download_event.value
            if pathlib.Path(download.suggested_filename).suffix.casefold() not in {".xlsm", ".xlsx"}:
                raise SourceValidationError("Unexpected download type")
            path = download.path()
            if path.stat().st_size > MAX_BYTES:
                raise SourceValidationError("Workbook exceeds size limit")
            data = path.read_bytes()
            if not data.startswith(b"PK"):
                raise SourceValidationError("Download was not an Excel workbook")
            print("Temporary Excel workbook downloaded; validating source cells.")
            return io.BytesIO(data)
        finally:
            # Closing the guest context deletes the downloaded file automatically.
            context.close()
            browser.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", type=pathlib.Path, help="Test/import a saved workbook instead of downloading")
    parser.add_argument("--check", action="store_true", help="Validate only; never write or publish a snapshot")
    args = parser.parse_args()
    try:
        rows, levels, above = read_rows(args.file if args.file else fetch_workbook())
        previous = json.loads(TARGET.read_text(encoding="utf-8")) if TARGET.exists() else {}
        updated = datetime.datetime.now(ZoneInfo("America/New_York")).date().isoformat()
        snapshot = {**previous, "updated": updated, "rows": rows, "levels": levels, "levelsAbove20": above}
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
    except SourceValidationError as exc:
        print(f'Guy Night source validation: {exc}', file=sys.stderr)
        return 1
    except Exception as exc:
        print(f'Import error category: {type(exc).__name__}', file=sys.stderr)
        # Do not expose the private download URL or workbook contents in public Actions logs.
        print("Guy Night import failed. Check the download link, cached workbook values, and ranking cell layout.", file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
