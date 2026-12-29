"""Import the verified Guy Night rankings, points, levels, and reward flags."""
import argparse
import datetime
import io
import json
import pathlib
import re
import sys
import time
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


def unique_row(records, predicate, label, start=0, stop=None):
    matches = [index for index in range(start, len(records) if stop is None else stop)
               if predicate(records[index])]
    if len(matches) != 1:
        raise SourceValidationError(f"Missing or ambiguous {label} anchor")
    return matches[0]


def read_rows(source):
    workbook = load_workbook(source, read_only=True, data_only=True)
    try:
        sheet = workbook["Achievements"]
        # Locate the worksheet's existing labels, not physical row numbers.
        # Rows inserted above or inside the summary may shift each anchor.
        records = list(sheet.iter_rows(min_col=1, max_col=14, values_only=True))
        header_index = unique_row(
            records,
            lambda row: tuple(cell_text(v).casefold() for v in row[:3]) == ("award", "achievement", "trophy"),
            "player header",
        )
        header = records[header_index]
        columns = {}
        for index, value in enumerate(header[3:], 3):
            player = PLAYERS.get(cell_text(value).casefold())
            if player:
                if player in columns:
                    raise SourceValidationError("Duplicate player header")
                columns[player] = index
        if set(columns) != set(PLAYERS.values()):
            raise SourceValidationError("Player header changed")

        def anchor(label):
            return unique_row(records, lambda row: cell_text(row[0]).casefold() == label,
                              label, start=header_index + 1)

        total_index = anchor("total")
        level_index = anchor("level")
        flag_index = anchor("trophy")
        legend_index = anchor("levels")
        if not header_index < total_index < level_index < flag_index < legend_index:
            raise SourceValidationError("Summary anchors out of order")
        rank_index = unique_row(records, lambda row: cell_text(row[12]).casefold() == "rank",
                                "rank", start=flag_index + 1, stop=legend_index)
        totals, levels, flags = (records[i] for i in (total_index, level_index, flag_index))
        # Use Excel's cached formula values and manual reward flags verbatim.
        details = {}
        for player, index in columns.items():
            points = whole_number(totals[index], None, "points")
            level = whole_number(levels[index], 1, "level")
            flag = cell_text(flags[index])
            if flag not in ("", "!"):
                raise SourceValidationError("Unexpected reward flag")
            details[player] = {"points": points, "level": level, "rewardPending": flag == "!"}

        # The worksheet owns every level and its color. Read its legend, even
        # when its rows move or blank rows are inserted. Do not evaluate formulas.
        valid_colors = {"red", "orange", "black", "green", "blue", "purple", "pink", "grey", "brown", "white"}
        level_data = []
        final_index = None
        for index in range(legend_index + 1, len(records)):
            level, points, color = records[index][:3]
            if all(value is None or value == "" for value in (level, points, color)):
                continue
            row_number = index + 1
            color = cell_text(color).casefold().replace("gray", "grey")
            if color not in valid_colors:
                raise SourceValidationError(f"Unsupported color at C{row_number}")
            if len(level_data) == 18:
                if cell_text(level) not in {"20+", "20", "20.0"} or not cell_text(points):
                    raise SourceValidationError("Invalid final level legend row")
                high_level_rule = {"color": color, "pointsRule": cell_text(points)}
                level_data.append({"level": 20, **high_level_rule})
                final_index = index
                break
            stored_level = whole_number(level, 2, f"legend level A{row_number}")
            if stored_level != len(level_data) + 2:
                raise SourceValidationError(f"Unexpected level at A{row_number}")
            level_data.append({"level": stored_level, "points": whole_number(points, None, f"legend points B{row_number}"), "color": color})
        if final_index is None:
            raise SourceValidationError("Incomplete level legend")

        # The ranking table shares physical rows with the color legend; read
        # its own columns through the validated end of the summary block.
        rows = []
        for record in records[rank_index + 1:final_index + 1]:
            move, rank, name = record[11:14]
            if all(value is None or value == "" for value in (move, rank, name)):
                continue
            stored_rank = whole_number(rank, 1, "rank")
            if stored_rank != len(rows) + 1 or cell_text(name).casefold() not in PLAYERS or cell_text(move) not in MOVEMENTS:
                raise SourceValidationError("Unexpected rank, player or arrow")
            player = PLAYERS[cell_text(name).casefold()]
            rows.append({"rank": stored_rank, "player": player, "movement": MOVEMENTS[cell_text(move)], **details[player]})
        if len(rows) != len(details) or set(r["player"] for r in rows) != set(details):
            raise SourceValidationError("Incomplete or duplicate rankings")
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


def fetch_workbook_once():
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


def viewer_error_kind(exc):
    """Safe diagnostic categories; never emit the sharing URL or workbook contents."""
    message = str(exc).casefold()
    if any(marker in message for marker in ("403", "401", "forbidden", "unauthorized", "access denied", "permission", "sign in", "login", "captcha")):
        return "viewer_access_denied"
    # A frame may be replaced while the Excel web application initializes.
    # Retry only specific transport/navigation errors, never permission denial,
    # sign-in, editing mode, an unknown viewer error, or download restrictions.
    for label, markers in (
        ("frame_replaced", ("frame was detached", "frame detached", "execution context was destroyed", "navigation was interrupted")),
        ("connection_interrupted", ("net::err_connection_reset", "net::err_connection_closed", "net::err_timed_out")),
    ):
        if any(marker in message for marker in markers):
            return label
    return "viewer_error"

def fetch_with_retry(operation, browser_error, sleeper=time.sleep):
    for attempt in range(2):
        try:
            return operation()
        except browser_error as exc:
            kind = viewer_error_kind(exc)
            print(f"OneDrive viewer diagnostic: {kind}", file=sys.stderr)
            if attempt == 0 and kind in ("frame_replaced", "connection_interrupted"):
                print("Temporary viewer interruption; retrying the same permitted read once.", file=sys.stderr)
                sleeper(10)
                continue
            raise SourceValidationError(f"OneDrive browser read failed ({kind}); last published rankings preserved") from None

def fetch_workbook():
    from playwright.sync_api import Error as BrowserError
    return fetch_with_retry(fetch_workbook_once, BrowserError)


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
