# Duel Mode — connect to existing Player Pass (development checkpoint)

**Status:** Opt-in client bridge implemented; not installed on production, no database writes or pushes made.

## What is reusable now
- `duel-player-pass-bridge.js` exports `mountVerifiedPlayerPassDuels({mount,supabase})`.
- Pass the **same Supabase client** created in `player-pass-startup.js`; do not create a second session or request another code.
- The bridge uses the existing Player Pass verification lifecycle and server role RPC. Browser handles/events are not trusted as authorization.
- The approved Duel UI remains isolated in `duel-test-experience.js` and its component modules.

## Integration blockers to check before enabling for friends
1. Current production `player-pass-startup.js` comments say the production Edge Function restricts the pilot to DON. Verify server-side enrollment rules and explicitly expand to personally issued friend codes when ready.
2. Duel RPCs (`arcade_duel_my_pending`, `arcade_duel_respond`, `arcade_duel_create`, `arcade_duel_eligible_opponents`, `arcade_duel_eligible_games`) must exist in the **same** database as Player Pass. SQL drafts currently reference the **staging-only** table `arcade_test_player_pass_devices`; adapt to actual production identity schema and test before deploying.
3. Populate the game catalog from iScored and verify the player list matches active passes. Never substitute a browser-supplied handle.
4. Production `index.html` has advanced beyond the feature branch. Integrate into a **fresh production revision** using a small opt-in mount; do not merge stale index wholesale.
5. No live Duel invitation pushes or score settlement yet. Keep both disabled until a two-friend pilot confirms private targeting and verified iScored timestamps.

## Simplified pilot
Operator personally issues Player Pass codes to a few friends. Once the production identity and RPC compatibility are verified, enable invitation create/inbox/accept/decline for those friends. Test with two opted-in accounts. Add score settlement and push in later, separately reviewed steps.

## Safe call pattern (only after backend readiness)
```js
import {mountVerifiedPlayerPassDuels} from "./duel-player-pass-bridge.js";
const duel = mountVerifiedPlayerPassDuels({
  mount: document.getElementById("duel-mount"),
  supabase, // existing Player Pass client, not a new createClient()
  soundEnabled: () => true
});
// duel.destroy() on teardown
```
