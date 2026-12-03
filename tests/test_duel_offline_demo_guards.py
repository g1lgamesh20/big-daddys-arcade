"""Static guardrails for the intentionally fictional Duel demo."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
class DuelOfflineDemoGuards(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / "duel-offline-demo.html").read_text()
    def test_explicit_offline_warning(self):
        self.assertIn("OFFLINE DEMO", self.html)
        self.assertIn("FICTIONAL PLAYERS ONLY", self.html)
    def test_no_live_provider_or_auth_client(self):
        for forbidden in ("https://", "http://", "createClient(", "OneSignal.", "fetch(", "XMLHttpRequest", "serviceWorker.register", "localStorage", "sessionStorage"):
            with self.subTest(forbidden=forbidden):
                self.assertNotIn(forbidden, self.html)
    def test_neon_styles_are_isolated_and_accessible(self):
        self.assertIn('href="./duel-offline-demo.css"', self.html)
        css = (ROOT / "duel-offline-demo.css").read_text()
        self.assertIn("prefers-reduced-motion", css)
        self.assertIn("focus-visible", css)
        self.assertIn("@media(max-width:600px)", css)
    def test_uses_only_explicit_test_harness(self):
        self.assertIn('from "./duel-test-experience.js"', self.html)
        self.assertIn("const mockSupabase=", self.html)
        self.assertIn("state.invitations", self.html)
    def test_no_automatic_pass_verification(self):
        self.assertIn('$("verify").addEventListener("click"', self.html)
        self.assertNotIn("await experience.activate();\n</script>", self.html)

if __name__ == "__main__":
    unittest.main()
