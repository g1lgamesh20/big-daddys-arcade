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
  const loginHost = document.createElement("div");
  host.append(loginHost);
  const operatorHost = document.createElement("div");
  host.append(operatorHost);

  // Roll back partial UI mounts if the operator shortcut cannot initialize.
  let login, pass, shortcut, authSubscription, turnstileWidget;
  let tokenProvider = getTurnstileToken;
  let operatorGeneration = 0;
  async function refreshOperator() {
    const current = ++operatorGeneration;
    operatorHost.replaceChildren();
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user || userData.user.is_anonymous ||
          !userData.user.app_metadata?.providers?.includes("github")) return;
      const { data, error } = await supabase.rpc("arcade_my_player_pass_role");
      if (current !== operatorGeneration || error) return;
      const role = Array.isArray(data) ? data[0] : data;
      if (role?.iscored_handle !== "DON" || role?.is_admin !== true) return;
      if (current !== operatorGeneration || !host.isConnected) return;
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
      host.append(challengeHost);
      turnstileWidget = createPlayerPassTurnstile({ host: challengeHost, siteKey: turnstileSiteKey });
      tokenProvider = turnstileWidget.getTurnstileToken;
    }
    login = mountOperatorGitHubLogin({
      host: loginHost, operatorSupabase: supabase, redirectTo,
      onVerified: () => { void refreshOperator(); },
    });
    pass = mountPlayerPass({
      host, supabase, handles, endpoint, getTurnstileToken: tokenProvider,
    });
    await refreshOperator();
    shortcut = await installAdminControlRoomShortcut({
      supabase, controlPanel: panel,
    });
    // Immediately conceal privileged controls on auth changes, then recheck
    // the current server role outside the synchronous Supabase auth callback.
    authSubscription = supabase.auth.onAuthStateChange?.(() => {
      ++operatorGeneration;
      operatorHost.replaceChildren();
      queueMicrotask(() => { void refreshOperator(); });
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
    },
    destroy: () => {
      ++operatorGeneration;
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
