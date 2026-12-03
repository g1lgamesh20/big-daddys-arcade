"""Static no-send contract for the Thursday Duel issuance draft."""
from pathlib import Path
import unittest
S=(Path(__file__).resolve().parents[1]/"duel-production-issuance-review.sql").read_text()
class IssuanceTests(unittest.TestCase):
 def test_player_level_identity(self):
  self.assertIn("challenger_player_id=v_player",S)
  self.assertIn("recipient_player_id",S)
  self.assertNotIn("arcade_test_player_pass_devices",S)
  self.assertNotIn("recipient_user_id",S)
 def test_thursday_next_week_and_immediate_play(self):
  self.assertIn("if v_days=0 then v_days:=7",S)
  self.assertIn("v_thursday=v_today+v_days",S)
  self.assertIn("v_response=(v_thursday::timestamp+interval '21 hours')",S)
  self.assertIn("v_score=((v_thursday+1)::timestamp)",S)
  self.assertNotIn("minimum_notice_hours",S)
 def test_security_and_no_send(self):
  self.assertIn("enabled boolean not null default false",S)
  self.assertIn("pg_advisory_xact_lock",S)
  self.assertIn("request-key-conflict",S)
  self.assertIn("d.revoked_at is null",S)
  self.assertNotIn("net.http_post(",S)
  self.assertNotIn("OneSignal.createNotification",S)
if __name__=="__main__":unittest.main()
