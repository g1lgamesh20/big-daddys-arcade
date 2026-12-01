/* PRODUCTION PREPARATION BRANCH ONLY. Not loaded by live index.html. Backend compatibility and security review required before activation. */
/* Stage 12 isolated Test Arcade Player Pass integration. DORMANT — not loaded by index.html.
 * Caller supplies the existing configured Supabase client, approved handles,
 * deployed Edge Function base URL and a real Turnstile token callback.
 * Do not enable until migrations, endpoints, operator bootstrap and tests pass.
 */
import { mountPlayerPass } from "./player-pass-ui.js";
import { createPlayerPassTurnstile } from "./player-pass-turnstile.js";
import { mountOperatorGitHubLogin } from "./player-pass-github-operator.js";
import { installAdminControlRoomShortcut } from "./player-pass-admin-shortcut.js";

export async function mountArcadePlayerPass({
  supabase, handles, endpoint, getTurnstileToken, turnstileSiteKey,
  redirectTo = "https://g1lgamesh20.github.io/big-daddys-arcade/",
}) {
  if (!supabase?.auth || !Array.isArray(handles) || !endpoint ||
      (typeof getTurnstileToken !== "function" && !turnstileSiteKey)) {
    throw new Error("Player Pass integration prerequisites missing");
  }
  const panel = document.querySelector("#arcade-settings-panel > .arcade-settings-body");
  if (!panel) throw new Error("Arcade Control Panel missing");
  if (document.getElementById("arcade-player-pass-host")) {
    throw new Error("Player Pass already mounted");
  }

  const host = document.createElement("div");
  host.id = "arcade-player-pass-host";
  panel.append(host);
  // The public panel order is: existing controls, Player Pass,
  // Cloudflare verification, operator GitHub login, DON-only robot.
  // Operator tools are mounted in the guarded Developer Control Room only.
  const loginHost = document.createElement("div");
  loginHost.id = "arcade-operator-login-host";
  const operatorHost = document.createElement("div");

  // Roll back partial UI mounts if the operator shortcut cannot initialize.
  let login, pass, shortcut, authSubscription, turnstileWidget;
  let tokenProvider = getTurnstileToken;
  let operatorGeneration = 0;
  // UI-only administrator hint for the achievement viewer; never used to authorize server actions.
  function notifyAchievementAdmin(verified) {
    document.dispatchEvent(new CustomEvent("arcade-achievement-admin-status", { detail: { verified } }));
  }
  function notifyAchievementOwner(player) {
    document.dispatchEvent(new CustomEvent("arcade-achievement-owner-status", {
      detail: { verified: Boolean(player), player: player || "" }
    }));
  }
  async function refreshOwner() {
    try {
      const { data, error } = await supabase.rpc("arcade_my_player_pass_role");
      const role = Array.isArray(data) ? data[0] : data;
      notifyAchievementOwner(!error && role?.iscored_handle ? role.iscored_handle : "");
    } catch (_) { notifyAchievementOwner(""); }
  }
  async function refreshOperator() {
    const current = ++operatorGeneration;
    operatorHost.replaceChildren();
    notifyAchievementAdmin(false);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user || userData.user.is_anonymous ||
          !userData.user.app_metadata?.providers?.includes("github")) return;
      const { data, error } = await supabase.rpc("arcade_my_player_pass_role");
      if (current !== operatorGeneration || error) return;
      const role = Array.isArray(data) ? data[0] : data;
      if (role?.iscored_handle !== "DON" || role?.is_admin !== true) return;
      if (current !== operatorGeneration || !host.isConnected) return;
      notifyAchievementAdmin(true);
      // Keep code issuance inside the DON-only Developer Control Room, never in the public panel.
      const developerRoom = document.getElementById("arcade-developer-control");
      if (!developerRoom) return;
      // The operator tools must live INSIDE the existing Developer Control Room
      // details, not beside it where they would appear when the room is opened.
      let inner = developerRoom.querySelector("#arcade-developer-control-inner");
      if (!inner) {
        const template = document.getElementById("arcade-developer-template");
        if (!template) return;
        developerRoom.append(template.content.cloneNode(true));
        inner = developerRoom.querySelector("#arcade-developer-control-inner");
      }
      if (!inner) return;
      inner.append(operatorHost);
      mountPlayerPass({
        host: operatorHost, supabase, handles, endpoint, getTurnstileToken: tokenProvider,
        operatorHost, operatorEnabled: true, operatorSupabase: supabase,
      }).remove(); // Operator controls remain inside the guarded room.
    } catch (_) {
      if (current === operatorGeneration) operatorHost.replaceChildren();
    }
  }
  try {
    if (!tokenProvider) {
      const challengeHost = document.createElement("div");
      challengeHost.id = "arcade-player-pass-cloudflare";
      challengeHost.style.cssText = "margin:16px 0;padding:16px;border:1px solid #6deeff;border-radius:14px;background:#120d24";
      const title = document.createElement("h3");
      title.textContent = "🛡️ CLOUDFLARE VERIFICATION";
      title.style.cssText = "color:#8cff7b;margin:0 0 12px";
      challengeHost.append(title);
      host.append(challengeHost);
      turnstileWidget = createPlayerPassTurnstile({ host: challengeHost, siteKey: turnstileSiteKey });
      tokenProvider = turnstileWidget.getTurnstileToken;
    }
    pass = mountPlayerPass({
      host, supabase, handles, endpoint, getTurnstileToken: tokenProvider,
    });
    // Cloudflare was previously above the Player Pass. Keep it as a separate
    // box immediately BELOW Player Pass, without changing token handling.
    const challengeHost = host.querySelector("#arcade-player-pass-cloudflare");
    if (challengeHost) host.append(challengeHost);
    host.append(loginHost);
    login = mountOperatorGitHubLogin({
      host: loginHost, operatorSupabase: supabase, redirectTo,
      onVerified: () => { void refreshOperator(); },
    });
    await refreshOperator();
    await refreshOwner();
    shortcut = await installAdminControlRoomShortcut({
      supabase, controlPanel: panel,
    });
    // Immediately conceal privileged controls on auth changes, then recheck
    // the current server role outside the synchronous Supabase auth callback.
    authSubscription = supabase.auth.onAuthStateChange?.(() => {
      ++operatorGeneration;
      notifyAchievementAdmin(false);
      notifyAchievementOwner("");
      operatorHost.replaceChildren();
      queueMicrotask(() => { void refreshOperator(); void refreshOwner(); });
    })?.data?.subscription;
  } catch (error) {
    ++operatorGeneration;
    authSubscription?.unsubscribe();
    turnstileWidget?.destroy();
    shortcut?.destroy();
    login?.element.remove();
    pass?.remove();
    host.remove();
    throw error;
  }
  // The existing Test Lab remains accessible via the Space Invader gesture;
  // the old robot unlock must stay disabled in index.html.
  return {
    refresh: async () => {
      await login.verify();
      await shortcut.refresh();
      await refreshOperator();
      await refreshOwner();
    },
    destroy: () => {
      ++operatorGeneration;
      notifyAchievementAdmin(false);
      notifyAchievementOwner("");
      authSubscription?.unsubscribe();
      turnstileWidget?.destroy();
      operatorHost.replaceChildren();
      shortcut.destroy();
      login.element.remove();
      pass.remove();
      host.remove();
    },
  };
}
