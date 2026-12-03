# Duel popup lifecycle fixes — 2026-12-03

## Changes committed
1. `duel-inbox-controller.js`: `visibilitychange` and `pageshow` now invoke `refresh()` without `newOpening:true`. This preserves the in-memory `dismissed` set for “Remind Me Later” during tab focus and back-forward cache restore. Verified Player Pass activation still starts a new opening; an actual full reload creates a fresh controller.
2. `duel-prompt.js`: increment an epoch on prompt close and show. An asynchronous Accept/Decline response checks the epoch before feedback, sound, or button changes. This prevents a stale response from displaying feedback after a prompt was dismissed, replaced, or deactivated.

## Remaining validation
These are source-level fixes, not a real-device browser test. Run authenticated staging browser scenarios: open, Later, background/foreground, pageshow, reload, account switch, delayed response and revoked Player Pass. The backend remains authoritative for response writes, so an in-flight RPC might still complete on the server after UI deactivation; that is separate from suppressing stale presentation.

## Release status
Dev branch only. Do not merge branch `index.html` over newer production. No live integration or notifications.
