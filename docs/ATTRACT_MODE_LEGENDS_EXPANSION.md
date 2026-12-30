# Attract Mode — Legends expansion (2026-12-30)

Five additional passive stages: Guy Night rankings (five per pass, workbook levels and red pending reward flags), vector warp intermission, Seasonal Trophy Hunters, verified Weekly Retro Trivia recap, and public completed Duel results. The existing trophy showcase has an original animated pixel treasure chest. The official Competitive podium is unchanged. All slides have reduced-motion support and use the existing sixty-second idle/exit control.

- Guy Night reads the already-published spreadsheet JSON, never the workbook itself. Level/color values are not recalculated. Snapshot date and reward pending are shown.
- Seasons reuse the official Trophy Hunters calculation with the same competition ties, excluding self-referential seasonal trophies. First season opens Jan 1 2027 midnight Eastern. Before then, do not fabricate rankings; after year rollover, wait for a same-year snapshot.
- Weekly uses the existing authenticated leaderboard action, displays only the latest closed week's aggregate recap, and cannot start a quiz or award anything. Verify current Player Pass before reading; discard private data and DOM on sign-out, re-verification, exit or stale responses. Streaks are as of the recap end, not today's live streak.
- Duels reuse the existing Legends Hub public completed event projection. Show official detail only, including ties/no-shows as published; never reveal live scores. Portraits use existing player PNGs, with neutral fallback when unavailable. A winner is recognized only if named by the official completed event.
- Attract data is in-memory only; idle preparation is throttled; no extra iScored traffic, additional notifications, workflows or awards. Public historical facts expanded from 12 to 27, with per-fact source URLs and active Arcade inventory filtering.

Browser regressions exercise actual screen order, multiple viewports, source-bound colors, season rollover and ties, privacy/late response, completed results, portrait fallback and reduced motion. No database schema or public permissions changed.
