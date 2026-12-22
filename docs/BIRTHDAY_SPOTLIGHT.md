# Birthday Spotlight (December 22, 2026)
- Existing `player-birthdays.json` is the single source of truth: 14 configured birthdays at launch, LEY intentionally omitted per DON. Adding a date later automatically includes that player; no special exclusion list.
- Home birthday card shows only today's celebrants (Eastern midnight to midnight), existing portrait, greeting and Birthday Bonus reminder. Multiple matches all display. On other days the section is hidden. The existing regular player spotlight remains intact.
- Dedicated birthday-only Attract stage reuses the same data, skips when there is no birthday, and does not start a slide across midnight. No new notifications, awards, score changes, data writes, or age/year-of-birth fields. Existing greeting/award engine unchanged, literal month/day matching; no leap-day registrant exists. A future Feb 29 policy can be decided before registering one.
- Verified DON Control Room display preview uses a labeled sample only; closing/revoking admin clears it. It cannot generate awards, send a message, or modify the roster.
- Fixed stale Attract trivia caption (25 seconds, unchanged timer).
- Node tests cover calendar, DST, multiple matches, date rollover, Attract gating, operator preview and revocation. Real-device appearance to be confirmed with the preview and next actual birthday.
- Arcade Olympics Live Manager deferred to final roadmap item per DON; existing Olympics history/achievements remain intact.
