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
  let pending = Promise.resolve();
  let lastSuccessful = "";
  let lastBound = null;
  const push = oneSignal.User.PushSubscription;

  async function requestBinding(action, subscriptionId, token) {
    return fetch((endpoint.endsWith("/") ? endpoint.slice(0, -1) : endpoint) + "/player-push-bind", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token,
        "apikey": supabase.supabaseKey },
      body: JSON.stringify({ action, subscription_id: subscriptionId }),
    });
  }
  async function refreshOnce() {
    const current = generation;
    if (disposed) return false;
    const { data: sessionData, error } = await supabase.auth.getSession();
    if (disposed || current !== generation) return false;
    const token = !error && sessionData?.session?.access_token;
    const userId = sessionData?.session?.user?.id;
    const subscriptionId = push.optedIn && push.id ? String(push.id) : "";
    // Unbind old subscriptions when opt-out, subscription rotation or account change
    // occurs while the previous authenticated session is still available.
    if (lastBound && (!token || lastBound.userId !== userId || lastBound.subscriptionId !== subscriptionId)) {
      // Use the OLD owner's captured access token, never the new account's.
      // A failed revocation blocks replacement and retains the old binding
      // for a later retry. This cannot guarantee cleanup after token expiry;
      // server-side revocation is still required for that case.
      const old = lastBound;
      let removal;
      try { removal = await requestBinding("unbind", old.subscriptionId, old.token); }
      catch { return false; }
      if (disposed || current !== generation || !removal.ok) return false;
      lastBound = null;
      lastSuccessful = "";
    }
    if (!token || !subscriptionId) return false;
    const key = userId + ":" + subscriptionId;
    if (lastSuccessful === key) {
      // Keep a fresh token for a future opt-out or account switch.
      if (lastBound) lastBound.token = token;
      return true;
    }
    const response = await requestBinding("bind", subscriptionId, token);
    if (!response.ok) return false;
    // Remember a successful bind even if destroy happened during the request;
    // the next live session must explicitly revoke it on account change.
    lastBound = { userId, subscriptionId, token };
    lastSuccessful = key;
    return !disposed && current === generation;
  }
  // Serialize binding transitions: a slower previous bind must never complete
  // after a newer account-switch refresh and leave the old owner attached.
  function refresh() {
    if (disposed) return Promise.resolve(false);
    const next = pending.then(() => refreshOnce());
    pending = next.catch(() => false);
    return next;
  }
  const onPlayerPass = () => { void refresh().catch(() => {}); };
  const onPushChange = () => { void refresh().catch(() => {}); };
  window.addEventListener("arcade-player-pass-activated", onPlayerPass);
  push.addEventListener?.("change", onPushChange);
  const subscription = supabase.auth.onAuthStateChange?.(() => {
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
    },
  };
}
