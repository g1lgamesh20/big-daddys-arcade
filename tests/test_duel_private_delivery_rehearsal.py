import importlib.util
from pathlib import Path
from datetime import datetime, timedelta, timezone
import unittest
import uuid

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

    def evidence(self):
        return dict(recipient_user_id="player-b", subscription_id="private-device-1234",
                    device_kind="private", provider="onesignal",
                    player_pass_verified=True, provider_ownership_verified=True,
                    consent_active=True, revoked=False, evidence_id=str(uuid.uuid4()),
                    verified_at=datetime.now(timezone.utc))

    def test_attested_fixture_dry_run(self):
        result=module.rehearse_with_attestations(attestations=[self.evidence()],**self.snapshot())
        self.assertEqual(result["decision"],"DRY_RUN_ONLY")
        self.assertNotIn("private-device",str(result))

    def test_missing_attestation_blocks(self):
        self.assertEqual(module.rehearse_with_attestations(attestations=[],**self.snapshot())["decision"],"SKIP")

    def test_stale_attestation_blocks(self):
        record=self.evidence();record["verified_at"]-=timedelta(minutes=6)
        self.assertEqual(module.rehearse_with_attestations(attestations=[record],**self.snapshot())["decision"],"SKIP")

    def test_other_players_evidence_blocks(self):
        record=self.evidence();record["recipient_user_id"]="player-c"
        self.assertEqual(module.rehearse_with_attestations(attestations=[record],**self.snapshot())["decision"],"SKIP")

    def test_wrong_device_evidence_blocks(self):
        record=self.evidence();record["subscription_id"]="other-device-1234"
        self.assertEqual(module.rehearse_with_attestations(attestations=[record],**self.snapshot())["decision"],"SKIP")

    def test_shared_tablet_evidence_blocks(self):
        record=self.evidence();record["device_kind"]="shared-tablet"
        self.assertEqual(module.rehearse_with_attestations(attestations=[record],**self.snapshot())["decision"],"SKIP")

    def test_unhashable_evidence_id_blocks_without_crash(self):
        record=self.evidence();record["subscription_id"]=[]
        self.assertEqual(module.rehearse_with_attestations(attestations=[record],**self.snapshot())["decision"],"SKIP")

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
