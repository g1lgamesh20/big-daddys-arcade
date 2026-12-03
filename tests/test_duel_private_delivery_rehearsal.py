import importlib.util
from pathlib import Path
from datetime import datetime, timedelta, timezone
import unittest

path = Path(__file__).resolve().parents[1] / "tools" / "duel_private_delivery_rehearsal.py"
spec = importlib.util.spec_from_file_location("duel_rehearsal", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class RehearsalTests(unittest.TestCase):
    def snapshot(self):
        return dict(event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
                    recipient_user_id="player-b", duel_opponent_user_id="player-b",
                    duel_status="pending",
                    response_deadline=datetime.now(timezone.utc)+timedelta(hours=2),
                    lease_valid=True, candidate_subscription_ids=["private-device-1234"],
                    trusted_private_subscription_ids=["private-device-1234"],
                    identity_verified=True, provider_ownership_verified=True,
                    consent_active=True)

    def test_safe_fixture_is_redacted_dry_run(self):
        x = module.rehearse_private_duel_delivery(**self.snapshot())
        self.assertEqual(x["decision"], "DRY_RUN_ONLY")
        self.assertNotIn("private-device", str(x))
        self.assertNotIn("include_subscription_ids", str(x))

    def test_revocation_between_claim_and_rehearsal_blocks(self):
        s=self.snapshot(); s["trusted_private_subscription_ids"]=[]
        self.assertEqual(module.rehearse_private_duel_delivery(**s)["reason"],"untrusted-target")

    def test_missing_ownership_blocks(self):
        s=self.snapshot(); s["provider_ownership_verified"]=False
        self.assertEqual(module.rehearse_private_duel_delivery(**s)["decision"],"SKIP")

    def test_shared_tablet_blocks(self):
        s=self.snapshot(); s["candidate_subscription_ids"]=["shared-tablet-1234"]
        self.assertEqual(module.rehearse_private_duel_delivery(**s)["decision"],"SKIP")

    def test_wrong_player_blocks(self):
        s=self.snapshot(); s["duel_opponent_user_id"]="player-c"
        self.assertEqual(module.rehearse_private_duel_delivery(**s)["reason"],"recipient-mismatch")

    def test_invalid_subscription_rejected(self):
        s=self.snapshot(); s["candidate_subscription_ids"]=["bad*id"]
        self.assertEqual(module.rehearse_private_duel_delivery(**s)["reason"],"invalid-targets")

if __name__ == "__main__":
    unittest.main()
