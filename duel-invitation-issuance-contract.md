# Duel invitation issuance — server contract (draft)

**Status:** Design and UI only; not deployed. `duel-invitation-composer.js` must remain dormant until this contract is implemented and tested.

## Backend interface

- `isVerified()` — local display guard only, **never authorization**.
- `listEligibleOpponents()` — server-derived verified Player Pass opponents: `[{id: uuid, name: string, eligible: true}]`. Exclude current player and inactive/revoked accounts.
- `listEligibleGames()` — server-derived real iScored catalog: `[{id: positive integer, name: string, eligible: true}]`.
- `createInvitation({opponentId, gameId, oathAccepted})` — returns `{ok:true, id}` only after committed server-side issuance. No challenger identity or deadlines supplied by browser.

## Server issuance requirements

1. Resolve the actor from authenticated `auth.uid()` and an active verified Player Pass, never from user-entered initials or the submitted request.
2. Recheck opponent is an active verified distinct player; recheck game against authoritative iScored catalog; require `oathAccepted === true`.
3. Compute target Thursday and the **Thursday 9 PM Eastern** response cutoff plus **Friday 00:00 Eastern** score cutoff from trusted server time, with DST correctness. Thursday-created invitations target the following Thursday.
4. Persist immutable actor, opponent, game and schedule in a single atomic transaction. Do not accept caller-provided dates.
5. Apply operator-approved rate limits, duplicates policy, and minimum fair-notice window **before** allowing real issuance. These decisions remain open; no arbitrary defaults.
6. Produce an idempotent event/outbox entry for a **targeted** invitation notification; never send to all subscribers or leak opponent identity to other Player Pass users.
7. Enforce direct-table deny/RLS and narrowly scoped RPC grants. Use a non-exposed schema for privileged internals when practical.
8. Never automatically award Chicken solely because a push was sent. Fair-notice policy and operator reversal remain necessary.
9. Add concurrent creation tests, revoked/unauthenticated tests, cross-user isolation, invalid game, self-challenge, DST, and repeated-request tests.
10. Keep all existing live Inbox achievements and push flows intact.

## Integration prerequisites

- Implement secure issuance and catalog RPCs on **staging**, test with real authenticated browser sessions.
- Align staging test Player Pass tables with the actual production identity model before planning migration.
- Synchronize the Duel branch with current production `index.html` before any merge; the Duel branch contains an older page.
- Operator review and explicit approval before production database changes, push sending, or release.
