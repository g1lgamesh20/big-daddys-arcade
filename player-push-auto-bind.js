/* Active Player Pass + provider-backed subscription proof. Never send or store raw push tokens. */
export function startAutomaticPlayerPushBinding({ supabase, oneSignal, endpoint, enabled = false }) {
  if (!enabled) return { refresh: async () => false, destroy() {} };
  if (!supabase?.auth || !oneSignal?.User?.PushSubscription || !endpoint)
    throw new Error("Player Push prerequisites missing");

  let disposed = false;
  let running=Promise.resolve(false);
  let lastAttemptKey='',lastAttemptAt=0;
  let lastSuccessful = "";
  let lastBound = null;
  const push = oneSignal.User.PushSubscription;

  async function requestBinding(action, subscriptionId, token, proof) {
    return fetch((endpoint.endsWith("/") ? endpoint.slice(0, -1) : endpoint) + "/player-push-bind", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token,
        "apikey": supabase.supabaseKey },
      body: JSON.stringify({ action, subscription_id: subscriptionId, ...(proof||{}) }),
    });
  }
  async function performRefresh() {
    if (disposed) return false;
    const { data: sessionData, error } = await supabase.auth.getSession();
    if (disposed) return false;
    const token = !error && sessionData?.session?.access_token;
    const userId = sessionData?.session?.user?.id;
    const subscriptionId = push.optedIn && push.id ? String(push.id) : "";
    const providerUserId=oneSignal.User.onesignalId;
    const pushToken=push.token;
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
      if (disposed || !removal.ok) return false;
      lastBound = null;
      lastSuccessful = "";
    }
    // A returning opted-out device may have a pre-existing server binding even
    // when this page has no in-memory lastBound record.
    if(token&&userId&&!push.optedIn&&push.id){
      const key='unbind:'+userId+':'+push.id;
      if(lastSuccessful===key)return false;
      if(lastAttemptKey===key&&Date.now()-lastAttemptAt<15000)return false;
      lastAttemptKey=key;lastAttemptAt=Date.now();
      const response=await requestBinding('unbind',String(push.id),token);
      if(response.ok)lastSuccessful=key;
      return false;
    }
    if (!token || !userId || !subscriptionId || typeof providerUserId!=='string' || typeof pushToken!=='string' || pushToken.length<32 || !globalThis.crypto?.subtle) return false;
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pushToken));
    const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    const key = userId + ':' + subscriptionId + ':' + providerUserId + ':' + digest;
    if (lastSuccessful === key) {
      // Keep a fresh token for a future opt-out or account switch.
      if (lastBound) lastBound.token = token;
      return true;
    }
    if(lastAttemptKey===key&&Date.now()-lastAttemptAt<15000)return false;
    lastAttemptKey=key;lastAttemptAt=Date.now();
    const response = await requestBinding("bind", subscriptionId, token,{onesignal_id:providerUserId,token_digest:digest});
    if (disposed || !response.ok) return false;
    lastBound = { userId, subscriptionId, token };
    lastSuccessful = key;
    return true;
  }
  function refresh(){
    // Serialize requests so a late response cannot overwrite a newer account.
    running=running.catch(()=>false).then(()=>performRefresh());
    return running;
  }
  const onPlayerPass = () => { void refresh().catch(() => {}); };
  const onPushChange = () => { void refresh().catch(() => {}); };
  window.addEventListener("arcade-player-pass-activated", onPlayerPass);
  window.addEventListener("pageshow",onPlayerPass);
  const onVisible=()=>{if(!document.hidden)onPlayerPass();};
  document.addEventListener("visibilitychange",onVisible);
  const retryTimer=setInterval(onVisible,30000);
  oneSignal.User.addEventListener?.("change",onPlayerPass);
  push.addEventListener?.("change", onPushChange);
  const subscription = supabase.auth.onAuthStateChange?.(() => {
    queueMicrotask(() => { if (!disposed) void refresh().catch(() => {}); });
  })?.data?.subscription;
  void refresh().catch(() => {});
  return {
    refresh,
    destroy() {
      disposed = true;
      clearInterval(retryTimer);
      window.removeEventListener('pageshow',onPlayerPass);
      document.removeEventListener('visibilitychange',onVisible);
      oneSignal.User.removeEventListener?.('change',onPlayerPass);
      window.removeEventListener("arcade-player-pass-activated", onPlayerPass);
      push.removeEventListener?.("change", onPushChange);
      subscription?.unsubscribe();
      lastSuccessful = "";
    },
  };
}
