"""Contract tests for the Guy Night workbook importer (no network access)."""
import importlib.util
import io
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch
from openpyxl import Workbook

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("guy_night_importer", HERE / "import-guy-night-rankings.py")
importer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(importer)
BASELINE = json.loads((HERE.parent / "guy-night-rankings.json").read_text(encoding="utf-8"))
NAMES = {initials: name for name, initials in importer.PLAYERS.items()}
COLUMN_ORDER = ["DON", "SPC", "BGR", "GPS", "VJG", "MAB", "RDG", "FO", "KAK", "POD", "DAY"]


def workbook(rows, mutate=None):
    book = Workbook()
    sheet = book.active
    sheet.title = "Achievements"
    sheet["A2"], sheet["B2"], sheet["C2"] = "Award", "Achievement", "Trophy"
    sheet["A2379"], sheet["A2380"], sheet["A2382"] = "TOTAL", "LEVEL", "TROPHY"
    sheet["D2383"] = "! = Gained a level (Not yet rewarded)"
    sheet["M2384"] = "Rank"
    for index, player in enumerate(COLUMN_ORDER, 4):
        row = next(row for row in rows if row["player"] == player)
        sheet.cell(2, index, NAMES[player].title())
        sheet.cell(2379, index, row["points"])
        sheet.cell(2380, index, row["level"])
        if row["rewardPending"]:
            sheet.cell(2382, index, "!")
    arrows = {"": None, "up": "↑", "down": "↓"}
    for index, row in enumerate(rows, 2385):
        sheet.cell(index, 12, arrows[row["movement"]])
        sheet.cell(index, 13, row["rank"])
        sheet.cell(index, 14, NAMES[row["player"]].title())
    sheet["A2390"] = "LEVELS"
    sheet["B2390"] = "(See Rewards Tab)"
    for entry in BASELINE["levels"][:-1]:
        i = 2389 + entry["level"]
        sheet.cell(i, 1, str(entry["level"]) if entry["level"] >= 16 else entry["level"])
        sheet.cell(i, 2, entry["points"])
        sheet.cell(i, 3, entry["color"].title())
    sheet["A2409"] = "20+"
    sheet["B2409"] = "Plus 200 Each Additional Level"
    sheet["C2409"] = "White"
    if mutate:
        mutate(sheet)
    result = io.BytesIO()
    book.save(result)
    book.close()
    result.seek(0)
    return result


class GuyNightTests(unittest.TestCase):
    def test_complete_snapshot(self):
        rows, levels, above = importer.read_rows(workbook(BASELINE["rows"]))
        self.assertEqual(rows, BASELINE["rows"])
        self.assertEqual(levels[:-1], BASELINE["levels"][:-1])
        self.assertEqual(levels[-1], {"level": 20, "color": "white", "pointsRule": "Plus 200 Each Additional Level"})
        self.assertEqual(above, {"color": "white", "pointsRule": "Plus 200 Each Additional Level"})

    def test_inserted_rows_do_not_change_snapshot(self):
        expected = importer.read_rows(workbook(BASELINE["rows"]))
        def insert_rows(sheet):
            # Insert at multiple locations, including within the two tables.
            for row, count in [(2401, 3), (2393, 2), (2382, 4), (2379, 240), (1, 3)]:
                sheet.insert_rows(row, count)
        self.assertEqual(importer.read_rows(workbook(BASELINE["rows"], insert_rows)), expected)

    def test_anchors_missing_or_ambiguous_fail_closed(self):
        for cell, value in [("A2379", "Total points"), ("A2378", "TOTAL"),
                            ("M2384", None), ("A2390", None), ("A2382", None)]:
            with self.subTest(cell=cell):
                with self.assertRaisesRegex(importer.SourceValidationError, "anchor"):
                    importer.read_rows(workbook(BASELINE["rows"], lambda s: setattr(s[cell], "value", value)))

    def test_duplicate_rank_player_rejected(self):
        with self.assertRaisesRegex(importer.SourceValidationError, "Incomplete or duplicate"):
            importer.read_rows(workbook(BASELINE["rows"], lambda s: setattr(s["N2386"], "value", s["N2385"].value)))

    def test_reward_flag_clears_and_new_flag_appears(self):
        rows = [dict(row) for row in BASELINE["rows"]]
        rows[0]["rewardPending"] = False
        rows[1]["rewardPending"] = True
        rows[1]["points"] = 801
        # Intentionally keep Excel's stored level. Import must not recalculate.
        imported, _, _ = importer.read_rows(workbook(rows))
        self.assertEqual(imported, rows)
        self.assertFalse(imported[0]["rewardPending"])
        self.assertTrue(imported[1]["rewardPending"])

    def test_incomplete_cached_fields_rejected(self):
        for cell, value in [("D2379", None), ("D2380", None), ("D2", "UNKNOWN"), ("D2382", "unexpected")]:
            with self.subTest(cell=cell):
                with self.assertRaises(ValueError):
                    importer.read_rows(workbook(BASELINE["rows"], lambda s: setattr(s[cell], "value", value)))

    def test_excel_level_and_color_are_authoritative(self):
        rows = [dict(row) for row in BASELINE["rows"]]
        rows[0]["level"] -= 1
        imported, levels, above = importer.read_rows(workbook(rows, lambda s: setattr(s["C2398"], "value", "Green")))
        self.assertEqual(imported, rows)
        self.assertEqual(next(l["color"] for l in levels if l["level"] == 9), "green")
        self.assertEqual(above["color"], "white")

    def test_check_and_failed_validation_never_replace_snapshot(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / "snapshot.json"
            saved = json.dumps(BASELINE)
            path.write_text(saved, encoding="utf-8")
            with patch.object(importer, "TARGET", path), patch.object(importer, "fetch_workbook", return_value=workbook(BASELINE["rows"])), patch("sys.argv", ["importer", "--check"]):
                self.assertEqual(importer.main(), 0)
            self.assertEqual(path.read_text(encoding="utf-8"), saved)
            with patch.object(importer, "TARGET", path), patch.object(importer, "fetch_workbook", return_value=workbook(BASELINE["rows"], lambda s: setattr(s["D2379"], "value", None))), patch("sys.argv", ["importer"]):
                self.assertEqual(importer.main(), 1)
            self.assertEqual(path.read_text(encoding="utf-8"), saved)


    def test_ordinary_frame_replacement_retries_once(self):
        class BrowserError(Exception): pass
        calls, delays = [], []
        def operation():
            calls.append(1)
            if len(calls) == 1:
                raise BrowserError("Frame was detached")
            return "downloaded"
        self.assertEqual(importer.fetch_with_retry(operation, BrowserError, delays.append), "downloaded")
        self.assertEqual(len(calls), 2)
        self.assertEqual(delays, [10])

    def test_unknown_or_denied_viewer_errors_never_retry(self):
        class BrowserError(Exception): pass
        for exc in (BrowserError("HTTP 403 Forbidden"), BrowserError("Unknown Chrome error"), importer.SourceValidationError("Excel opened Editing mode")):
            calls=[]
            def operation():
                calls.append(1)
                raise exc
            with self.assertRaises(importer.SourceValidationError):
                importer.fetch_with_retry(operation, BrowserError, lambda _: self.fail("unexpected retry"))
            self.assertEqual(calls, [1])


if __name__ == "__main__":
    unittest.main()
