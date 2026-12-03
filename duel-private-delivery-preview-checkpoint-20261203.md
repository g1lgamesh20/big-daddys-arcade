# Duel private delivery preview checkpoint — 2026-12-03

Added a no-network, no-send Python decision preview `tools/duel_private_delivery_preview.py` and ten offline tests `tests/test_duel_private_delivery_preview.py`. The decision fails closed for expired/declined Duels, wrong opponent, invalid lease, missing verified identity, missing provider ownership verification, missing consent, empty/revoked/shared-tablet targets. Preview output redacts device IDs and exposes only a count and event fingerprint.

All ten tests passed locally in the isolated Python environment. GitHub Actions workflow updated to run these ten alongside the six existing payload tests automatically. GitHub CI result for this latest change is pending verification.

**This is not an operational service.** All verification flags are caller-supplied, not validated here; a trusted backend must establish each independently and recheck current state immediately before sending. No Supabase service-role key, OneSignal REST key, provider calls, push sends, or production changes. No actual ownership verification has been implemented.
