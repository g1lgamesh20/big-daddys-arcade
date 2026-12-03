import importlib.util
from pathlib import Path
from datetime import datetime, timezone, timedelta
import unittest
import uuid

path=Path(__file__).resolve().parents[1]/"tools"/"duel_private_attestation_review.py"
spec=importlib.util.spec_from_file_location("duel_attestation",path)
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class AttestationFormatTests(unittest.TestCase):
    def setUp(self):
        self.now=datetime.now(timezone.utc)
        self.record=dict(recipient_user_id="player-b",subscription_id="private-device-1234",
                         device_kind="private",provider="onesignal",player_pass_verified=True,
                         provider_ownership_verified=True,consent_active=True,revoked=False,
                         evidence_id=str(uuid.uuid4()),verified_at=self.now)
    def check(self,record=None,**kwargs):
        return module.validate_attestation(record=self.record if record is None else record,
                  recipient_user_id=kwargs.get("recipient_user_id","player-b"),
                  subscription_id=kwargs.get("subscription_id","private-device-1234"),now=self.now)
    def test_valid_shape_only_not_ownership_proof(self):
        self.assertTrue(self.check())
    def test_wrong_player(self):
        self.assertFalse(self.check(recipient_user_id="player-c"))
    def test_wrong_subscription(self):
        self.assertFalse(self.check(subscription_id="other-device-1234"))
    def test_shared_tablet(self):
        self.record["device_kind"]="shared-tablet";self.assertFalse(self.check())
    def test_unverified_provider(self):
        self.record["provider_ownership_verified"]=False;self.assertFalse(self.check())
    def test_string_true_rejected(self):
        self.record["provider_ownership_verified"]="true";self.assertFalse(self.check())
    def test_expired_evidence(self):
        self.record["verified_at"]=self.now-timedelta(minutes=6);self.assertFalse(self.check())
    def test_future_evidence(self):
        self.record["verified_at"]=self.now+timedelta(seconds=1);self.assertFalse(self.check())
    def test_revoked(self):
        self.record["revoked"]=True;self.assertFalse(self.check())
    def test_missing_consent(self):
        self.record["consent_active"]=False;self.assertFalse(self.check())
    def test_missing_evidence_id(self):
        del self.record["evidence_id"];self.assertFalse(self.check())
    def test_naive_timestamp(self):
        self.record["verified_at"]=datetime.now();self.assertFalse(self.check())

if __name__=="__main__":
    unittest.main()
