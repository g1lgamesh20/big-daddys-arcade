"""Static safety guard tests for dormant Edge Function (NOT runtime auth tests)."""
from pathlib import Path
import unittest

SOURCE = (Path(__file__).resolve().parents[1] /
          "supabase/functions/duel-onesignal-identity-preflight/index.ts").read_text()

SIGNER = (Path(__file__).resolve().parents[1] /
          "supabase/functions/duel-onesignal-identity-preflight/identity-signing.ts").read_text()

class IdentityIssuerSafetyGuards(unittest.TestCase):
    def test_signing_disabled_by_default(self):
        self.assertIn('Deno.env.get("DUEL_IDENTITY_ISSUANCE_ENABLED") !== "true"', SOURCE)
    def test_separate_staging_app_required(self):
        self.assertIn('Deno.env.get("DUEL_STAGING_ONESIGNAL_APP_ID")', SOURCE)
        self.assertIn('appId.toLowerCase() === productionAppId', SOURCE)
    def test_staging_supabase_project_required(self):
        self.assertIn('const STAGING_SUPABASE_ORIGIN = "https://ndpqwuqphxezbrvqboyw.supabase.co"', SOURCE)
        self.assertIn("url !== STAGING_SUPABASE_ORIGIN", SOURCE)
        self.assertIn('error: "staging_project_required"', SOURCE)
    def test_provider_toggle_gate(self):
        self.assertIn('Deno.env.get("DUEL_STAGING_PROVIDER_VERIFICATION_CONFIRMED") !== "true"', SOURCE)
    def test_auth_and_revocation_required(self):
        self.assertIn('client.auth.getUser(auth.slice(7))', SOURCE)
        self.assertIn('client.rpc("arcade_duel_my_verified_identity")', SOURCE)
    def test_signed_token_short_lived(self):
        self.assertIn('signDuelIdentityToken(privatePem, appId, userData.user.id)', SOURCE)
        self.assertIn('new SignJWT({ identity: { external_id: "arcade-pass:" + verifiedUserId } })', SIGNER)
        self.assertIn('.setIssuer(appId)', SIGNER)
        self.assertIn('.setExpirationTime(nowSeconds + 300)', SIGNER)
        self.assertIn('importPKCS8(', SIGNER)
    def test_no_broadcast_or_provider_send(self):
        self.assertNotIn("include_subscription_ids", SOURCE)
        self.assertNotIn("included_segments", SOURCE)
        self.assertNotIn("api.onesignal.com/notifications", SOURCE)

if __name__ == "__main__":
    unittest.main()
