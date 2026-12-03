"""Ensure Duel production preflight stays read-only and avoids secret output."""
from pathlib import Path
import re
import unittest

SQL=(Path(__file__).resolve().parents[1]/"duel-production-readonly-preflight.sql").read_text()
class PreflightTests(unittest.TestCase):
 def test_no_mutation_or_notification(self):
  executable="\n".join(line for line in SQL.splitlines() if not line.lstrip().startswith("--"))
  self.assertFalse(re.search(r"\b(create|alter|drop|insert|update|delete|truncate|grant|revoke|call|perform)\b",executable,re.I))
  self.assertNotIn("http_post",executable)
 def test_no_sensitive_subscription_id_in_result(self):
  result_projection=SQL.split("select\n",1)[1].split(" from arcade_private.player_pass_devices",1)[0]
  self.assertIn("active_push_subscription_count",SQL)
  self.assertIn("player_pass_schema_matches",SQL)
  self.assertIn("verified_role_rpc_exists",SQL)
  self.assertIn("s.subscription_id",SQL)
  self.assertNotIn("array_agg(s.subscription_id)",SQL)
if __name__=="__main__":unittest.main()
