#!/usr/bin/env python3
"""Offline tests; no Supabase or OneSignal network requests."""
import importlib.util
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / "tools" / "duel_private_push_payload_review.py"
spec = importlib.util.spec_from_file_location("duel_payload", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PrivatePushPayloadTests(unittest.TestCase):
    def test_private_recipient_only(self):
        p = module.private_duel_payload(
            event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
            subscription_ids=["private-device-1234"],
            verified_private_ids=["private-device-1234"],
        )
        self.assertEqual(p["include_subscription_ids"], ["private-device-1234"])
        self.assertNotIn("included_segments", p)
        self.assertNotIn("include_aliases", p)
        self.assertNotIn("player", str(p).lower())
        self.assertEqual(p["idempotency_key"], module.private_duel_payload(
            event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
            subscription_ids=["private-device-1234"],
            verified_private_ids=["private-device-1234"],
        )["idempotency_key"])

    def test_no_custom_player_details_in_lock_screen(self):
        with self.assertRaises(TypeError):
            module.private_duel_payload(
                event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
                subscription_ids=["private-device-1234"],
                verified_private_ids=["private-device-1234"],
                notification_body="DON challenged PLAYER TWO on PAC-MAN",
            )
        p = module.private_duel_payload(
            event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
            subscription_ids=["private-device-1234"],
            verified_private_ids=["private-device-1234"],
        )
        self.assertNotIn("DON", str(p))
        self.assertNotIn("PAC-MAN", str(p))

    def test_zero_targets_never_broadcast(self):
        with self.assertRaises(ValueError):
            module.private_duel_payload(event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
                subscription_ids=[], verified_private_ids=[])

    def test_shared_tablet_rejected(self):
        with self.assertRaises(ValueError):
            module.private_duel_payload(event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
                subscription_ids=["shared-tablet-1234"],
                verified_private_ids=["private-device-1234"])

    def test_duplicates_rejected(self):
        with self.assertRaises(ValueError):
            module.private_duel_payload(event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
                subscription_ids=["private-device-1234"] * 2,
                verified_private_ids=["private-device-1234"])

    def test_malformed_event_rejected(self):
        with self.assertRaises(ValueError):
            module.private_duel_payload(
                event_key="duel-invitation:" + "-" * 36,
                subscription_ids=["private-device-1234"],
                verified_private_ids=["private-device-1234"])

    def test_wrong_event_type_rejected(self):
        with self.assertRaises(ValueError):
            module.private_duel_payload(
                event_key="duel-reminder:123e4567-e89b-12d3-a456-426614174000",
                subscription_ids=["private-device-1234"],
                verified_private_ids=["private-device-1234"])

    def test_bad_id_rejected(self):
        with self.assertRaises(ValueError):
            module.private_duel_payload(event_key="duel-invitation:123e4567-e89b-12d3-a456-426614174000",
                subscription_ids=["*"], verified_private_ids=["*"])


if __name__ == "__main__":
    unittest.main()
