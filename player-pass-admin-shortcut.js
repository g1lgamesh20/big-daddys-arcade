/* PRODUCTION PREPARATION BRANCH ONLY. Not loaded by live index.html. Backend compatibility and security review required before activation. */
/* DON-only Developer Control Room shortcut.
 * DEVELOPMENT ONLY: activate after Player Pass auth and role RPC are deployed.
 * Requires the existing #arcade-developer-template and Arcade Control Panel.
 * The Space Invader Test Lab is independent; never unlock admin via its robot.
 */
export async function installAdminControlRoomShortcut({
  supabase, controlPanel, refreshOnAuthChange = true, onRoomOpened = null,
}) {
  if (!supabase?.auth || !controlPanel) throw new Error("Admin shortcut setup incomplete");
  const template = document.getElementById("arcade-developer-template");
  const room = document.getElementById("arcade-developer-control");
  if (!template || !room) throw new Error("Existing Developer Control Room not found");
  const entry = document.createElement("button");
  entry.type = "button";
  entry.id = "arcade-admin-room-shortcut";
  entry.textContent = "🤖";
  entry.setAttribute("aria-label", "Open Developer Control Room");
  entry.title = "Developer Control Room";
  entry.hidden = true;
  entry.style.cssText = "display:none;width:54px;min-height:48px;margin:16px auto 0;padding:10px;border:1px solid #6deeff;border-radius:10px;background:#170d2c;color:#8cff7b;font:700 24px system-ui,sans-serif;cursor:pointer";
  // The legacy room lives inside the hidden Test Lab. Move its container into
  // the visible Control Panel so DON does not need to unlock the Test Lab.
  const originalParent = room.parentNode;
  const originalNextSibling = room.nextSibling;
  controlPanel.append(room);
  controlPanel.append(entry); // DON-only shortcut at bottom of Control Panel

  let verified = false;
  let generation = 0, roomCleanup = null;
  function conceal() {
    // Disconnect controls whenever authorization is being checked or the room is concealed.
    roomCleanup?.();roomCleanup=null;
    verified = false;
    entry.hidden = true;
    entry.style.display = "none";
    const inner = document.getElementById("arcade-developer-control-inner");
    if (inner) inner.open = false;
    room.hidden = true;
    room.style.setProperty("display", "none", "important");
  }
  async function refresh() {
    const current = ++generation;
    conceal();
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData?.session?.access_token) return;
      // Supabase timestamps are seconds since epoch. Never authorize an expired token.
      const expiresAt = sessionData.session.expires_at;
      if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt) || expiresAt <= Date.now() / 1000) return;
      if (current !== generation) return;
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (current !== generation) return;
      if (userError || !userData?.user || userData.user.id !== sessionData.session.user.id) return;
      const { data, error } = await supabase.rpc("arcade_my_player_pass_role");
      if (current !== generation || error) return;
      const role = Array.isArray(data) ? data[0] : data;
      // DON is the only approved administrator. The server role is authoritative;
      // the initials check is a display guard, NOT a substitute for that role.
      if (role?.iscored_handle !== "DON" || role?.is_admin !== true) return;
      verified = true;
      entry.hidden = false;
      entry.style.display = "block";
    } catch (_) { /* fail closed */ }
  }
  entry.addEventListener("click", async () => {
    // Recheck server authority at click time: a revoked admin must not reopen the room.
    const clickGeneration = ++generation;
    conceal();
    await refresh();
    if (clickGeneration + 1 !== generation || !verified || !entry.isConnected) return;
    // The existing template is moved into the room only after authorization.
    if (!room.querySelector("#arcade-developer-control-inner")) {
      room.append(template.content);
    }
    const inner = document.getElementById("arcade-developer-control-inner");
    if (!inner) return;
    room.hidden = false;
    room.style.setProperty("display", "block", "important");
    inner.hidden = false;
    inner.open = true;
    if(typeof onRoomOpened === 'function'){
      try { roomCleanup=onRoomOpened(inner)||null; }
      catch (_) { /* static reset stays disabled; the room still opens */ }
    }
    if (inner.open) inner.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  let subscription;
  if (refreshOnAuthChange) {
    const result = supabase.auth.onAuthStateChange(() => {
      // Hide immediately, invalidating any in-flight check or click on sign-out.
      ++generation;
      conceal();
      // Schedule outside Auth's synchronous callback to avoid auth-lock deadlocks.
      queueMicrotask(() => { void refresh(); });
    });
    subscription = result?.data?.subscription;
  }
  await refresh();
  return { refresh, destroy() { ++generation; conceal(); subscription?.unsubscribe(); entry.remove(); if (originalParent) originalParent.insertBefore(room, originalNextSibling?.parentNode === originalParent ? originalNextSibling : null); } };
}
