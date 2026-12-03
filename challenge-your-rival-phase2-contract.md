# CHALLENGE YOUR RIVAL!!! — Phase 2 implementation contract (2026-12-02)

**Status:** Design decisions confirmed by arcade operator; implementation in progress on draft branch. This document is not evidence of deployed UI, notifications, database tables, or reputation awards.

## Product direction
- Official title **CHALLENGE YOUR RIVAL!!!**; replaces separate Rivalry of the Week feature and borrows its featured matchups, versus presentation and arcade bravado.
- Challenger selects a real eligible opponent and iScored game; no self-challenges. Verified Player Pass is required for private actions.
- Motto: **ONE GAME. ONE CREDIT. ONE CHANCE.** One physical attempt, no continues/restarts/retries, clear photo, all-caps iScored submission, operator approval. Remote play allowed.

## Weekly schedule — America/New_York
- Challenge created **Friday through Wednesday**: score cutoff at the **end of the upcoming Thursday**, i.e. Friday 00:00:00 Eastern exclusive.
- Challenge created **Thursday**: score cutoff at the **end of the following Thursday**; immediate same-Thursday play is allowed.
- Opponent must accept or decline **before Thursday 9:00 PM Eastern**, three hours before the score cutoff. An unanswered challenge expires then and is eligible for Chicken handling subject to the fairness/operator-override policy.
- Both players may play at any point after a valid challenge is issued and before the applicable Thursday midnight cutoff, provided the Duel's acceptance/qualification rules are satisfied.
- Scores must be **submitted before Friday 00:00:00 Eastern**. The previous Friday 9 AM submission deadline is superseded. Operator reviews and approves before Friday 9 AM; announce verified outcomes at 9 AM. Hold unresolved on-time submissions for later approval, without retroactively changing their submission eligibility.
- Use authoritative iScored submission timestamps; the actual physical play time is honor-system based and cannot be independently verified by score timestamps.

## Daily targeted reminder and in-app callout
- While **pending**, send the **challenged player** a targeted OneSignal reminder **every morning at 9 AM Eastern starting the morning after issue**, ending after accept, decline or expiry. Do not broadcast private reminders.
- Notification tap deep-links into the app and displays the pending challenge. Also display the modal on each normal app opening while the **verified challenged player** has a pending challenge. Support delayed session restoration, multiple pending challenges and expiry checks; never show someone else's private action prompt.
- Popup copy: **“[CHALLENGER] HAS CHALLENGED YOU TO A DUEL!!”**, actual game name and explicit dated response and score deadlines.
- Three actions: **⚔️ ACCEPT DUEL**, **🐔 DECLINE DUEL**, **REMIND ME LATER**. Later dismisses only the current popup view; it does not change server status, suppress the next launch popup, or stop morning reminders.
- **Accept**: verify actor server-side, atomically change pending→accepted, play metallic crossed-swords **CLANG**, announce **“GET READY!... FIGHT!!!”**, notify challenger.
- **Decline**: verify actor server-side, atomically change pending→declined, play **“BAWK! BAWK! BAWK!”** chicken SFX, roast **“YOU TALKED THE TALK… THEN BAWKED THE BAWK!”**, and apply Chicken reputation subject to fair-notice and override policy.
- Play SFX **only on a user action** and respect existing sound preferences; do not auto-play on modal open.
- Avoid double sends and double awards through idempotent event keys. Do not assume a sent push was read or delivered.

## Temporary player-card reputation (not permanent Trophy Room awards)
- **⚔️ GLADIATOR**: winner of a completed, verified Duel.
- **🛡️ VALIANT WARRIOR**: accepted, played, submitted approved qualifying score and lost honorably.
- **🐔 CHICKEN**: explicit decline or unanswered challenge at 9 PM deadline under the approved policy. Operator can reverse unfair cases; push alone is not proof of fair notice.
- **👻 GHOST**: accepted but did not submit a qualifying Duel attempt; not a mere nonresponder.
- Show on player cards, with tappable Duel history and expiration. Expire after **three calendar months** or clear upon later completed Duel; preserve permanent Duel achievements and historical events.

## Open rules requiring separate decision before production
- Fair-notice proof for automatic Chicken, particularly late Wednesday challenges.
- Ties, game-specific score direction, designated Duel score selection, late approvals, contested results, spam/rate limits and operator overrides.
- Production database/RLS/Edge Function, OneSignal targeting and verified identity implementation. Never trust a browser-supplied player ID as authorization.

## Safety
This draft is **review only**. No production Supabase migration, real push, or merge/deployment without explicit operator approval. Keep personal-push PR #107 separate.
