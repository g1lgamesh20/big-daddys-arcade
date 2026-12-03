# Duel Mode — read-only iScored catalog comparison (2026-12-03)

## What was added
`compare-duel-games-to-iscored.py` compares the 271 candidate game IDs in `monthly-game-catalog.json` (after the existing exclusions and test-game removal) against the existing project's public iScored `getAllScores` endpoint. It also accepts `--feed-json` for offline fixtures.

The report records only game IDs and names, whether a game was observed in the score feed, and any naming disagreements. **No player names, scores, email addresses, authentication tokens, or raw API payload are written to the report.**

## Important distinction
The project's existing `update_legends.py` confirms the read-only endpoint and its `scores` array format. But `getAllScores` is a **score feed**, not guaranteed to list every game: games without scores may be absent. A matched game ID is evidence the feed knows that game; it is not enough by itself to declare the game eligible. Missing IDs are inconclusive, not automatically deleted.

The new comparison script was committed but **has not yet been executed against the live iScored endpoint in this checkpoint**. No live catalog match counts are claimed.

## Safe next steps
1. Run comparison from a trusted read-only environment and review the resulting JSON.
2. Investigate mismatched IDs/names and games absent from the score feed with a more authoritative game inventory if available.
3. Decide whether Monthly Challenge exclusions also apply to Duels.
4. Keep `eligible=false` until reviewed; then stage import with no production writes.
5. Validate concurrent Duel issuance and private OneSignal dispatcher before release.
