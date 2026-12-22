# Performance and stability audit — 2026-12-22

Baseline: de7f83ba70110925b9944eb1ab77e9010db1ec7e.

## Findings and fixes
- The service worker previously cached timestamped live reads indefinitely. Live-only (no-store) reads now bypass it. Cache writes cannot discard valid network responses when storage is unavailable. The next worker activation clears older Hall of Legends caches; normal shell/static offline fallback remains. OneSignal worker handling is untouched.
- Major recurring home and monthly feeds pause when the document is hidden and resume on return. Existing foreground intervals remain; simultaneous executions of one task coalesce, with one trailing explicit refresh. Identical concurrent public feed downloads share one request and independent response bodies; a stalled shared request times out after 20 seconds on supported browsers.
- Yesterday's valid Attract trivia question is now refreshed every ten minutes rather than every minute, while unsuccessful reads retry after a minute. Date/validity checks and delayed answer reveal remain.
- At baseline the verified award ledger contained 299 records and no duplicate or missing IDs. No score or award data, game eligibility, event schedules, achievements, or push routing rules changed.
- Existing Attract timer visibility handling, notification deep-link routing and watchdog status were reviewed, not rewritten.

## Regression verification
- Node performance suite: visibility, concurrent refreshes, request timeout/retry, live cache bypass, quota failure, and offline fallback.
- Existing exact-baseline tests: Attract phase 2 and visuals, marquee, operator readiness, notification warm navigation, and score rules. All pass. Changed JS and 14 inline scripts parse correctly.

## Still to verify on hardware
Actual tablet overnight run, phone resume/push behavior, and measured battery/network/cache impact are not established by these unit tests. Do not mistake a passing notification navigation test for actual Apple/Android delivery. Live-only requests cannot serve old cached results offline; the static shell still has offline fallback. No test pushes or challenge selections were triggered.
