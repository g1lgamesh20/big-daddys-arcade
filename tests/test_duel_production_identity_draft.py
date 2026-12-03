"""Offline guardrails for production Duel player-level identity drafts."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]

class PlayerIdentityDraftTests(unittest.TestCase):
    def test_roster_returns_player_id_not_device_id(self):
        s=(ROOT/"duel-production-player-pass-roster-review.sql").read_text()
        self.assertIn("p.id,",s)
        self.assertNotIn("else active_device.auth_user_id",s)
        self.assertIn("p.id=v_player",s)
        self.assertIn("roster.iscored_handle",s)
    def test_inbox_and_response_key_on_player(self):
        s=(ROOT/"duel-production-player-identity-review.sql").read_text()
        self.assertIn("opponent_player_id=v_player",s)
        self.assertIn("d.auth_user_id=(select auth.uid())",s)
        self.assertIn("d.revoked_at is null",s)
        self.assertNotIn("arcade_test_player_pass_devices d\n",s)
        self.assertIn("revoke all on public.arcade_duels",s)
    def test_no_push_or_deploy_in_draft(self):
        for p in ("duel-production-player-pass-roster-review.sql","duel-production-player-identity-review.sql"):
            s=(ROOT/p).read_text()
            self.assertIn("REVIEW ONLY",s)
            self.assertNotIn("http_post(",s)
            self.assertNotIn("net.http_post(",s)

if __name__=="__main__":
    unittest.main()
