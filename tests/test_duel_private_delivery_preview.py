import importlib.util
from pathlib import Path
from datetime import datetime, timedelta, timezone
import unittest

path = Path(__file__).resolve().parents[1] / "tools" / "duel_private_delivery_preview.py"
spec = importlib.util.spec_from_file_location("duel_delivery_preview", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class DeliveryPreviewTests(unittest.TestCase):
    def base(self):
        return dict(event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000", recipient_user_id="player-b",
                    duel_opponent_user_id="player-b", duel_status="pending",
                    response_deadline=datetime.now(timezone.utc) + timedelta(hours=3),
                    lease_valid=True, candidate_subscription_ids=["private-device-123"],
                    trusted_private_subscription_ids=["private-device-123"],
                    identity_verified=True, provider_ownership_verified=True,
                    consent_active=True)

    def test_preview_redacts_target(self):
        result = module.preview_delivery(**self.base())
        self.assertEqual(result["decision"], "PREVIEW_ONLY")
        self.assertNotIn("private-device", str(result))

    def test_revoked_target_skipped(self):
        p = self.base(); p["trusted_private_subscription_ids"] = []
        self.assertEqual(module.preview_delivery(**p)["reason"], "untrusted-target")

    def test_shared_tablet_skipped(self):
        p = self.base(); p["candidate_subscription_ids"] = ["shared-tablet-123"]
        self.assertEqual(module.preview_delivery(**p)["decision"], "SKIP")

    def test_expired_duel_skipped(self):
        p = self.base(); p["response_deadline"] = datetime.now(timezone.utc) - timedelta(seconds=1)
        self.assertEqual(module.preview_delivery(**p)["reason"], "expired")

    def test_declined_duel_skipped(self):
        p = self.base(); p["duel_status"] = "declined"
        self.assertEqual(module.preview_delivery(**p)["reason"], "duel-not-pending")

    def test_wrong_recipient_skipped(self):
        p = self.base(); p["recipient_user_id"] = "player-c"
        self.assertEqual(module.preview_delivery(**p)["reason"], "recipient-mismatch")

    def test_missing_provider_verification_skipped(self):
        p = self.base(); p["provider_ownership_verified"] = False
        self.assertEqual(module.preview_delivery(**p)["decision"], "SKIP")

    def test_opted_out_skipped(self):
        p = self.base(); p["consent_active"] = False
        self.assertEqual(module.preview_delivery(**p)["decision"], "SKIP")

    def test_missing_lease_skipped(self):
        p = self.base(); p["lease_valid"] = False
        self.assertEqual(module.preview_delivery(**p)["decision"], "SKIP")

    def test_string_flags_are_not_proof(self):
        p = self.base(); p["provider_ownership_verified"] = "true"
        self.assertEqual(module.preview_delivery(**p)["decision"], "SKIP")

    def test_numeric_lease_flag_is_not_proof(self):
        p = self.base(); p["lease_valid"] = 1
        self.assertEqual(module.preview_delivery(**p)["reason"], "invalid-lease")

    def test_malformed_event_key_skipped(self):
        p = self.base(); p["event_key"] = "duel-invitation:example"
        self.assertEqual(module.preview_delivery(**p)["reason"], "invalid-event")

    def test_malformed_target_skipped(self):
        p = self.base(); p["candidate_subscription_ids"] = ["*"]
        self.assertEqual(module.preview_delivery(**p)["reason"], "invalid-targets")

    def test_hyphen_only_event_rejected(self):
        p = self.base(); p["event_key"] = "duel-invitation:" + "-" * 36
        self.assertEqual(module.preview_delivery(**p)["reason"], "invalid-event")

    def test_noncanonical_uuid_rejected(self):
        p = self.base(); p["event_key"] = "duel-invitation:123e4567e89b12d3a456426614174000"
        self.assertEqual(module.preview_delivery(**p)["reason"], "invalid-event")

    def test_naive_deadline_rejected(self):
        p = self.base(); p["response_deadline"] = datetime.utcnow()
        self.assertEqual(module.preview_delivery(**p)["reason"], "invalid-deadline")

    def test_empty_targets_skipped(self):
        p = self.base(); p["candidate_subscription_ids"] = []
        self.assertEqual(module.preview_delivery(**p)["decision"], "SKIP")

if __name__ == "__main__":
    unittest.main()
