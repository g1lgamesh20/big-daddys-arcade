# Legends Hub social expansion and Epic Man Cave Moments

Agreed December 30, 2026.

## Phase 1 — Consolidated Hub

One destination with Everyone / Just Me, existing news and category filters, interactive medal posts (same score IDs and API endpoints), and community Trash Talk All. Keep existing push/deep-link routes and verified Player Pass behavior. Preserve all earned trophies and social activity.

## Phase 2 — Universal social interactions

- Rename the per-entry comment action to **Say Something** (keep the community destination **Trash Talk All**). Comments retain existing Trash Talk alerts, trophy tracking and limits.
- Comments and all eight Give Props reactions on public activity: Arcade News, achievements, duel announcements/results and community Trash Talk posts in addition to medals. Preserve historical medal comments, reactions, ownership and notifications.
- Make threads use stable, namespaced identifiers for original source objects, not synthetic score IDs. Keep private personal notifications out of shared threads; do not expose secret trophy details.
- Use server-side validation, existing verified Player Pass identity where supported, Turnstile/rate limits, ownership-based deletion and admin moderation. Validate that target posts exist; use immutable audit events and deduplicate Props by actor/target/day according to existing rules.
- Approved: new qualifying comments and all supported reactions count toward existing separate Trash Talk and Give Props achievements, with the same shared three-per-day cap for each track. Update and cross-test the scheduled trophy calculation, on-demand/edge rules, progress trackers and notifications together; preserve prior credit.
- Keep concise notifications for personal comments/Props; do not push every community message to everyone.
- Do not publish new social buttons until persistence, target authorization, trophy-counting and notification tests pass.

## Next planned feature — Epic Man Cave Moments

An enduring, searchable photo/story archive for hilarious Guy Night memories. **Verified Player Pass members only** for reading and posting, enforced server-side; images must not be publicly accessible via GitHub Pages or a public bucket.

Proposed experience:
- Under the existing 2×3 filter grid, add a divider and two equal-width destination bars: neon orange **Trash Talk All** and electric blue **Epic Man Cave Moments**. The Moments button opens its dedicated, Player Pass-gated archive/gallery page; the button itself stays compact and does not display the group photograph.
- Approved header artwork: `Epic Man Cave Moments Arcade Marquee.png` (approved 8-bit group portrait, stacked EPIC! / MAN CAVE / image / MOMENTS). Render this at the very top of the dedicated Moments page, above the photo-upload/post composer and memory archive. Preserve the approved artwork and typography; give its electric-blue exterior frame the established Intense Mode treatment with a strong layered neon halo and complementary orange accents. Keep glow outside the lettering/photo and support reduced-motion preferences. Treat this real group portrait as private member content; load it through the same authenticated private media path, not a public GitHub Pages asset.
- Optional photo(s) and text/story, event date (can be backdated), author attribution; optional title and featured moment. Display recent moments in activity while storing history independently of the rolling feed limit.
- Browse by year/date, search memorable words/players, and optionally "On This Night" anniversaries. Support full-size viewing, comments and Give Props through the shared social system. Make archive accessible years later regardless of the activity feed's retention window.
- Allow author edit/delete and operator moderation. Enforce image type/size limits, compression, remove location/EXIF metadata, and store in private Storage with strictly authorized retrieval. Do not include private photos in push notifications or public feeds.
- Use durable database records and private Storage for media, with a backup/export plan including comments and photos. No automatic purging of memories. Backdated posts retain both event date and actual creation date.
- Keep the photo/story feature separate from transient Trash Talk All so it remains a genuine scrapbook.

## Approved Moments trophy collection

Trophy credit: up to **five distinct qualifying Moment submissions per player per Eastern calendar day**, based on submission time. This is a trophy-credit limit, not a posting limit; players can share more photos and stories. Count each distinct post once, preserve existing credits, and avoid duplicate credit from edits/reposts. The displayed event date may be backdated without changing the submission-day credit.

| Trophy | Credited Moments | Rarity | Points |
| --- | ---: | --- | ---: |
| For the Record | 1 | Common | 1 |
| Remember When? | 5 | Uncommon | 2 |
| The Storyteller | 15 | Rare | 5 |
| Keeper of the Lore | 30 | Epic | 10 |
| Man Cave Historian | 60 | Legendary | 15 |

Implementation notes (December 30): the private archive, shared verified threads, five milestone trophies, personal in-app alerts and recipient-only push queue are implemented. Existing medal and community storage remains intact. Five photos maximum per individual post, with no daily posting limit. The five/day limit only affects trophy credit. Private header is seeded as a separate operator-controlled database asset, not stored in Git. Real-device photo upload and OneSignal delivery require member playtesting. Featured moments, anniversary reminders, and a dedicated archive backup/export are follow-up enhancements.

### December 30 follow-up — photo-level fun and announcements
- Each photo and its enclosing Moment have separate Props and Say Something threads with visible recent comments and reaction totals under the corresponding entry.
- The Moments palette is LOL, poop, angry, puke, sad, love, wow and thumbs-up. All have identical credit rules; the legacy arcade palette remains available on existing non-Moments activities.
- Author/admin-only post deletion and styling are checked by the database. Photos can be published with an 8-bit display choice and each individual photo can subsequently switch between a 256-color pixelated rendition and the stored original compressed JPEG. No extra upload, destructive editing or new award credit occurs on toggling.
- A new Moment queues one private generic announcement for all opted-in verified members, including its author, delivered through the existing five-minute authenticated production push worker. No attachment, title or story is sent to OneSignal. Tapping the announcement opens the specific Moment after Player Pass verification. Editing, toggling or retrying does not generate another announcement. Trash Talk All already broadcasts to the OneSignal Total Subscriptions segment, including the original poster; private comments and reactions retain their existing recipient rules.
- Dedicated archive backup/export is still a follow-up.

### Compact feed and Intense Mode refinement
- Every feed conversation uses the same two-column Props / Say Something action row. Medal cards retain their original score-specific threads and lazy fetching; empty reaction/comment sections no longer consume space, and actual comments and the expand control remain available.
- Verified Moments summaries include the same thread actions directly in the Hub. Individual photo and whole-post conversations remain separate within Moments.
- Preserve the approved marquee artwork, surrounded by a thicker multicolor neon frame, brighter blue Intense Mode outlines and inner/outer glows. Keep text sharp and readable.
- Confirmed: no separate engagement trophy tracks. All qualifying Moment and photo reactions and comments use the existing shared Give Props and Trash Talk milestones (three credited actions/day per category across the whole arcade). Distinct Moment submissions still use the existing five-per-day submission trophy cap.

### Complete Everyone / Just Me activity (December 30)
- Everyone is the default at launch for every Hub category, with no exclusion of the active player. Just Me filters medals, achievements and duels by verified identity; Social includes incoming comments/props and the player's own original community/Moment posts, not outgoing feedback given to another player.
- Social is a single chronological, verified-member timeline: current legacy score reactions, score comments, Trash Talk All messages, shared-thread reactions/comments, and Moment posts. Hidden/deleted comments/posts and removed reactions are excluded; emoji changes update the current reaction rather than double-listing it. The Edge endpoint enriches score IDs with approved iScored owners/game names, with historical feed metadata as fallback. An unresolved score stays visible in Everyone without guessing a recipient.
- Read-only (100-item) server pages and visible Show Older Activity controls prevent a silent 80-item cutoff. Posts/comments remain editable/deletable in their existing authorized surfaces. New social actions immediately trigger a refresh; transient failures retain the last verified feed and display status. Private content stays in memory only and clears on sign-out or verification failure. No trophy-scoring or notification changes.
- The Moments marquee uses the older wide-halo Intense Mode with saturated electric-blue/cyan outer rings, and the date input is constrained to the composer width.

- Hub reopen refinement: the orange Trash Talk All and blue Epic Man Cave Moments shortcut buttons have bright inner and outer halos and glowing icons. Every ordinary Hub opening starts at Everyone / All, with the community composer closed; direct notification navigation still selects its intended destination.

- Compact Moments entry: the Post a Moment form and Memory Archive search/year filters start collapsed independently. A full-width posting disclosure opens the complete form (and opens automatically for edits). The magnifying-glass Memory Archive button sits alongside a permanent View All Memories button, which clears search/year filters and focused-post navigation. Successful saves and fresh page visits collapse the posting form; drafts remain intact while toggling it.

- Reactions on a whole Moment or individual photo appear as tappable emoji/count chips. The read-only, verified-member dialog loads current player initials and their exact reactions, with All and emoji filters. No reaction is submitted by opening the list; changing/undoing a reaction continues using the existing shared trophy and notification rules. Only active, non-deleted Moment/photo targets are accessible.

- Attract Mode: a 20-second, blue-neon memory gallery displays one rotating verified-member Moment, with its event date, author, title/story excerpt and a photo respecting its saved Original/8-bit treatment. Only an active verified Player Pass can request data; the existing private list and private storage APIs are reused without writes. No private media or stories enter public assets or persistent cache. The slide is skipped if unavailable, empty or unverified; all private display and pending downloads clear on exit, backgrounding and auth invalidation. The numeric archive cursor rotates through old posts and different photo indices across idle sessions.

### January 1 — photo replies
- Whole-Moment and individual-photo Say Something conversations allow one optional compressed JPEG attachment per reply, with or without a 160-character caption. The existing private bucket and verified device access apply to a distinct immutable reply path. Text-only comments and other Hub conversations are unchanged.
- Compact archive previews indicate a photo reply; open the conversation to download and view the image. Tap to enlarge and switch between Original and 8-bit arcade artwork locally. No extra photo or URL is included in push notifications or public assets. Drafts and downloads are memory-only and clear on dialog close/sign-out. Author/admin deletion hides the reply and authorizes attachment cleanup. No new trophy track; the same shared Trash Talk credit and three-per-day cap apply.
