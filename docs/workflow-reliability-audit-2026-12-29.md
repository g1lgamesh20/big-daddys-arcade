# Workflow reliability audit — 2026-12-29

Audit range: GitHub Actions failed runs from 2026-12-25 UTC through the read of the live run list on Dec 29. All 202 failed runs were grouped by failed step. Representative repeated failures and every other distinct recent failure were checked against job logs.

| Cause | Runs | Evidence |
|---|---:|---|
| Offline temporary reputation badge regression | 161 | `guyNightBadgeMeta is not defined`; corrected on main Dec 25. Repeated attempts amplified one defect. |
| iScored upstream HTTP 403 | 35 | Approved-score, provisional evidence, Thursday refresh and inventory reads. |
| OneDrive guest Excel viewer | 2 | Browser Error during viewer initialization; no source-validation/publishing success. |
| Give Props digest | 1 | HTTP 403; exact read/provider endpoint not identified in the existing log. No automatic send retry. |
| Divine completion trivia-evidence validation | 1 | Invalid Trivia award row during catalog rollout; subsequent main refreshes pass. |
| PR-only tests | 2 | Earlier Playwright runner compatibility and a test-fixture script syntax error; fixed on their PRs. |

Recent current-main score refresh 52473026206 successfully completed score download, Divine completion, Trophy Hunters ranks and commit. The latest 100 runs at the time of initial audit included 11 successful score refreshes and 5 successful automatic award jobs. This is intermittent upstream denial, not evidence that all iScored access is permanently unavailable.

## Reliability changes

- Keep scheduled score sync (:13/:43), automatic awards (:52 every two hours), Thursday announcements/results, and daily 5 AM Eastern workbook refresh. Do not change any scoring, qualification, approval, push recipients, or notification deduplication rules.
- One fresh approved iScored score snapshot per automatic-awards job, used by provisional candidates, legacy diagnostics, baselines, participation and champion evaluators. Raw feed remains in an atomic mode-0600 runner-only file; nothing raw is published. No fallback to stale or missing snapshots. A 401/403 is not immediately retried.
- Relocate periodic diagnostic candidate capture into the automatic-awards job. Standalone capture remains available manually under the same issuance concurrency lock. Candidate evidence remains provisional-only.
- Backstops recover genuinely missed schedules, not repeated recent failures. Score recovery cooldown 90 minutes after one failure, 180 after consecutive failures; award recovery allows the normal two-hour cadence plus 30 minutes and cools down 150/300 minutes after failures. Primary schedules remain active; manual operator workflows remain available. Genuine run failures stay visible.
- All existing refresh prerequisite checks now execute on code PRs. Production still checks data and evidence safeguards; UI-only tests no longer prevent score download. PR validation does not write score data or send pushes.
- Isolate Thursday milestone test fixtures from the real Fight Club calendar; explicitly test that a frozen week neither counts toward nor breaks a verified streak. The pre-release check exposed this previously latent test defect; the production milestone evaluator is unchanged.
- Workbook sync retains last validated snapshot on failure. Specific transient browser frame/connection interruption can retry the same authorized read once. Explicit denials, missing viewing authorization, editing mode, or invalid workbook data never trigger retry or publication. PR workbook tests run offline; the actual daily import checks live availability.

## Remaining provider dependence

The project cannot guarantee that GitHub schedules are delivered precisely, nor can it resolve permission/availability errors at iScored or OneDrive. The authorized public iScored endpoints, identity and access controls are unchanged. No IP rotation, permission workaround, hidden API, or repeated denied-request probing is introduced. If HTTP 403 continues, contact iScored support with the time and endpoint, and ask whether an officially supported integration or request budget is available. Check system health/last successful refresh and actual next scheduled runs rather than treating old failed runs as current outages.
