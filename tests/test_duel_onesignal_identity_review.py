import importlib.util
from pathlib import Path
import unittest

path=Path(__file__).resolve().parents[1]/"tools"/"duel_onesignal_identity_review.py"
spec=importlib.util.spec_from_file_location("identity_review",path)
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

SUB="123e4567-e89b-12d3-a456-426614174000"
USER="123e4567-e89b-12d3-a456-426614174001"

class ProviderIdentityTests(unittest.TestCase):
    def params(self):
        return dict(provider_response={"identity":{"external_id":"arcade-pass-123"}},
                    subscription_id=SUB,expected_external_id="arcade-pass-123",
                    authenticated_user_id=USER,verified_pass_user_id=USER)
    def test_exact_provider_alias(self):
        self.assertTrue(module.validate_provider_identity(**self.params()))
    def test_other_player_alias(self):
        p=self.params();p["provider_response"]["identity"]["external_id"]="other"
        self.assertFalse(module.validate_provider_identity(**p))
    def test_wrong_authenticated_pass(self):
        p=self.params();p["verified_pass_user_id"]=SUB
        self.assertFalse(module.validate_provider_identity(**p))
    def test_missing_identity(self):
        p=self.params();p["provider_response"]={}
        self.assertFalse(module.validate_provider_identity(**p))
    def test_wrong_alias_shape(self):
        p=self.params();p["provider_response"]["identity"]=[{"external_id":"arcade-pass-123"}]
        self.assertFalse(module.validate_provider_identity(**p))
    def test_empty_external_id(self):
        p=self.params();p["provider_response"]["identity"]["external_id"]=""
        self.assertFalse(module.validate_provider_identity(**p))
    def test_bad_subscription_id(self):
        p=self.params();p["subscription_id"]="private-device-1234"
        self.assertFalse(module.validate_provider_identity(**p))
    def test_unverified_user_id(self):
        p=self.params();p["authenticated_user_id"]="not-a-uuid"
        self.assertFalse(module.validate_provider_identity(**p))

if __name__=="__main__":
    unittest.main()
