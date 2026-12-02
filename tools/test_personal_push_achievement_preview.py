import unittest
from personal_push_achievement_preview import preview

CUTOFF = "2026-12-01T00:00:00Z"

def award(identifier, verified="2026-12-02T12:00:00Z", method="approved_iscored_score"):
    return {"id": identifier, "player": "DON", "name": "Daily Champion",
            "verified_at": verified, "verification_method": method}

def ledger(*rows):
    return {"schema_version": 1, "awards": list(rows)}

class AchievementPreviewTests(unittest.TestCase):
    def test_new_verified_only(self):
        old = award("old", "2026-11-20T00:00:00Z")
        fresh = award("fresh")
        self.assertEqual(preview(ledger(old), ledger(old, fresh), CUTOFF),
                         {"new_awards": 1, "eligible": 1, "suppressed": 0})

    def test_historical_and_self_entered_suppressed(self):
        result = preview(ledger(), ledger(
            award("historical", "2026-11-20T00:00:00Z"),
            award("self", method="prospective_server_recorded_social_event_self_entered_initials")), CUTOFF)
        self.assertEqual(result, {"new_awards": 2, "eligible": 0, "suppressed": 2})

    def test_missing_baseline_awards_fail_closed(self):
        with self.assertRaises(ValueError):
            preview(ledger(award("old")), ledger(), CUTOFF)

    def test_modified_existing_awards_fail_closed(self):
        with self.assertRaises(ValueError):
            preview(ledger(award("old")), ledger(award("old", method="changed")), CUTOFF)

    def test_duplicate_ids_fail_closed(self):
        with self.assertRaises(ValueError):
            preview(ledger(), ledger(award("x"), award("x")), CUTOFF)

    def test_invalid_cutoff_fail_closed(self):
        with self.assertRaises(ValueError):
            preview(ledger(), ledger(), "2026-12-01")

if __name__ == "__main__":
    unittest.main()
