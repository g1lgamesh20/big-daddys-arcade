# Guy Night reputation badges

- 🗑️ Scumbag of the Week and 🦸 Hero of the Week are operator-issued, non-trophy reputation badges.
- 🐌 Unfashionably Late is an independent, operator-issued badge for consistently late arrivals; multiple players may hold it. The display name changed from Fashionably Late, but the existing `late` identifier, assignments, and removal rules are unchanged.
- One active holder per weekly title. Reassignment atomically clears the prior holder. No automatic expiration: each remains until DON removes or reassigns it. Independent of Honorless Dog and Duel results.
- DON: Developer Control Room → GUY NIGHT BADGES → LOAD PLAYERS → select the title and player → ASSIGN/REASSIGN or REMOVE. A private audit reason and confirmation are required. No notifications are sent.
- Active icons appear in Overall Leaders and the Player Card. Public lookup returns only player, badge, active state and date. Reasons and actor identity remain private. The backend verifies live DON admin access and serializes assignments; public wrappers use invoker security, and restricted definer helpers reside in a dedicated non-exposed schema.
- Migration 20261223182907 was applied and tested using a rolled-back transaction; no actual player was assigned a badge by development tests. Anonymous read and denial of anonymous write/audit access confirmed. Frontend source syntax and mocked operator and leaderboard checks passed. Device UI confirmation remains pending.
