import unittest
from duel_staging_rpc_adapter import StagingDuelRpcAdapter


class RpcAdapterTests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.responses = {}
        def rpc(name, params):
            self.calls.append((name, params))
            return self.responses.get(name)
        self.adapter = StagingDuelRpcAdapter(rpc)

    def test_fetch_empty(self):
        self.assertIsNone(self.adapter.fetch_unfrozen_result())

    def test_fetch_row(self):
        self.responses["peek_unfrozen_verified_duel_result"] = [{"event_key": "x"}]
        self.assertEqual(self.adapter.fetch_unfrozen_result()["event_key"], "x")

    def test_reject_multiple_rows(self):
        self.responses["peek_unfrozen_verified_duel_result"] = [{}, {}]
        with self.assertRaises(ValueError):
            self.adapter.fetch_unfrozen_result()

    def test_freeze_rpc_arguments(self):
        self.responses["freeze_result_outbox"] = True
        self.assertTrue(self.adapter.freeze("k", "title", "body"))
        self.assertEqual(self.calls[-1], ("freeze_result_outbox",
                         {"p_event_key": "k", "p_title": "title", "p_body": "body"}))

    def test_targeted_claim(self):
        self.responses["claim_result_outbox_for_event"] = [{"event_key": "k", "attempt_count": 1}]
        self.assertEqual(self.adapter.claim("k", "token")["event_key"], "k")
        self.assertEqual(self.calls[-1][1]["p_event_key"], "k")

    def test_claimed_read_is_token_fenced(self):
        self.responses["read_claimed_result_outbox"] = [{"frozen_title": "x"}]
        self.adapter.read_claimed("k", "token")
        self.assertEqual(self.calls[-1][1]["p_worker_token"], "token")

    def test_ack(self):
        self.responses["ack_result_outbox"] = True
        self.assertTrue(self.adapter.ack("k", "token", "NO-SEND:k"))

    def test_fail(self):
        self.responses["fail_result_outbox"] = True
        self.assertTrue(self.adapter.fail("k", "token", "rejected"))

    def test_hold(self):
        self.responses["hold_result_outbox"] = True
        self.assertTrue(self.adapter.hold("k", "token", "ambiguous"))

    def test_bool_contract_rejects_null(self):
        with self.assertRaises(ValueError):
            self.adapter.freeze("k", "title", "body")

    def test_invalid_transport(self):
        with self.assertRaises(TypeError):
            StagingDuelRpcAdapter(None)


if __name__ == "__main__":
    unittest.main()
