/* PRODUCTION PREPARATION BRANCH ONLY. Not loaded by live index.html. Backend compatibility and security review required before activation. */
/* Big Daddy's Arcade Player Pass UI — DEVELOPMENT ONLY.
 * Import and call mountPlayerPass() after server endpoints are deployed/tested.
 * The caller must supply a real Turnstile token callback and a separately
 * authenticated operatorSupabase client for operator controls.
 * No auth secrets are bundled here. Operator UI visibility is NOT authorization.
 */
export function mountPlayerPass({ host, supabase, handles, endpoint, operatorHost, operatorEnabled = false, operatorOnly = false, operatorSupabase = null, getTurnstileToken }) {
  if (!host || !supabase || !endpoint || !Array.isArray(handles) || typeof getTurnstileToken !== "function") throw new Error("Player Pass setup incomplete");
  const cleanHandles = [...new Set(handles.map(x => String(x).trim().toUpperCase()).filter(x => /^[A-Z0-9 ]{1,24}$/.test(x)))].sort();
  const wrapper = document.createElement("section");
  wrapper.className = "player-pass";
  wrapper.innerHTML = `
    <style>
      .player-pass{padding:16px;border:1px solid #fe47c7;border-radius:14px;background:#120d24;color:#fff;margin:16px 0}
      .player-pass h3{color:#8cff7b;margin:0 0 8px}
      .player-pass label{display:block;margin:12px 0 5px;font-weight:700}
      .player-pass select,.player-pass input{box-sizing:border-box;width:100%;max-width:420px;padding:11px;border-radius:8px;border:1px solid #6deeff;background:#080718;color:#fff;font:inherit}
      .player-pass button{margin-top:12px;padding:11px 16px;border:1px solid #fe47c7;border-radius:9px;background:#291136;color:#fff;font-weight:700;cursor:pointer}
      .player-pass button:disabled{opacity:.55;cursor:wait}
      .player-pass [role=status]{margin-top:10px;min-height:20px;white-space:pre-line}
    </style>
    <h3>👾 ACTIVATE YOUR PLAYER PASS</h3>
    <p>One code. One device. No password. Ask Big Daddy for your private code.</p>
    <form>
      <label for="player-pass-handle">WHO ARE YOU?</label>
      <select id="player-pass-handle" name="handle" required><option value="">Choose your iScored initials</option></select>
      <label for="player-pass-code">YOUR SECRET ARCADE CODE</label>
      <input id="player-pass-code" name="code" placeholder="PACMAN-XXXXXXXXXX" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="23" required>
      <button type="submit">🔐 ACTIVATE PLAYER PASS</button>
    </form>
    <div role="status" aria-live="polite"></div>
  `;
  const form = wrapper.querySelector("form");
  const status = wrapper.querySelector('[role="status"]');
  const select = wrapper.querySelector("select");
  const button = form.querySelector("button");
  for (const handle of cleanHandles) select.add(new Option(handle, handle));
  host.append(wrapper);

  // Restore a previously redeemed Player Pass using the server's active-device
  // role lookup. A cached initials string is never proof of ownership.
  let restoreGeneration = 0, restoreInFlight = null, disposed = false;
  let confirmedUser = null, confirmedAt = 0, authEventGeneration = 0;
  function verificationFailed(reason) {
    confirmedUser = null; confirmedAt = 0;
    window.__arcadeVerifiedPlayerPass = null;
    window.dispatchEvent(new CustomEvent("arcade-player-pass-verification-failed", {detail: {reason}}));
  }
  function restorePlayerPass({force = false, sameSession = false} = {}) {
    if (operatorOnly || disposed) return Promise.resolve();
    if (restoreInFlight && !force) return restoreInFlight;
    const generation = ++restoreGeneration;
    window.__arcadeVerifiedPlayerPass = null;
    window.dispatchEvent(new CustomEvent("arcade-player-pass-verification-started", {detail: {sameSession}}));
    form.hidden = true; // Fail closed while the session is checked.
    status.textContent = "Checking Player Pass…";
    retry.hidden = true;
    const task = (async () => {
    let verificationStep = "AUTH_SESSION";
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (generation !== restoreGeneration) return;
      if (sessionError) throw sessionError;
      if (!sessionData?.session?.access_token) {
        form.hidden = false;
        status.textContent = "Activate your Player Pass with a private one-time code.";
        verificationFailed("no_session");
        return;
      }
      verificationStep = "ROLE_RPC";
      const { data, error } = await supabase.rpc("arcade_my_player_pass_role");
      if (generation !== restoreGeneration) return;
      if (error) throw error;
      verificationStep = "ROLE_RESULT";
      const record = Array.isArray(data) ? data[0] : data;
      if (record?.iscored_handle) {
        form.hidden = true;
        status.textContent = "🏆 " + record.iscored_handle + " — PLAYER PASS ACTIVATED!" +
          (record.is_admin === true ? "\n🛡️ ADMINISTRATOR VERIFIED" : "");
        confirmedUser = sessionData.session.user?.id || null; confirmedAt = Date.now();
        // In-memory verified role snapshot for consumers that initialize after this event.
        window.__arcadeVerifiedPlayerPass = { player: record.iscored_handle, source: "verified_session_restore" };
        window.dispatchEvent(new CustomEvent("arcade-player-pass-activated", {
          detail: { player: record.iscored_handle, source: "verified_session_restore" }
        }));
      } else {
        form.hidden = false;
        status.textContent = "No active Player Pass on this account. Enter a new, unused code to activate.";
        verificationFailed("inactive");
      }
    } catch (error) {
      if (generation !== restoreGeneration) return;
      form.hidden = true;
      // Show a safe diagnostic code, never tokens, credentials or raw server messages.
      const code = typeof error?.code === "string" && /^[A-Za-z0-9_]{2,30}$/.test(error.code)
        ? error.code.toUpperCase() : (error?.name === "TypeError" ? "TYPE_ERROR" : "UNKNOWN");
      console.error("Player Pass verification step:", verificationStep, error);
      status.textContent = "Player Pass verification failed (" + verificationStep + " / " + code + "). Activation is temporarily disabled to protect one-time codes.";
      retry.hidden = false;
      verificationFailed("unavailable");
    }
    })();
    restoreInFlight = task;
    void task.finally(() => { if (restoreInFlight === task) restoreInFlight = null; });
    return task;
  }
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "↻ RETRY PLAYER PASS VERIFICATION";
  retry.hidden = true;
  retry.addEventListener("click", () => { retry.hidden = true; void restorePlayerPass(); });
  wrapper.append(retry);
  // The disposable operator-only mount must never touch the public Player
  // Pass snapshot, start verification, or register another auth listener.
  const onInboxIdentityRequest = () => { void restorePlayerPass(); };
  let restoreSubscription;
  if (!operatorOnly) {
    void restorePlayerPass();
    window.addEventListener("arcade-inbox-request-verified-player", onInboxIdentityRequest);
    restoreSubscription = supabase.auth.onAuthStateChange?.((event, session) => {
      if (disposed || event === "INITIAL_SESSION") return;
      const user = session?.user?.id || null;
      const sameSession = Boolean(user && user === confirmedUser);
      // Duplicate SIGNED_IN notifications on focus need not invalidate a
      // freshly verified role. Actual sign-out/account changes always do.
      if (sameSession && event === "SIGNED_IN" && window.__arcadeVerifiedPlayerPass &&
          Date.now() - confirmedAt < 15000) return;
      const identityChanged = !sameSession && (confirmedUser !== null || event === "SIGNED_OUT" || Boolean(restoreInFlight));
      const authEvent = ++authEventGeneration;
      if (identityChanged) {
        ++restoreGeneration;
        restoreInFlight = null;
        window.__arcadeVerifiedPlayerPass = null;
        window.dispatchEvent(new CustomEvent("arcade-player-pass-verification-started", {detail:{sameSession:false}}));
        verificationFailed("identity_changed");
      }
      // Do not call the auth client while its event callback holds its lock.
      setTimeout(() => { if (authEvent === authEventGeneration) void restorePlayerPass({sameSession, force: identityChanged}); }, 0);
    })?.data?.subscription;
  }

  async function authSession(initials) {
    const { data: current } = await supabase.auth.getSession();
    if (initials === "DON") {
      if (!current?.session?.access_token || current.session.user?.is_anonymous ||
          !current.session.user?.app_metadata?.providers?.includes("github")) {
        throw new Error("DON: sign in with GitHub before activating your Player Pass.");
      }
      return current.session;
    }
    // Never bind an ordinary player's code to DON's GitHub operator session.
    // A player device uses its own anonymous identity, not a borrowed OAuth login.
    if (current?.session?.access_token) {
      if (!current.session.user?.is_anonymous) {
        throw new Error("Sign out of the GitHub operator account before activating a player's pass.");
      }
      return current.session;
    }
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data?.session) throw new Error("Device sign-in unavailable");
    return data.session;
  }
  async function send(action, payload) {
    const session = await authSession(payload.initials);
    const response = await fetch(endpoint.replace(/\/$/, "") + "/" + action, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + session.access_token,
        "apikey": supabase.supabaseKey,
      },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Unable to complete request");
    return data;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const initials = select.value;
    const code = form.elements.code.value.trim().toUpperCase();
    if (!/^[A-Z]{3,12}-[A-Z0-9]{4,10}$/.test(code)) {
      status.textContent = "Enter your arcade code, for example PACMAN-XXXXXXXXXX.";
      return;
    }
    button.disabled = true;
    status.textContent = "Activating your Player Pass…";
    try {
      const turnstile_token = await getTurnstileToken();
      if (!turnstile_token) throw new Error("Complete human verification first");
      const result = await send("player-pass-redeem", { initials, code, turnstile_token });
      if (!result.activated) throw new Error("Activation could not be confirmed");
      status.textContent = "🏆 " + result.initials + " — PLAYER PASS ACTIVATED!";
      form.hidden = true;
      // Verify ownership with the server role RPC before informing personal Inbox.
      await restorePlayerPass({force: true});
    } catch (error) {
      status.textContent = error.message || "Activation unavailable. Ask Big Daddy for help.";
    } finally {
      button.disabled = false;
    }
  });

  // Only mount the operator controls after a server-verified operator session.
  // operatorEnabled is a UI hint; server independently enforces operator user ID.
  if (operatorEnabled && operatorHost && operatorSupabase) {
    const admin = document.createElement("section");
    admin.className = "player-pass";
    admin.innerHTML = `
      <h3>🤖 ISSUE ARCADE PLAYER PASS</h3>
      <form>
        <label for="player-pass-admin-handle">PLAYER</label>
        <select id="player-pass-admin-handle" required><option value="">Select player</option></select>
        <label for="player-pass-admin-prefix">ARCADE GAME</label>
        <select id="player-pass-admin-prefix">
          <option>PACMAN</option><option>GALAGA</option><option>FROGGER</option>
          <option>DIGDUG</option><option>QBERT</option><option>CENTIPEDE</option>
          <option>ASTEROIDS</option><option>TEMPEST</option>
        </select>
        <button type="submit">🎟️ GENERATE SINGLE-USE CODE</button>
      </form>
      <output aria-live="polite"></output>
      <p>Copy and send privately. Codes expire after seven days.</p>
    `;
    const adminSelect = admin.querySelector("#player-pass-admin-handle");
    for (const handle of cleanHandles) adminSelect.add(new Option(handle, handle));
    admin.querySelector("form").addEventListener("submit", async event => {
      event.preventDefault();
      const output = admin.querySelector("output");
      const btn = admin.querySelector("button");
      btn.disabled = true;
      output.textContent = "Generating…";
      try {
        // DON uses the same GitHub-authenticated identity for his Player Pass and operator actions.
        // Never silently sign in anonymously for an operator action.
        const { data } = await operatorSupabase.auth.getSession();
        if (!data?.session || data.session.user?.is_anonymous) throw new Error("Verified operator sign-in required");
        const response = await fetch(endpoint.replace(/\/$/, "") + "/player-pass-operator", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token, apikey: operatorSupabase.supabaseKey },
          body: JSON.stringify({ initials: adminSelect.value, prefix: admin.querySelector("#player-pass-admin-prefix").value }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.code) throw new Error(result.error || "Could not issue code");
        output.textContent = result.initials + ": " + result.code + " (expires " + new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(result.expires_at)) + ")";
      } catch (error) {
        output.textContent = error.message || "Unable to generate code";
      } finally { btn.disabled = false; }
    });
    operatorHost.append(admin);
    // Existing test-only operator endpoint also supports listing and revoking
    // individual devices. Keep controls within DON's server-verified room.
    const devices = document.createElement("section");
    devices.className = "player-pass";
    devices.innerHTML = `
      <h3>📱 PLAYER PASS DEVICE MANAGEMENT</h3>
      <label for="player-pass-devices-handle">PLAYER</label>
      <select id="player-pass-devices-handle"><option value="">Select player</option></select>
      <button type="button" class="player-pass-devices-refresh">🔄 REFRESH PLAYER DEVICES</button>
      <div class="player-pass-devices-list" role="status" aria-live="polite"></div>
    `;
    const deviceHandle = devices.querySelector("#player-pass-devices-handle");
    const deviceList = devices.querySelector(".player-pass-devices-list");
    const refreshDevices = devices.querySelector(".player-pass-devices-refresh");
    for (const handle of cleanHandles.filter(x => x !== "DON")) deviceHandle.add(new Option(handle, handle));
    
    async function deviceAction(payload) {
      const { data: auth } = await operatorSupabase.auth.getSession();
      if (!auth?.session?.access_token || auth.session.user?.is_anonymous) throw new Error("Verified operator sign-in required");
      const response = await fetch(endpoint.replace(/\/$/, "") + "/player-pass-operator", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + auth.session.access_token, apikey: operatorSupabase.supabaseKey },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Device operation failed");
      return result;
    }
    let deviceRequest = 0;
    async function loadDevices() {
      const request = ++deviceRequest;
      const initials = deviceHandle.value;
      deviceList.textContent = initials ? "Loading devices…" : "Select a player first.";
      if (!initials) return;
      refreshDevices.disabled = true;
      try {
        const result = await deviceAction({ action: "list_devices", initials });
        if (request !== deviceRequest || !devices.isConnected || deviceHandle.value !== initials) return;
        deviceList.replaceChildren();
        if (!Array.isArray(result.devices) || !result.devices.length) {
          deviceList.textContent = "No device registrations found.";
          return;
        }
        for (const [index, device] of result.devices.entries()) {
          const item = document.createElement("div");
          item.style.cssText = "border-top:1px solid #6deeff;margin-top:12px;padding-top:12px";
          const description = document.createElement("p");
          description.textContent = "Device " + (index + 1) + " · " + (device.active ? "ACTIVE" : "REVOKED") +
            " · Activated " + new Date(device.activated_at).toLocaleString("en-US");
          item.append(description);
          if (device.active) {
            const revoke = document.createElement("button");
            revoke.type = "button";
            revoke.textContent = "🚫 REVOKE DEVICE " + (index + 1);
            revoke.addEventListener("click", async () => {
              if (!window.confirm("Revoke " + initials + " device " + (index + 1) + "? Other devices will remain active.")) return;
              revoke.disabled = true;
              try {
                await deviceAction({ action: "revoke_device", initials, device_id: device.device_id });
                await loadDevices();
              } catch (error) {
                deviceList.prepend(document.createTextNode("Revocation failed: " + (error.message || "Unknown error") + " "));
                revoke.disabled = false;
              }
            });
            item.append(revoke);
          }
          deviceList.append(item);
        }
      } catch (error) {
        if (request === deviceRequest) deviceList.textContent = "Unable to list devices: " + (error.message || "Unknown error");
      } finally {
        if (request === deviceRequest) refreshDevices.disabled = false;
      }
    }
    deviceHandle.addEventListener("change", () => { ++deviceRequest; deviceList.replaceChildren(); });
    refreshDevices.addEventListener("click", loadDevices);
    operatorHost.append(devices);
  }
  // The integration adapter removes this element when unmounting.
  // Release the auth listener at that point to prevent stale callbacks.
  const originalRemove = wrapper.remove.bind(wrapper);
  wrapper.remove = () => {
    disposed = true;
    ++restoreGeneration;
    if (!operatorOnly) verificationFailed("unmounted");
    restoreSubscription?.unsubscribe();
    window.removeEventListener("arcade-inbox-request-verified-player", onInboxIdentityRequest);
    originalRemove();
  };
  return wrapper;
}
