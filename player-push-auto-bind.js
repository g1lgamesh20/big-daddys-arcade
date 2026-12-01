/* Review-only Player Pass / OneSignal automatic association.
 * Not imported by index.html. No additional player prompts.
 * Call startAutomaticPlayerPushBinding only after backend security review.
 */
export function startAutomaticPlayerPushBinding({ supabase, oneSignal, endpoint, enabled = false }) {
  if (!enabled) return { refresh: async () => false, destroy() {} };
  if (!supabase?.auth || !oneSignal?.User?.PushSubscription || !endpoint)
    throw new Error("Player Push prerequisites missing");

  let disposed = false;
  let generation = 0;
  let lastSuccessful = "";
  const push = oneSignal.User.PushSubscription;

  async function refresh() {
    const current = ++generation;
    if (disposed) return false;
    // Do not bind a disabled subscription. The backend must separately enforce
    // opt-out and revoked-device checks at send time.
    if (!push.optedIn || !push.id) {
      lastSuccessful = "";
      return false;
    }
    const { data: sessionData, error } = await supabase.auth.getSession();
    if (disposed || current !== generation || error || !sessionData?.session?.access_token)
      return false;
    // The server MUST derive player identity from the authenticated session.
    // Never send initials or an asserted Player Pass ID.
    const subscriptionId = String(push.id);
    const key = sessionData.session.user.id + ":" + subscriptionId;
    if (lastSuccessful === key) return true;
    const response = await fetch((endpoint.endsWith("/") ? endpoint.slice(0, -1) : endpoint) + "/player-push-bind", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + sessionData.session.access_token,
        "apikey": supabase.supabaseKey,
      },
      body: JSON.stringify({ action: "bind", subscription_id: subscriptionId }),
    });
    if (disposed || current !== generation) return false;
    if (!response.ok) return false; // fail closed; no silent fallback to public tags
    lastSuccessful = key;
    return true;
  }
  const onPlayerPass = () => { void refresh().catch(() => {}); };
  const onPushChange = () => { lastSuccessful = ""; void refresh().catch(() => {}); };
  window.addEventListener("arcade-player-pass-activated", onPlayerPass);
  push.addEventListener?.("change", onPushChange);
  const subscription = supabase.auth.onAuthStateChange?.(() => {
    lastSuccessful = "";
    queueMicrotask(() => { if (!disposed) void refresh().catch(() => {}); });
  })?.data?.subscription;
  void refresh().catch(() => {});
  return {
    refresh,
    destroy() {
      disposed = true;
      ++generation;
      window.removeEventListener("arcade-player-pass-activated", onPlayerPass);
      push.removeEventListener?.("change", onPushChange);
      subscription?.unsubscribe();
      lastSuccessful = "";
      lastBoundSubscription = "";
      lastBoundUser = "";
    },
  };
}
