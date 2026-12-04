import unittest
from duel_evidence_ingestion_preview import validate_journal

def sample():
    return {"policy":"post_2026_11_19_approved_iscored_scores",
            "scores":{"393098":{"score_id":"393098","name":"FO","game":"50217",
                "score":11400,"date":"2026-12-03T20:21:57-06:00",
                "first_observed_at":"2026-12-04T05:16:13+00:00"}},
            "corrections":{}}

class EvidenceIngestionTests(unittest.TestCase):
    def test_central_timestamp_preserved(self):
        result=validate_journal(sample())
        self.assertEqual(result["validated"][0]["submitted_at"],"2026-12-03T20:21:57-06:00")

    def test_correction_quarantined(self):
        j=sample()
        j["corrections"]["393098"]={"reason":"operator correction"}
        result=validate_journal(j)
        self.assertEqual(result["validated"],[])
        self.assertEqual(result["quarantined_corrections"],["393098"])

    def test_mismatched_id_rejected(self):
        j=sample()
        j["scores"]["393098"]["score_id"]="other"
        with self.assertRaises(ValueError): validate_journal(j)

    def test_naive_timestamp_rejected(self):
        j=sample()
        j["scores"]["393098"]["date"]="2026-12-03T20:21:57"
        with self.assertRaises(ValueError): validate_journal(j)

    def test_observed_before_submission_rejected(self):
        j=sample()
        j["scores"]["393098"]["first_observed_at"]="2026-12-03T00:00:00Z"
        with self.assertRaises(ValueError): validate_journal(j)

    def test_unexpected_policy_rejected(self):
        j=sample()
        j["policy"]="other"
        with self.assertRaises(ValueError): validate_journal(j)

if __name__=="__main__":
    unittest.main()
