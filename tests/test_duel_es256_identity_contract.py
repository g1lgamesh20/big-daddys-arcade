"""Offline ES256 JWT cryptography contract tests. Uses ephemeral keys; no OneSignal API."""
import base64
import json
import time
import unittest
import uuid
from cryptography.hazmat.primitives.asymmetric import ec, utils
from cryptography.hazmat.primitives import hashes
from cryptography.exceptions import InvalidSignature

APP_ID = "00000000-0000-4000-8000-000000000001"
EXTERNAL_ID = "arcade-pass:" + str(uuid.UUID("11111111-1111-4111-8111-111111111111"))

def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

def decode(segment):
    return base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4))

def sign(key, claims):
    header = {"alg": "ES256", "typ": "JWT"}
    signing_input = ".".join((b64(json.dumps(header, separators=(",", ":")).encode()),
                              b64(json.dumps(claims, separators=(",", ":")).encode())))
    der = key.sign(signing_input.encode("ascii"), ec.ECDSA(hashes.SHA256()))
    r, s = utils.decode_dss_signature(der)
    return signing_input + "." + b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))

def verify(public_key, token, *, now, expected_app, expected_external):
    segments = token.split(".")
    if len(segments) != 3:
        return False
    try:
        header = json.loads(decode(segments[0]))
        claims = json.loads(decode(segments[1]))
        if header.get("alg") != "ES256" or header.get("typ") != "JWT":
            return False
        if claims.get("iss") != expected_app:
            return False
        if claims.get("identity") != {"external_id": expected_external}:
            return False
        if type(claims.get("exp")) is not int or claims["exp"] <= now:
            return False
        signature = decode(segments[2])
        if len(signature) != 64:
            return False
        r = int.from_bytes(signature[:32], "big")
        s = int.from_bytes(signature[32:], "big")
        der = utils.encode_dss_signature(r, s)
        public_key.verify(der, ".".join(segments[:2]).encode("ascii"),
                          ec.ECDSA(hashes.SHA256()))
        return True
    except (ValueError, TypeError, KeyError, InvalidSignature, UnicodeError):
        return False

class ES256IdentityContractTests(unittest.TestCase):
    def setUp(self):
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.now = int(time.time())
        self.claims = {"iss": APP_ID, "exp": self.now + 300,
                       "identity": {"external_id": EXTERNAL_ID}}
        self.token = sign(self.key, self.claims)

    def check(self, token=None, *, app=APP_ID, external=EXTERNAL_ID, now=None, key=None):
        return verify(key or self.key.public_key(), token or self.token,
                      now=self.now if now is None else now,
                      expected_app=app, expected_external=external)

    def test_valid_signature(self):
        self.assertTrue(self.check())

    def test_wrong_app(self):
        self.assertFalse(self.check(app=str(uuid.uuid4())))

    def test_wrong_player(self):
        self.assertFalse(self.check(external="arcade-pass:" + str(uuid.uuid4())))

    def test_expired_token(self):
        self.assertFalse(self.check(now=self.now + 300))

    def test_tampered_claims(self):
        segments = self.token.split(".")
        segments[1] = b64(json.dumps({**self.claims, "identity":
            {"external_id": "arcade-pass:attacker"}}).encode())
        self.assertFalse(self.check(".".join(segments)))

    def test_wrong_signing_key(self):
        other = ec.generate_private_key(ec.SECP256R1())
        self.assertFalse(self.check(key=other.public_key()))

    def test_bad_signature(self):
        segments = self.token.split(".")
        signature = bytearray(decode(segments[2]))
        signature[0] ^= 1
        segments[2] = b64(signature)
        self.assertFalse(self.check(".".join(segments)))

    def test_exp_claim_must_be_integer(self):
        self.assertFalse(self.check(sign(self.key, {**self.claims, "exp": str(self.now + 300)})))

if __name__ == "__main__":
    unittest.main()
