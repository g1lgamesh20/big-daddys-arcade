# Birthday Spotlight (December 22, 2026)
- Existing `player-birthdays.json` is the single source of truth: 14 configured birthdays at launch, LEY intentionally omitted per DON. Adding a date later automatically includes that player; no special exclusion list.
- Home birthday-week card shows each celebrant for exactly seven Eastern calendar days: three days before, actual birthday, three days after. Phase-specific greeting and countdown/elapsed day; only actual birthday card encourages submitting today for Birthday Bonus. Multiple overlapping matches all display. Outside their week the card is hidden. The existing regular player spotlight remains intact.
- Dedicated birthday-week Attract stage reuses the same data, rotates one celebrant per slide when weeks overlap, skips when nobody is in their window, and does not start a slide across midnight. No new notifications, awards, score changes, data writes, or age/year-of-birth fields. Existing greeting/award engine unchanged, literal month/day matching; no leap-day registrant exists. A future Feb 29 policy can be decided before registering one.
- Verified DON Control Room display preview uses a labeled sample only; closing/revoking admin clears it. It cannot generate awards, send a message, or modify the roster.
- Fixed stale Attract trivia caption (25 seconds, unchanged timer).
- Node tests cover calendar, DST, multiple matches, date rollover, Attract gating, operator preview and revocation. Real-device appearance to be confirmed with the preview and next actual birthday.
- Arcade Olympics Live Manager deferred to final roadmap item per DON; existing Olympics history/achievements remain intact.

- Birthday week supports Eastern DST and cross-year windows. Birthday Bonus, milestones, streaks and 9 AM annual notifications remain actual-birthday-only, not week-long. A Thursday is always included in every seven-day display window.
