# December 22 reliability audit

- At audit time the published scores refreshed at 11:46 AM Eastern. Among the last 22 recorded successful refresh gaps, 20 exceeded 35 minutes; 14 exceeded 65 minutes; maximum 90.1 minutes. The target is 30 minutes. This measures successful publications, not proof of individual missing scheduler events.
- GitHub scheduled and recovery workflows share the GitHub scheduler, so recovery is useful but not independent. No additional scheduler or credentials were configured.
- Two early-morning candidate/award runs encountered iScored HTTP 403. The affected Thursday/shared legacy fetch and candidate fetch now use the existing bounded, validated iScored read retry wrapper, with no change to endpoint or headers. Persistent errors still fail closed.
- The operator readiness check now flags stale refreshes after 35 minutes, shows automatic recovery, recognizes a paused Monthly Challenge, and reports Thursday/Friday announcement records.
- Holiday and birthday pushes use a persistent per-event acceptance ledger in addition to the existing stable provider idempotency key. A successful event is skipped on subsequent attempts; other overlapping events may retry. The provider acceptance ID must be nonempty. The ledger records acceptance, not individual device delivery.
- Christmas Eve (December 24) and New Year's Eve (December 31) retain their 9 AM Eastern target and same-day retry window. Existing two-day achievement windows are unchanged. No live pushes were sent for testing.
- Offline tests: calendar and window regression, simulated partial provider failure and replay, bounded iScored retries, and operator readiness status logic.
- Follow-up: observe actual holiday provider acceptance and device delivery; consider an independent scheduler if cadence remains unreliable. No changes to score rules, trophy eligibility, or event selections.
