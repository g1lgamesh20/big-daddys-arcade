# Duel Mode — candidate game catalog discovery (2026-12-02)

The Duel branch contains `monthly-game-catalog.json` with 320 ID/name entries and `monthly-game-pool.json` with an existing excluded-ID list.

Read-only inspection found:
- 320 catalog entries
- 48 catalog entries matched the existing excluded-ID list
- 1 known `"1": "Test Game"` entry excluded explicitly
- **271** candidate games left for operator review

The new `build-duel-game-catalog-review.py` reads those existing files and emits SQL with **eligible=false** for every candidate. The generated SQL ends in `ROLLBACK` deliberately. It does not access the network, write to Supabase, or automatically approve any game.

**Important:** The existing monthly catalog is a historical repository snapshot, not independently verified current iScored API inventory. The monthly exclusion policy might not exactly match Duel eligibility. The operator must decide whether to reuse those exclusions; a current authoritative API comparison must precede eligibility activation. Game names and numeric IDs must remain matched; never infer IDs from labels.

Next steps: inspect the current iScored API feed using existing read-only code, determine any unavailable/renamed games, approve eligibility policy, then stage the verified catalog. Do not connect live players to the Duel composer until real Player Pass and targeted notification workflows are validated.
