# ⚔️ CHALLENGE YOUR RIVAL!!! — Hands-on offline demo

This is a **fictional-player demonstration**. It does not contact Supabase, iScored or OneSignal, does not submit scores or send notifications, and forgets everything on reload.

## Mac setup

1. Download the **duel-mode-phase1-20261201** branch ZIP from GitHub and unzip it.
2. Open Terminal in the unzipped folder (in Finder, right-click the folder and choose **New Terminal at Folder**, if available).
3. Run `python3 -m http.server 8000`.
4. Visit **http://localhost:8000/duel-offline-demo.html** in Chrome or Safari.
5. Follow the **HOW TO TEST A DUEL (30 SECONDS)** guide at the top.

**Do not double-click the HTML file** to open it as a `file://` URL: the browser module imports and secure UUID generation need localhost.

## Test flow

- Verify ACE; select BLAZE, PAC-MAN and the Arcade Honor oath; issue a challenge.
- Switch to BLAZE; verify; accept, decline, or remind later.
- Use **Inject fictional incoming challenge** to jump directly to the popup.
- Select **Unverified guest** to confirm issuing challenges remains locked.
- Reload to clear all fictional invitations.

## Important

This demo uses fake authentication and in-memory invitations **only**. Never embed the mock adapter in the live arcade or use it to authenticate real friends. The production branch's `index.html` is newer than this feature branch's copy; **do not merge this branch wholesale into production**.

Browser and offline safety tests run in GitHub Actions. No production deployments, live pushes, or database changes are required for this demonstration.
