# Duel Mode — Roast Roulette (draft, offline only)

`tools/duel_announcement_copy.py` supplies reusable push-copy candidates. It **does not** send pushes, issue awards, decide eligibility, or finalize Duels.

## Classic lines preserved

- Chicken signature: **YOU TALKED THE TALK… THEN BAWKED THE BAWK!**
- Decline sound concept: **BAWK! BAWK! BAWK!**
- Both disappear: **DOUBLE K.O.! BUK BUK BUK! BOTH FIGHTERS FLEW THE COOP!**
- Ghost flavor: **THE GHOST OF GAME NIGHT**, **LAST SEEN TALKING TRASH.**
- Challenger loses: **YOU PICKED THE WRONG GUY!** (reserved as future header)

The phrases **CHICKEN NO MORE!** and **HONORLESS DOG!** belong to separate reputation/rules contexts. Do not assign a permanent shame badge automatically; honor violations require operator confirmation.

## Outcome policy gates

| Copy category | Evidence required |
| --- | --- |
| challenger_win | Both verified; challenger score greater |
| opponent_win / backfire | Both verified; challenged player score greater |
| tie | Both verified; equal scores |
| declined | Explicit decline, with applicable eligibility and fair-notice rules |
| no_response | Acceptance deadline passed and fair notice confirmed; Thursday-issued leniency respected |
| challenger_ghost | Accepted but challenger submitted no qualifying verified attempt by cutoff |
| opponent_ghost | Accepted but opponent submitted no qualifying verified attempt by cutoff |
| both_no_show | Accepted, neither submitted a qualifying verified attempt |

**Important:** A Ghost or no-show announcement is not itself authorization to declare the other player the winner. An uncontested victory policy requires separate approval. Never infer decline or cowardice merely from lack of push delivery or delayed admin approval.

## Delivery behavior

Use immutable `event_key` and category to select a repeatable variant; persist the chosen copy in the outbox before sending if template revisions could otherwise change it. Publish only after final verified outcome, respecting Eastern-time cutoffs and the approval grace policy. Avoid duplicate announcements with service-only outbox claiming and provider-aware retries.

The offline test suite checks replay stability, score/outcome consistency, and category separation. **Not wired to live OneSignal.**
