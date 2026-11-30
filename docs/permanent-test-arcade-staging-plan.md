# Big Daddy's Test Arcade — permanent staging environment

Status: **design/staging only**. No test site has been published. No production settings or services have been modified.

## Goal
Replace local `python3 -m http.server` tests with a stable HTTPS URL that opens on desktop, iPhone, and Android. Keep `main` and the existing GitHub Pages production arcade unchanged until the operator approves a release.

## Architecture decision
Use a **separate staging hosting target** (prefer a separate GitHub repository + Pages deployment, or a dedicated static host), NOT the production repository's existing GitHub Pages deployment. Publishing from a different branch of the existing repo can replace the production Pages site depending on Pages configuration. Do not enable that.

A public GitHub Pages URL is not actually private. The test site must display a STAGING banner and use authentication/access protection where needed; never embed private activation codes or production secrets in static files.

## Hard safety gates before enabling a staging URL
1. Confirm independent staging URL, HTTPS, access rules, and GitHub Pages publishing target.
2. Disable OneSignal sends, operator bulletins, medal pushes, scheduled award announcements, GitHub write dispatches, and any workflow or Edge Function capable of changing live records.
3. Disable all production writes to Supabase, iScored, and production GitHub data; make production feeds read-only for display. Use dedicated staging Supabase project/tables and test identities for Player Pass, Trash Talk, comments, and Rivalry Arena.
4. Configure Cloudflare Turnstile hostname and Supabase OAuth redirect allowlist for the **staging hostname only**, with separate test credentials as needed; preserve production security.
5. Make generated data available in staging (`daily-champion.json`, `monthly-challenge-live.json`, `legends.json`, etc.) or provide clearly labeled read-only mirrors; validate missing-file behavior.
6. Run automated checks for Player Pass popup, DON-only robot authorization, unauthenticated browsing, and non-admin denial. Ensure the preview query flag works on staging.
7. Verify that staging service workers, manifests, caches, and OneSignal scopes cannot affect the production origin.
8. Only after verification, provide operator a URL for browser-based acceptance tests. Never merge staging infrastructure into production without explicit approval.

## Release process
Development branch → automated tests → staging deployment → operator acceptance → separately approved production merge/deploy.

## Current checkpoint
Player Pass focused branch `feature/player-pass-focused-release-20261129` and unmerged PR #99; welcome invitation commit `da14e57`. Local preview repeatedly failed due to folder/cache/origin differences; game-of-the-day later displayed, while Trash Talk/comments and Cloudflare Turnstile were not available. These observations do not prove a production regression.

## Next infrastructure action
Provision an independent staging hosting target and isolated backend, then add deployment automation. Do not activate a staging workflow that writes to production Pages.
