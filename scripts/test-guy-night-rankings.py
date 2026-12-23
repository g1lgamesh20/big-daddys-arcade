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
COLUMN_ORDER = ["DON", "SPC", "GPS", "VJG", "BGR", "MAB", "RDG", "FO", "KAK", "POD", "DAY"]


def workbook(rows, mutate=None):
    book = Workbook()
    sheet = book.active
    sheet.title = "Achievements"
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
    if mutate:
        mutate(sheet)
    result = io.BytesIO()
    book.save(result)
    book.close()
    result.seek(0)
    return result


class GuyNightTests(unittest.TestCase):
    def test_complete_snapshot(self):
        rows = importer.read_rows(workbook(BASELINE["rows"]))
        self.assertEqual(rows, BASELINE["rows"])
        result = importer.build_snapshot(rows, BASELINE, "2026-12-24")
        self.assertEqual(result["levels"], BASELINE["levels"])
        self.assertEqual(result["levelsAbove20"], BASELINE["levelsAbove20"])
        self.assertEqual(result["updated"], "2026-12-24")

    def test_reward_flag_clears_and_new_flag_appears(self):
        rows = [dict(row) for row in BASELINE["rows"]]
        rows[0]["rewardPending"] = False
        rows[1]["rewardPending"] = True
        rows[1]["points"] = 801
        rows[1]["level"] = 8
        data = importer.build_snapshot(importer.read_rows(workbook(rows)), BASELINE, "2026-12-24")
        self.assertEqual(data["rows"], rows)
        self.assertFalse(data["rows"][0]["rewardPending"])
        self.assertTrue(data["rows"][1]["rewardPending"])

    def test_incomplete_cached_fields_rejected(self):
        for cell, value in [("D2379", None), ("D2380", None), ("D2", "UNKNOWN"), ("D2382", "unexpected")]:
            with self.subTest(cell=cell):
                with self.assertRaises(ValueError):
                    importer.read_rows(workbook(BASELINE["rows"], lambda s: setattr(s[cell], "value", value)))

    def test_stale_level_rejected(self):
        rows = [dict(row) for row in BASELINE["rows"]]
        rows[0]["level"] -= 1
        with self.assertRaises(ValueError):
            importer.build_snapshot(importer.read_rows(workbook(rows)), BASELINE, "2026-12-24")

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


if __name__ == "__main__":
    unittest.main()
