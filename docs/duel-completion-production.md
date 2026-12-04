# Verified Duel completion — production release, 2026-12-04
- Thursday midnight Eastern stays the exclusive submission cutoff, not a notification-release gate.
- First qualifying approved iScored score for each player and the selected game resolves an accepted Duel as soon as both are found. A tie is recorded as a completed event with no winner.
- The private every-minute Supabase schedule invokes a signed worker. A short-lived, mode-bound HMAC is generated in the database using a Vault key; the key never enters the HTTP request.
- The worker runs with the existing configured operator authority (active admin check) and service-role-only RPCs. The finalization RPC locks the Duel and writes its unique completed public event atomically, then changes the Duel to the existing resolved status.
- OneSignal broadcast uses the established All audience. Each completed event is claimed atomically, persists provider acceptance, and retains a stable idempotency key. Uncertain claims can be retried after 5 minutes for at most 24 hours; old uncertain deliveries require operator review.
- No-show behavior is unchanged. Neither an unfinished Duel nor its deadline is modified by this worker.
- Production dry run verified approved score IDs 393098/393097; FO 11,400 vs RDG 200 on Angler Dangler. Live result recorded and OneSignal acceptance recorded. Repeated invocation and scheduled run did not resend the completed result.
- To disable automatic polling, unschedule `arcade-duel-completion-every-minute`. To dry-run privately, invoke `arcade_private.invoke_duel_completion(true)` as the database administrator. Do not print Vault secrets or HTTP request headers.
- The older draft release review is superseded by this deployed implementation; the existing operator endpoint remains active.
